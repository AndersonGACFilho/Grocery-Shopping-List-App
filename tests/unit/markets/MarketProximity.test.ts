import { GeoFix, GeoPoint } from '../../../src/core/domain/entities';
import {
  ComparisonArea,
  MarketPlacements,
  PROXIMITY_CONFIG,
  UNRESTRICTED_AREA,
  chooseReferencePoint,
  groupByProximity,
  isValidComparisonRadiusKm,
  placeMarket,
} from '../../../src/core/domain/MarketProximity';
import { parseComparisonRadius } from '../../../src/modules/markets/application/MarketSettingsUseCases';

const NOW = new Date('2026-12-05T15:00:00Z');
const TODAY = '2026-12-05';
const HOME: GeoPoint = { latitude: -30.0346, longitude: -51.2177 };
/** About 1 km and 30 km north of Home (1° of latitude ≈ 111 km). */
const NEAR: GeoPoint = { latitude: HOME.latitude + 0.009, longitude: HOME.longitude };
const FAR: GeoPoint = { latitude: HOME.latitude + 0.27, longitude: HOME.longitude };

const fix = (point: GeoPoint, minutesAgo: number): GeoFix => ({
  ...point,
  accuracyMeters: 20,
  capturedAt: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
});

const area = (radiusKm: number | null): ComparisonArea => ({ reference: { point: HOME, source: 'home' }, radiusKm });

describe('chooseReferencePoint', () => {
  const purchases = [
    { purchaseDate: '2026-11-20', latitude: FAR.latitude, longitude: FAR.longitude },
    { purchaseDate: '2026-10-02', latitude: FAR.latitude + 0.001, longitude: FAR.longitude },
    { purchaseDate: '2026-09-15', latitude: FAR.latitude - 0.001, longitude: FAR.longitude },
    // Older than six months, or without a position: ignored.
    { purchaseDate: '2026-05-01', latitude: HOME.latitude, longitude: HOME.longitude },
    { purchaseDate: '2026-11-30', latitude: null, longitude: null },
    { purchaseDate: '2026-11-29' },
  ];
  const base = { sessionPosition: null, home: null, purchases, now: NOW, today: TODAY };

  it('prefers the recent position of the purchase in progress', () => {
    expect(chooseReferencePoint({ ...base, sessionPosition: fix(NEAR, 30), home: HOME })).toEqual({ point: NEAR, source: 'session' });
  });

  it('falls back to Home when the session position is old or missing', () => {
    const staleMinutes = PROXIMITY_CONFIG.sessionPositionMaxAgeMs / 60_000 + 1;
    expect(chooseReferencePoint({ ...base, sessionPosition: fix(NEAR, staleMinutes), home: HOME })).toEqual({ point: HOME, source: 'home' });
    expect(chooseReferencePoint({ ...base, home: HOME })).toEqual({ point: HOME, source: 'home' });
  });

  it('then uses the median position of the purchases of the last six months', () => {
    expect(chooseReferencePoint(base)).toEqual({ point: FAR, source: 'recent_purchases' });
  });

  it('has no reference point without session, Home or recent positions', () => {
    expect(chooseReferencePoint({ ...base, purchases: purchases.slice(3) })).toBeNull();
  });
});

describe('market placement', () => {
  it('keeps markets within the radius nearby and measures every distance', () => {
    const near = placeMarket(area(15), NEAR);
    expect(near.nearby).toBe(true);
    expect(near.distanceMeters).toBeGreaterThan(900);
    expect(near.distanceMeters).toBeLessThan(1100);

    const far = placeMarket(area(15), FAR);
    expect(far.nearby).toBe(false);
    expect((far.distanceMeters ?? 0) / 1000).toBeCloseTo(30, 0);
    expect(placeMarket(area(30), { latitude: HOME.latitude + 0.26, longitude: HOME.longitude }).nearby).toBe(true);
  });

  it('counts a market without coordinates as nearby: it is probably local', () => {
    expect(placeMarket(area(5), { latitude: null, longitude: null })).toEqual({ nearby: true, distanceMeters: null });
  });

  it('does not filter with "No limit" or without a reference point, but still shows distances', () => {
    const unlimited = placeMarket(area(null), FAR);
    expect(unlimited.nearby).toBe(true);
    expect(unlimited.distanceMeters).not.toBeNull();
    expect(placeMarket(UNRESTRICTED_AREA, FAR)).toEqual({ nearby: true, distanceMeters: null });
    expect(placeMarket({ reference: null, radiusKm: 5 }, FAR)).toEqual({ nearby: true, distanceMeters: null });
  });

  it('groups items by the placement of their market, nearest other place first', () => {
    const placements = new MarketPlacements(area(15), [
      { id: 'near', ...NEAR },
      { id: 'far', ...FAR },
      { id: 'farther', latitude: FAR.latitude + 0.1, longitude: FAR.longitude },
      { id: 'unknown', latitude: null, longitude: null },
    ]);
    const items = ['farther', 'near', 'far', 'unknown', 'deleted', null].map((marketId) => ({ marketId }));
    const groups = groupByProximity(items, (item) => item.marketId, placements);
    expect(groups.nearby.map((item) => item.marketId)).toEqual(['near', 'unknown', 'deleted', null]);
    expect(groups.elsewhere.map((item) => item.marketId)).toEqual(['far', 'farther']);
    expect(groups.elsewhere[0]?.distanceMeters).toBeLessThan(groups.elsewhere[1]?.distanceMeters ?? 0);
  });
});

describe('comparison radius setting', () => {
  it('accepts whole kilometers from 1 to 200', () => {
    expect([0.5, 1, 15, 200, 201, Number.NaN].map(isValidComparisonRadiusKm)).toEqual([false, true, true, true, false, false]);
  });

  it('reads "No limit", custom values and falls back to 15 km', () => {
    expect(parseComparisonRadius('unlimited')).toBeNull();
    expect(parseComparisonRadius('42')).toBe(42);
    for (const stored of [null, '', '0', '201', 'abc', '-5']) expect(parseComparisonRadius(stored)).toBe(PROXIMITY_CONFIG.defaultRadiusKm);
  });
});
