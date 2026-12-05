import { AppClock } from '../../../core/date/AppClock';
import { GeoFix, MarketLookup, OsmPlace, PurchaseWithItems } from '../../../core/domain/entities';
import { coarsenLocation } from '../../../core/domain/Geo';
import { MarketRanking } from '../../../core/domain/MarketRanker';
import {
  PLACES_CONFIG,
  PlacesProvider,
  PlacesProviderError,
  lookupRetryDelayMinutes,
  placesSearchRadius,
  selectPlaceCandidates,
} from '../../../core/domain/Places';
import {
  CartRepository,
  MarketLookupQueueRepository,
  PurchaseRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { generateUuid } from '../../../core/uuid/uuid';
import { MarketSettings } from './MarketSettingsUseCases';
import { ConfirmPurchaseMarketUseCase, CreateMarketUseCase, SuggestMarketsUseCase } from './MarketUseCases';

interface MarketSettingsSource {
  execute(): Promise<MarketSettings>;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const fixOf = (lookup: MarketLookup): GeoFix => ({
  latitude: lookup.latitude,
  longitude: lookup.longitude,
  accuracyMeters: lookup.accuracy,
  capturedAt: lookup.createdAt,
});

/** Shop search for a position: coarsened before leaving the phone. */
async function searchPlaces(provider: PlacesProvider, position: GeoFix, settings: MarketSettings): Promise<OsmPlace[]> {
  const center = coarsenLocation(position, PLACES_CONFIG.privacyGridMeters);
  const places = await provider.findNearbyShops(center, placesSearchRadius(position, settings.nearbyRadiusMeters));
  return selectPlaceCandidates(places, position);
}

export interface SessionPlaces {
  readonly places: ReadonlyArray<OsmPlace>;
  /** Queued lookup kept for the purchase in progress when the search could not run. */
  readonly lookupId: string | null;
}

/**
 * OpenStreetMap shops around the purchase in progress (only with the user's
 * consent). Without a connection the position is queued; a later, better
 * reading replaces the queued one.
 */
export class FindSessionPlacesUseCase {
  constructor(
    private readonly provider: PlacesProvider,
    private readonly lookupRepo: MarketLookupQueueRepository,
    private readonly marketSettings: MarketSettingsSource,
    private readonly clock: AppClock,
  ) {}

  async execute(position: GeoFix, currentLookupId: string | null): Promise<SessionPlaces> {
    const settings = await this.marketSettings.execute();
    if (settings.osmConsent !== true) return { places: [], lookupId: null };
    const existing = currentLookupId ? await this.lookupRepo.getById(currentLookupId) : null;
    try {
      const places = await searchPlaces(this.provider, position, settings);
      if (existing) await this.lookupRepo.delete(existing.id);
      return { places, lookupId: null };
    } catch (error) {
      if (!(error instanceof PlacesProviderError)) throw error;
      if (existing?.status === 'candidates') return { places: existing.candidates ?? [], lookupId: existing.id };
      const now = this.clock.now().toISOString();
      const lookup: MarketLookup = existing
        ? (position.accuracyMeters <= existing.accuracy
          ? { ...existing, latitude: position.latitude, longitude: position.longitude, accuracy: position.accuracyMeters }
          : existing)
        : {
          id: generateUuid(),
          purchaseId: null,
          latitude: position.latitude,
          longitude: position.longitude,
          accuracy: position.accuracyMeters,
          status: 'pending',
          candidates: null,
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        };
      await this.lookupRepo.save(lookup);
      return { places: [], lookupId: lookup.id };
    }
  }
}

export interface LookupQueueResult {
  /** Lookups that received candidates in this run. */
  readonly found: number;
  readonly stoppedOffline: boolean;
}

/**
 * Works through queued lookups one at a time, with backoff. A lookup only
 * matters while its purchase has no market: a market picked by hand is never
 * replaced, and the lookup is dropped. After the expiry the user is asked to
 * pick the market by hand.
 */
export class ProcessMarketLookupQueueUseCase {
  private running: Promise<LookupQueueResult> | null = null;

  constructor(
    private readonly provider: PlacesProvider,
    private readonly lookupRepo: MarketLookupQueueRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly cartRepo: CartRepository,
    private readonly marketSettings: MarketSettingsSource,
    private readonly clock: AppClock,
  ) {}

  execute(): Promise<LookupQueueResult> {
    if (!this.running) {
      this.running = this.run().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async run(): Promise<LookupQueueResult> {
    const [lookups, session, settings] = await Promise.all([
      this.lookupRepo.getAll(),
      this.cartRepo.getSession(),
      this.marketSettings.execute(),
    ]);
    let found = 0;
    const sorted = [...lookups].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const lookup of sorted) {
      const now = this.clock.now();
      const age = now.getTime() - Date.parse(lookup.createdAt);
      if (await this.isObsolete(lookup, session?.lookupId ?? null, age)) {
        await this.lookupRepo.delete(lookup.id);
        continue;
      }
      if (lookup.status !== 'pending') continue;
      if (age >= PLACES_CONFIG.lookupExpiryDays * DAY_MS || settings.osmConsent !== true) {
        await this.lookupRepo.save({ ...lookup, status: 'expired' });
        continue;
      }
      if (Date.parse(lookup.nextAttemptAt) > now.getTime()) continue;
      try {
        const candidates = await searchPlaces(this.provider, fixOf(lookup), settings);
        await this.lookupRepo.save({ ...lookup, status: 'candidates', candidates });
        found += 1;
      } catch (error) {
        if (!(error instanceof PlacesProviderError)) throw error;
        const attempts = lookup.attempts + 1;
        const nextAttemptAt = new Date(now.getTime() + lookupRetryDelayMinutes(attempts) * 60_000).toISOString();
        await this.lookupRepo.save({ ...lookup, attempts, nextAttemptAt });
        if (error.reason === 'offline') return { found, stoppedOffline: true };
      }
    }
    return { found, stoppedOffline: false };
  }

  private async isObsolete(lookup: MarketLookup, sessionLookupId: string | null, age: number): Promise<boolean> {
    if (lookup.status === 'resolved') return true;
    if (!lookup.purchaseId) return lookup.id !== sessionLookupId && age >= PLACES_CONFIG.orphanLookupHours * HOUR_MS;
    const purchase = await this.purchaseRepo.getPurchaseById(lookup.purchaseId);
    return !purchase || purchase.marketId != null;
  }
}

export interface MarketQuestion {
  readonly lookupId: string;
  readonly purchase: PurchaseWithItems;
  readonly ranking: MarketRanking;
  /** No shop list could be found: the user picks from all markets. */
  readonly manual: boolean;
}

/** Purchases saved without a market whose queued lookup is ready for an answer. */
export class GetMarketQuestionsUseCase {
  constructor(
    private readonly lookupRepo: MarketLookupQueueRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly suggestMarkets: SuggestMarketsUseCase,
  ) {}

  async execute(): Promise<MarketQuestion[]> {
    const ready = (await this.lookupRepo.getAll())
      .filter((lookup) => lookup.purchaseId && (lookup.status === 'candidates' || lookup.status === 'expired'));
    const questions: MarketQuestion[] = [];
    for (const lookup of ready) {
      const purchase = await this.purchaseRepo.getPurchaseById(lookup.purchaseId as string);
      if (!purchase || purchase.marketId) continue;
      const manual = lookup.status === 'expired';
      const ranking = await this.suggestMarkets.execute({
        position: fixOf(lookup),
        purchaseDate: purchase.purchaseDate,
        osmPlaces: manual ? [] : lookup.candidates ?? [],
        positionCapturedLive: true,
      });
      questions.push({ lookupId: lookup.id, purchase, ranking, manual });
    }
    return questions.sort((a, b) => a.purchase.purchaseDate.localeCompare(b.purchase.purchaseDate));
  }
}

export type MarketAnswer =
  | { readonly kind: 'market'; readonly marketId: string }
  /** One of the shops the lookup found, by its OpenStreetMap element. */
  | { readonly kind: 'osm'; readonly osmId: string }
  /** None of the suggestions: ask again with every market. */
  | { readonly kind: 'not_listed' }
  /** Stop asking; the purchase stays without a market. */
  | { readonly kind: 'dismiss' };

export class AnswerMarketQuestionUseCase {
  constructor(
    private readonly lookupRepo: MarketLookupQueueRepository,
    private readonly createMarket: CreateMarketUseCase,
    private readonly confirmPurchaseMarket: ConfirmPurchaseMarketUseCase,
  ) {}

  async execute(lookupId: string, answer: MarketAnswer): Promise<void> {
    const lookup = await this.lookupRepo.getById(lookupId);
    if (!lookup?.purchaseId) return;
    switch (answer.kind) {
      case 'market':
        await this.confirmPurchaseMarket.execute({ purchaseId: lookup.purchaseId, marketId: answer.marketId });
        break;
      case 'osm': {
        const place = lookup.candidates?.find((candidate) => candidate.osmId === answer.osmId);
        if (!place) return;
        const market = await this.createMarket.execute({ name: place.name, location: place, osmId: place.osmId });
        await this.confirmPurchaseMarket.execute({ purchaseId: lookup.purchaseId, marketId: market.id });
        break;
      }
      case 'not_listed':
        await this.lookupRepo.save({ ...lookup, status: 'expired' });
        return;
      case 'dismiss':
        break;
    }
    await this.lookupRepo.delete(lookup.id);
  }
}

/** Drops the lookup of a purchase in progress that is being discarded. */
export class DiscardSessionLookupUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly lookupRepo: MarketLookupQueueRepository) {}

  async execute(): Promise<void> {
    const lookupId = (await this.cartRepo.getSession())?.lookupId;
    if (!lookupId) return;
    const lookup = await this.lookupRepo.getById(lookupId);
    if (lookup && !lookup.purchaseId) await this.lookupRepo.delete(lookup.id);
  }
}
