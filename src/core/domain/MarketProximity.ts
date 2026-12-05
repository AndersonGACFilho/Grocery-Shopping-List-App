import { LocalDate } from '../date/LocalDate';
import { GeoFix, GeoPoint } from './entities';
import { haversineMeters, medianLocation } from './Geo';

/**
 * Which markets may be recommended. The price model is fitted on every market
 * (more markets linked by shared products give better estimates); only the
 * recommendations ("best price", "cheapest", list totals) are limited to the
 * markets around the user, in practice the same city.
 */

/** Comparison radius in kilometers; null means no limit. */
export type ComparisonRadiusKm = number | null;

export const PROXIMITY_CONFIG = {
  /** About a city and its surroundings. */
  defaultRadiusKm: 15,
  radiusShortcutsKm: [5, 15, 30],
  minRadiusKm: 1,
  maxRadiusKm: 200,
  /** A session position older than this no longer tells where the user is. */
  sessionPositionMaxAgeMs: 3 * 60 * 60 * 1000,
  /** Purchase positions used when there is neither a recent session position nor Home. */
  recentPurchaseMonths: 6,
} as const;

/** A custom radius the user may choose (1 to 200 km). */
export function isValidComparisonRadiusKm(value: number): boolean {
  return Number.isFinite(value) && value >= PROXIMITY_CONFIG.minRadiusKm && value <= PROXIMITY_CONFIG.maxRadiusKm;
}

export type ReferencePointSource = 'session' | 'home' | 'recent_purchases';

/** Where distances are measured from. */
export interface ReferencePoint {
  readonly point: GeoPoint;
  readonly source: ReferencePointSource;
}

export interface PositionedPurchase {
  readonly purchaseDate: string;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

export interface ReferencePointInput {
  /** Position read during the purchase in progress, if any. */
  readonly sessionPosition: GeoFix | null;
  readonly home: GeoPoint | null;
  readonly purchases: ReadonlyArray<PositionedPurchase>;
  readonly now: Date;
  /** Today as `YYYY-MM-DD`. */
  readonly today: string;
}

function isRecent(fix: GeoFix, now: Date): boolean {
  const capturedAt = Date.parse(fix.capturedAt);
  return Number.isFinite(capturedAt) && now.getTime() - capturedAt <= PROXIMITY_CONFIG.sessionPositionMaxAgeMs;
}

/**
 * The reference point, in this order: the recent position of the purchase in
 * progress, then Home, then the median position of the purchases of the last
 * six months. Null when none exists: nothing is filtered then.
 */
export function chooseReferencePoint(input: ReferencePointInput): ReferencePoint | null {
  if (input.sessionPosition && isRecent(input.sessionPosition, input.now)) {
    return { point: { latitude: input.sessionPosition.latitude, longitude: input.sessionPosition.longitude }, source: 'session' };
  }
  if (input.home) return { point: input.home, source: 'home' };

  const today = LocalDate.parse(input.today);
  const since = today.addMonthsWithClamp(-PROXIMITY_CONFIG.recentPurchaseMonths, today.day).toString();
  const positions = input.purchases.flatMap((purchase): GeoPoint[] => (
    purchase.purchaseDate >= since
      && purchase.purchaseDate <= input.today
      && typeof purchase.latitude === 'number'
      && typeof purchase.longitude === 'number'
      ? [{ latitude: purchase.latitude, longitude: purchase.longitude }]
      : []
  ));
  const median = medianLocation(positions);
  return median ? { point: median, source: 'recent_purchases' } : null;
}

/** The markets that may be recommended: within `radiusKm` of the reference point. */
export interface ComparisonArea {
  /** Null when there is no reference point: every market is nearby. */
  readonly reference: ReferencePoint | null;
  readonly radiusKm: ComparisonRadiusKm;
}

/** No reference point and no limit: every market may be recommended. */
export const UNRESTRICTED_AREA: ComparisonArea = { reference: null, radiusKm: null };

export interface LocatedMarket {
  readonly id: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
}

export interface MarketPlacement {
  /** Inside the comparison area: may be shown as best price or cheapest. */
  readonly nearby: boolean;
  /** From the reference point; null without a reference point or market coordinates. */
  readonly distanceMeters: number | null;
}

/** A market without coordinates is nearby: it was most likely registered locally. */
export function placeMarket(area: ComparisonArea, market: Omit<LocatedMarket, 'id'>): MarketPlacement {
  const distanceMeters = area.reference && market.latitude !== null && market.longitude !== null
    ? haversineMeters(area.reference.point, { latitude: market.latitude, longitude: market.longitude })
    : null;
  const nearby = distanceMeters === null || area.radiusKm === null || distanceMeters <= area.radiusKm * 1000;
  return { nearby, distanceMeters };
}

/** Placement of each market, by id. */
export class MarketPlacements {
  private readonly byId: ReadonlyMap<string, MarketPlacement>;

  constructor(area: ComparisonArea, markets: ReadonlyArray<LocatedMarket>) {
    this.byId = new Map(markets.map((market) => [market.id, placeMarket(area, market)]));
  }

  /** Unknown markets have no coordinates here, so they count as nearby. */
  of(marketId: string): MarketPlacement {
    return this.byId.get(marketId) ?? { nearby: true, distanceMeters: null };
  }

  isNearby(marketId: string): boolean {
    return this.of(marketId).nearby;
  }
}

/** Outside the comparison area: shown under "Other places", never recommended. */
export type Elsewhere<T> = T & { readonly distanceMeters: number };

export interface ProximityGroups<T> {
  readonly nearby: T[];
  /** Nearest first. */
  readonly elsewhere: Array<Elsewhere<T>>;
}

/** Splits items by the placement of their market; items without a market are nearby. */
export function groupByProximity<T>(
  items: ReadonlyArray<T>,
  marketIdOf: (item: T) => string | null,
  placements: MarketPlacements,
): ProximityGroups<T> {
  const nearby: T[] = [];
  const elsewhere: Array<Elsewhere<T>> = [];
  for (const item of items) {
    const marketId = marketIdOf(item);
    const placement = marketId === null ? null : placements.of(marketId);
    if (!placement || placement.nearby || placement.distanceMeters === null) nearby.push(item);
    else elsewhere.push({ ...item, distanceMeters: placement.distanceMeters });
  }
  return { nearby, elsewhere: elsewhere.sort((a, b) => a.distanceMeters - b.distanceMeters) };
}
