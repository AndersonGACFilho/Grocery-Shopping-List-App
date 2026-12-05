import { GeoPoint } from './entities';

const EARTH_RADIUS_METERS = 6_371_008.8;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Great-circle distance in meters. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function median(values: ReadonlyArray<number>): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] as number;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] as number) + upper) / 2;
}

/** Coordinate-wise median: robust to an occasional bad GPS fix. */
export function medianLocation(points: ReadonlyArray<GeoPoint>): GeoPoint | null {
  const latitude = median(points.map((point) => point.latitude));
  const longitude = median(points.map((point) => point.longitude));
  return latitude === null || longitude === null ? null : { latitude, longitude };
}

/**
 * Rounds a position to a grid of about `meters` so an approximate location can
 * be sent to an online service without revealing the exact spot.
 */
export function coarsenLocation(point: GeoPoint, meters: number): GeoPoint {
  const round = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(6));
  const latitude = round(point.latitude, meters / 111_320);
  // The longitude grid depends on the (already coarse) latitude so the result is stable.
  const lonStep = meters / (111_320 * Math.max(0.01, Math.cos(toRadians(latitude))));
  return { latitude, longitude: round(point.longitude, lonStep) };
}
