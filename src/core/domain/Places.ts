import { GeoFix, GeoPoint, OsmPlace } from './entities';
import { haversineMeters } from './Geo';

export type PlacesFailureReason = 'offline' | 'provider_unavailable' | 'invalid_response';

export class PlacesProviderError extends Error {
  constructor(readonly reason: PlacesFailureReason) {
    super(`Places unavailable: ${reason}`);
    this.name = 'PlacesProviderError';
  }
}

/** Named shops near a point (OpenStreetMap). */
export interface PlacesProvider {
  findNearbyShops(center: GeoPoint, radiusMeters: number): Promise<OsmPlace[]>;
}

/** Used when no provider is configured: every call reports being offline. */
export const OFFLINE_PLACES_PROVIDER: PlacesProvider = {
  findNearbyShops: () => Promise.reject(new PlacesProviderError('offline')),
};

export const PLACES_CONFIG = {
  /** The position sent online is rounded to a grid of about this size. */
  privacyGridMeters: 50,
  /** Extra search radius covering the rounding above. */
  searchMarginMeters: 50,
  /** At most this many shops are kept as candidates. */
  maxCandidates: 20,
  /** A queued lookup is abandoned (asked manually) after this many days. */
  lookupExpiryDays: 14,
  /** Retry delay after a failure: doubles from the base up to the cap. */
  retryBaseMinutes: 5,
  retryMaxMinutes: 360,
  /** A lookup of a purchase never finished is dropped after this long. */
  orphanLookupHours: 24,
} as const;

/** OSM shop kinds that sell groceries; listed before any other named shop. */
const GROCERY_KINDS = new Set([
  'supermarket', 'convenience', 'greengrocer', 'butcher', 'bakery', 'deli', 'wholesale', 'farm', 'kiosk', 'beverages',
  'frozen_food', 'general', 'marketplace', 'seafood', 'cheese', 'dairy', 'health_food', 'pastry', 'spices', 'alcohol',
  'coffee', 'tea', 'confectionery', 'variety_store', 'department_store',
]);

export function isGroceryKind(kind: string): boolean {
  return GROCERY_KINDS.has(kind);
}

/** Grocery shops first, then by distance; duplicates by OSM id removed. */
export function selectPlaceCandidates(places: ReadonlyArray<OsmPlace>, center: GeoPoint): OsmPlace[] {
  const unique = new Map(places.map((place) => [place.osmId, place]));
  return [...unique.values()]
    .map((place) => ({ place, grocery: isGroceryKind(place.kind), distance: haversineMeters(center, place) }))
    .sort((a, b) => Number(b.grocery) - Number(a.grocery) || a.distance - b.distance)
    .slice(0, PLACES_CONFIG.maxCandidates)
    .map((entry) => entry.place);
}

/** Search radius for a fix: the user's radius plus GPS and privacy margins. */
export function placesSearchRadius(position: GeoFix, nearbyRadiusMeters: number): number {
  return Math.round(nearbyRadiusMeters + Math.min(position.accuracyMeters, 500) + PLACES_CONFIG.searchMarginMeters);
}

/** Delay before the next attempt after `attempts` failures. */
export function lookupRetryDelayMinutes(attempts: number): number {
  return Math.min(PLACES_CONFIG.retryMaxMinutes, PLACES_CONFIG.retryBaseMinutes * 2 ** Math.max(0, attempts - 1));
}
