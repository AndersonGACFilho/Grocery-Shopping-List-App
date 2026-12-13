import { PurchaseWithItems } from '../../../src/core/domain/entities';
import { anchorItems } from '../../../src/core/pricing/AnchorItems';
import { checkPriceEntry } from '../../../src/core/pricing/EntryValidator';
import {
  HistoricalResidual,
  TripItem,
  calibrateThresholds,
  classScales,
  classifyTrip,
  confirmPromotion,
  tripCenter,
} from '../../../src/core/pricing/PromotionDetector';
import { seededRandom } from '../../../src/core/pricing/RobustStats';

describe('checkPriceEntry', () => {
  const check = (price: number, reference: number | null, markedAsPromotion = false) =>
    checkPriceEntry({ normalizedPriceInMinorUnits: price, referenceInMinorUnits: reference, markedAsPromotion });

  it('asks about a misplaced comma before anything else', () => {
    expect(check(4990, 499)).toBe('misplaced_comma');
    expect(check(50, 499)).toBe('misplaced_comma');
  });

  it('asks about the unit when the price is about 1000x off', () => {
    expect(check(899000, 899)).toBe('wrong_unit');
  });

  it('uses the fixed 2.5x / 0.4x cut-offs', () => {
    expect(check(1250, 500)).toBe('unusual_price');
    expect(check(1240, 500)).toBeNull();
    expect(check(200, 500)).toBe('unusual_price');
    expect(check(210, 500)).toBeNull();
    expect(check(200, 500, true)).toBeNull();
  });

  it('stays silent without a reference', () => {
    expect(check(1000, null)).toBeNull();
  });
});

const gaussianHistory = (count: number, sd: number, varianceClass: HistoricalResidual['varianceClass'] = 'packaged'): HistoricalResidual[] => {
  const random = seededRandom(3);
  return Array.from({ length: count }, () => {
    const u = Math.max(1e-12, random());
    return { varianceClass, value: Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random()) * sd };
  });
};

const item = (key: string, logRelative: number, overrides: Partial<TripItem> = {}): TripItem => ({
  key, logRelative, varianceClass: 'packaged', promotionFlag: null, ...overrides,
});

describe('promotion detection', () => {
  const history = gaussianHistory(60, 0.04);

  it('centers a trip on its own median so a wrong deflator does not create promotions', () => {
    // The whole trip is 6% below the reference (deflator overestimated inflation).
    const trip = ['a', 'b', 'c', 'd', 'e', 'f'].map((key, index) => item(key, -0.06 + (index - 2.5) * 0.004));
    expect(tripCenter(trip)).toBeCloseTo(-0.06, 3);
    expect(classifyTrip(trip, history).every((signal) => signal.signal === 'normal')).toBe(true);
  });

  it('flags a probable promotion with a one-sided rule: M ≤ −2.5 and at least 10% below', () => {
    const trip = [item('promo', Math.log(0.82)), ...['a', 'b', 'c', 'd', 'e'].map((key) => item(key, 0.005))];
    const [promo] = classifyTrip(trip, history);
    expect(promo?.signal).toBe('probable_promotion');
    expect(promo?.score).toBeLessThanOrEqual(-2.5);
  });

  it('labels smaller drops as below normal and big rises as above normal, not errors', () => {
    const scale = classScales(history).packaged;
    const trip = [
      item('dip', -2 * scale), item('spike', 4 * scale),
      ...['a', 'b', 'c', 'd', 'e'].map((key) => item(key, 0)),
    ];
    const signals = classifyTrip(trip, history);
    expect(signals.find((signal) => signal.key === 'dip')?.signal).toBe('below_normal');
    expect(signals.find((signal) => signal.key === 'spike')?.signal).toBe('above_normal');
  });

  it('lets the manual flag win', () => {
    const signals = classifyTrip([item('x', Math.log(0.5), { promotionFlag: false }), item('y', 0, { promotionFlag: true })], history);
    expect(signals.map((signal) => signal.signal)).toEqual(['regular', 'promotion']);
  });

  it('falls back to a 15% drop with fewer than 20 residuals', () => {
    const signals = classifyTrip([item('x', Math.log(0.84)), item('y', Math.log(0.9))], gaussianHistory(5, 0.04));
    expect(signals.map((signal) => signal.signal)).toEqual(['probable_promotion', 'normal']);
  });

  it('uses class scales shrunk toward the global one, with floors', () => {
    const scales = classScales([...gaussianHistory(60, 0.001), ...gaussianHistory(4, 0.3, 'variable')]);
    expect(scales.packaged).toBe(0.05);
    expect(scales.variable).toBeGreaterThanOrEqual(0.1);
    expect(scales.variable).toBeLessThan(0.3);
  });

  it('confirms promotions with a V-shaped return and reclassifies a lasting drop', () => {
    const reference = Math.log(1000);
    const low = Math.log(800);
    expect(confirmPromotion(low, reference, Math.log(990))).toBe('confirmed');
    expect(confirmPromotion(low, reference, Math.log(810))).toBe('new_regular_price');
    expect(confirmPromotion(low, reference, Math.log(900))).toBe('probable');
    expect(confirmPromotion(low, reference, null)).toBe('probable');
  });

  it('recalibrates thresholds by F1 after 10 answers', () => {
    expect(calibrateThresholds([])).toEqual({ probableZ: -2.5, minDrop: 0.1 });
    const answers = [
      ...Array.from({ length: 6 }, () => ({ score: -1.8, centeredLogRelative: Math.log(0.88), wasPromotion: true })),
      ...Array.from({ length: 6 }, () => ({ score: -1.2, centeredLogRelative: Math.log(0.96), wasPromotion: false })),
    ];
    expect(calibrateThresholds(answers)).toEqual({ probableZ: -1.5, minDrop: 0.1 });
  });
});

describe('anchorItems', () => {
  const purchase = (id: string, productIds: string[]): PurchaseWithItems => ({
    id, cycleId: 'c', purchaseDate: '2026-11-01', purchaseTime: '10:00:00', totalInCents: 0, createdAt: '2026-11-01',
    items: productIds.map((productId, index) => ({ id: `${id}${index}`, purchaseId: id, productId, quantity: 1, unitPriceInCents: 1, totalInCents: 1 })),
  });

  it('prefers frequent packaged products not yet priced here', () => {
    const purchases = [
      purchase('1', ['rice', 'tomato', 'coffee', 'soap']),
      purchase('2', ['rice', 'tomato', 'coffee']),
      purchase('3', ['rice', 'tomato', 'beans']),
    ];
    const anchors = anchorItems(purchases, (productId) => (productId === 'tomato' ? 'variable' : 'packaged'), new Set(['coffee']));
    expect(anchors).toEqual(['rice', 'tomato']);
  });
});
