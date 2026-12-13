import { AppClock } from '../../../core/date/AppClock';
import { GeoFix, GeoPoint, Market, OsmPlace, PurchaseWithItems } from '../../../core/domain/entities';
import { medianLocation } from '../../../core/domain/Geo';
import { MarketRanking, RankableMarket, rankMarkets } from '../../../core/domain/MarketRanker';
import {
  MarketCorrectionRepository,
  MarketRepository,
  PriceRecordRepository,
  PurchaseRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { InvalidNameError, MarketNotFoundError } from '../../../core/errors/DomainErrors';
import { generateUuid } from '../../../core/uuid/uuid';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';
import { GetMarketSettingsUseCase } from './MarketSettingsUseCases';
import { PriceModelInvalidator } from './PriceModelService';

export interface MarketSummary {
  readonly market: Market;
  readonly visitCount: number;
  readonly lastVisit: string | null;
}

function visitsByMarket(purchases: ReadonlyArray<PurchaseWithItems>): Map<string, string[]> {
  const visits = new Map<string, string[]>();
  for (const purchase of purchases) {
    if (!purchase.marketId) continue;
    const dates = visits.get(purchase.marketId) ?? [];
    dates.push(purchase.purchaseDate);
    visits.set(purchase.marketId, dates);
  }
  return visits;
}

function cleanName(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new InvalidNameError('Market');
  return clean;
}

export class GetMarketsUseCase {
  constructor(private readonly marketRepo: MarketRepository, private readonly purchaseRepo: PurchaseRepository) {}

  async execute(): Promise<MarketSummary[]> {
    const [markets, purchases] = await Promise.all([this.marketRepo.getAll(), this.purchaseRepo.getAllPurchases()]);
    const visits = visitsByMarket(purchases);
    return markets.map((market) => {
      const dates = visits.get(market.id) ?? [];
      return { market, visitCount: dates.length, lastVisit: dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : null };
    });
  }
}

export interface CreateMarketDto {
  readonly name: string;
  /** Usually the current position ("register new here"). */
  readonly location?: GeoPoint | null;
  readonly osmId?: string | null;
}

export class CreateMarketUseCase {
  constructor(private readonly marketRepo: MarketRepository, private readonly clock: AppClock) {}

  async execute(dto: CreateMarketDto): Promise<Market> {
    const name = cleanName(dto.name);
    if (dto.osmId) {
      const existing = (await this.marketRepo.getAll()).find((market) => market.osmId === dto.osmId);
      if (existing) return existing;
    }
    const now = this.clock.now().toISOString();
    const market: Market = {
      id: generateUuid(),
      name,
      latitude: dto.location?.latitude ?? null,
      longitude: dto.location?.longitude ?? null,
      osmId: dto.osmId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    await this.marketRepo.save(market);
    return market;
  }
}

export class RenameMarketUseCase {
  constructor(private readonly marketRepo: MarketRepository, private readonly clock: AppClock) {}

  async execute(marketId: string, name: string): Promise<Market> {
    const market = await this.marketRepo.getById(marketId);
    if (!market) throw new MarketNotFoundError(marketId);
    const renamed = { ...market, name: cleanName(name), updatedAt: this.clock.now().toISOString() };
    await this.marketRepo.save(renamed);
    return renamed;
  }
}

/** Deletes a market; its purchases and prices stay, without a market. */
export class DeleteMarketUseCase {
  constructor(
    private readonly driver: DatabaseDriver,
    private readonly marketRepo: MarketRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly priceRepo: PriceRecordRepository,
    private readonly correctionRepo: MarketCorrectionRepository,
    private readonly invalidator: PriceModelInvalidator,
  ) {}

  async execute(marketId: string): Promise<void> {
    const purchases = (await this.purchaseRepo.getAllPurchases()).filter((purchase) => purchase.marketId === marketId);
    await this.driver.transaction(async () => {
      for (const purchase of purchases) await this.purchaseRepo.updatePurchaseMarket(purchase.id, null);
      await this.priceRepo.reassignMarket(marketId, null);
      await this.correctionRepo.deleteByMarketId(marketId);
      await this.marketRepo.delete(marketId);
    });
    this.invalidator.invalidate();
  }
}

export interface ConfirmPurchaseMarketDto {
  readonly purchaseId: string;
  readonly marketId: string;
  /** A suggested market the user said was wrong, remembered at this position. */
  readonly rejectedMarketId?: string | null;
}

/**
 * Retroactively attributes a purchase (and its prices) to a market and
 * re-learns the market position as the median of its purchases' positions.
 */
export class ConfirmPurchaseMarketUseCase {
  constructor(
    private readonly driver: DatabaseDriver,
    private readonly marketRepo: MarketRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly priceRepo: PriceRecordRepository,
    private readonly correctionRepo: MarketCorrectionRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  async execute(dto: ConfirmPurchaseMarketDto): Promise<void> {
    const market = await this.marketRepo.getById(dto.marketId);
    if (!market) throw new MarketNotFoundError(dto.marketId);
    const purchase = await this.purchaseRepo.getPurchaseById(dto.purchaseId);
    if (!purchase) return;
    const now = this.clock.now().toISOString();
    await this.driver.transaction(async () => {
      await this.purchaseRepo.updatePurchaseMarket(purchase.id, market.id);
      await this.priceRepo.assignMarketToPurchase(purchase.id, market.id);
      if (dto.rejectedMarketId && dto.rejectedMarketId !== market.id && purchase.latitude != null && purchase.longitude != null) {
        await this.correctionRepo.save({
          id: generateUuid(), latitude: purchase.latitude, longitude: purchase.longitude, rejectedMarketId: dto.rejectedMarketId, createdAt: now,
        });
      }
    });
    await new LearnMarketLocation(this.marketRepo, this.purchaseRepo, this.clock).execute(market.id);
    this.invalidator.invalidate();
  }
}

/** Market position = median of the positions of purchases confirmed there. */
export class LearnMarketLocation {
  constructor(
    private readonly marketRepo: MarketRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly clock: AppClock,
  ) {}

  async execute(marketId: string): Promise<void> {
    const market = await this.marketRepo.getById(marketId);
    if (!market) return;
    const points = (await this.purchaseRepo.getAllPurchases())
      .filter((purchase) => purchase.marketId === marketId && purchase.latitude != null && purchase.longitude != null)
      .map((purchase) => ({ latitude: purchase.latitude as number, longitude: purchase.longitude as number }));
    const learned = medianLocation(points);
    if (!learned || (learned.latitude === market.latitude && learned.longitude === market.longitude)) return;
    await this.marketRepo.save({ ...market, ...learned, updatedAt: this.clock.now().toISOString() });
  }
}

/** Remembers that the user said "it was not this market" here. */
export class RejectMarketSuggestionUseCase {
  constructor(private readonly correctionRepo: MarketCorrectionRepository, private readonly clock: AppClock) {}

  async execute(position: GeoPoint, rejectedMarketId: string): Promise<void> {
    await this.correctionRepo.save({
      id: generateUuid(),
      latitude: position.latitude,
      longitude: position.longitude,
      rejectedMarketId,
      createdAt: this.clock.now().toISOString(),
    });
  }
}

export interface SuggestMarketsDto {
  readonly position: GeoFix | null;
  /** Explicit purchase date; null or today means a live purchase. */
  readonly purchaseDate: string | null;
  /** OpenStreetMap shops near the position, when available. */
  readonly osmPlaces?: ReadonlyArray<OsmPlace>;
  /**
   * The position was read during the purchase itself (a queued lookup), so it
   * counts even when the purchase date is in the past.
   */
  readonly positionCapturedLive?: boolean;
}

/** Ranks the user's markets, nearby OSM shops and frequent markets. */
export class SuggestMarketsUseCase {
  constructor(
    private readonly marketRepo: MarketRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly correctionRepo: MarketCorrectionRepository,
    private readonly getSettings: GetMarketSettingsUseCase,
    private readonly clock: AppClock,
  ) {}

  async execute(dto: SuggestMarketsDto): Promise<MarketRanking> {
    const today = this.clock.today().toString();
    const [markets, purchases, corrections, settings] = await Promise.all([
      this.marketRepo.getAll(),
      this.purchaseRepo.getAllPurchases(),
      this.correctionRepo.getAll(),
      this.getSettings.execute(),
    ]);
    const visits = visitsByMarket(purchases);
    const own: RankableMarket[] = markets.map((market) => ({
      key: market.id,
      source: 'own',
      marketId: market.id,
      osmId: market.osmId,
      name: market.name,
      location: market.latitude !== null && market.longitude !== null ? { latitude: market.latitude, longitude: market.longitude } : null,
      visitDates: visits.get(market.id) ?? [],
    }));
    const osm: RankableMarket[] = (dto.osmPlaces ?? []).map((place) => ({
      key: `osm:${place.osmId}`,
      source: 'osm',
      marketId: null,
      osmId: place.osmId,
      name: place.name,
      location: { latitude: place.latitude, longitude: place.longitude },
      visitDates: [],
    }));
    return rankMarkets([...own, ...osm], {
      today,
      position: dto.position,
      isLivePurchase: dto.position !== null && (dto.positionCapturedLive ?? (dto.purchaseDate ?? today) === today),
      home: settings.home,
      corrections,
      nearbyRadiusMeters: settings.nearbyRadiusMeters,
    });
  }
}
