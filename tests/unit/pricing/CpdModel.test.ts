import { monthIndex } from '../../../src/core/date/LocalDate';
import { PriceRecord } from '../../../src/core/domain/entities';
import { fitCpd } from '../../../src/core/pricing/CpdModel';
import { Deflator, MonthlyRate } from '../../../src/core/pricing/Deflator';
import { IpcaTree } from '../../../src/core/pricing/IpcaTree';
import { estimatePersonalInflation } from '../../../src/core/pricing/PersonalInflation';
import { aggregateMonthly, deflateObservations, productImportance, profileForProduct } from '../../../src/core/pricing/PriceSeries';
import { compareMarkets, assessDifference, estimateListTotals } from '../../../src/core/pricing/StoreComparison';
import { IPCA_NODES, priceRecord, syntheticWorld } from './fixtures';

const tree = new IpcaTree(IPCA_NODES);

function fitWorld(records: PriceRecord[], rates: MonthlyRate[], referenceMonth: string) {
  const deflator = new Deflator(tree, rates);
  const profiles = new Map(records.map((record) => [record.productId, profileForProduct({ id: record.productId, measureUnit: 'un', ipcaCategoryId: null }, null)]));
  const reference = monthIndex(referenceMonth);
  const monthly = aggregateMonthly(records, profiles);
  const officiallyDeflated = deflateObservations(monthly, profiles, deflator, reference);
  const personal = estimatePersonalInflation(officiallyDeflated, deflator.hasOfficialData());
  const deflated = deflateObservations(monthly, profiles, deflator, reference, personal.kappa);
  const fit = fitCpd(deflated, { referenceMonth: reference, importance: productImportance(records), hasOfficialData: deflator.hasOfficialData() });
  const errorVariance = (a: number, b: number) => deflator.errorVariance({ productNodeId: null, categoryNodeId: null, varianceClass: 'packaged' }, Math.round(a), Math.round(b))
    + personal.posteriorVariance * (a - b) ** 2;
  return { fit, personal, errorVariance };
}

describe('CPD model with one trip a month', () => {
  it('recovers known market levels when markets alternate month by month', () => {
    const world = syntheticWorld({ months: 18, markets: { A: 0, B: Math.log(1.08), C: Math.log(0.95) } });
    const { fit, errorVariance } = fitWorld(world.records, world.rates, '2026-06');

    const levelAB = (fit.marketLevels.get('B') ?? 0) - (fit.marketLevels.get('A') ?? 0);
    const levelCA = (fit.marketLevels.get('C') ?? 0) - (fit.marketLevels.get('A') ?? 0);
    expect(levelAB).toBeCloseTo(Math.log(1.08), 1);
    expect(levelCA).toBeCloseTo(Math.log(0.95), 1);
    expect(Math.abs(levelAB - Math.log(1.08))).toBeLessThan(0.025);

    const comparison = compareMarkets(fit, 'B', 'A', errorVariance);
    expect(comparison.verdict).toBe('more_expensive');
    expect(comparison.low).toBeGreaterThan(0);
    expect(comparison.probabilityACheaper).toBeLessThan(0.05);
  });

  it('calls equal markets equivalent or inconclusive, never different', () => {
    const world = syntheticWorld({ months: 18, markets: { A: 0, B: 0 }, seed: 11 });
    const { fit, errorVariance } = fitWorld(world.records, world.rates, '2026-06');
    expect(['equivalent', 'inconclusive']).toContain(compareMarkets(fit, 'A', 'B', errorVariance).verdict);
  });

  it('gives smaller standard errors with more data', () => {
    const short = fitWorld(syntheticWorld({ months: 6, markets: { A: 0, B: 0.05 } }).records, syntheticWorld({ months: 6, markets: { A: 0, B: 0.05 } }).rates, '2025-06');
    const long = syntheticWorld({ months: 24, markets: { A: 0, B: 0.05 } });
    const longFit = fitWorld(long.records, long.rates, '2026-12');
    expect(longFit.fit.differenceVariance('A', 'B')).toBeLessThan(short.fit.differenceVariance('A', 'B'));
  });

  it('marks markets without enough shared products as not comparable', () => {
    const records = [
      ...['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].flatMap((productId, index) => [
        priceRecord({ productId, marketId: 'A', recordedOn: '2026-01-10', normalizedPriceInMinorUnits: 500 + index * 100 }),
        priceRecord({ productId, marketId: 'B', recordedOn: '2026-02-10', normalizedPriceInMinorUnits: 520 + index * 100 }),
      ]),
      priceRecord({ productId: 'x1', marketId: 'D', recordedOn: '2026-03-10', normalizedPriceInMinorUnits: 510 }),
      priceRecord({ productId: 'x2', marketId: 'D', recordedOn: '2026-03-10', normalizedPriceInMinorUnits: 610 }),
      priceRecord({ productId: 'island', marketId: 'E', recordedOn: '2026-03-10', normalizedPriceInMinorUnits: 990 }),
    ];
    const { fit, errorVariance } = fitWorld(records, [], '2026-03');
    expect(fit.areComparable('A', 'B')).toBe(true);
    expect(fit.linkingProducts('D')).toBe(2);
    expect(compareMarkets(fit, 'A', 'D', errorVariance).verdict).toBe('not_comparable');
    expect(compareMarkets(fit, 'A', 'E', errorVariance).verdict).toBe('not_comparable');
    expect(fit.predict('island|un', 'A')).toBeNull();
  });

  it('predicts never observed product × market cells as estimated, with shrunk observed effects', () => {
    const world = syntheticWorld({ months: 12, markets: { A: 0, B: 0.1 }, interaction: 0.1 });
    const { fit } = fitWorld(world.records, world.rates, '2025-12');
    const observed = [...fit.cells.values()][0];
    expect(observed).toBeDefined();
    const prediction = fit.predict(observed!.itemKey, observed!.marketId);
    expect(prediction?.estimated).toBe(false);
    const residual = fit.residuals.get(`${observed!.itemKey}#${observed!.marketId}`) ?? 0;
    expect(Math.abs(fit.itemMarketEffect(observed!.itemKey, observed!.marketId))).toBeLessThanOrEqual(Math.abs(residual));

    const unobserved = [...fit.itemLevels.keys()].flatMap((itemKey) => ['A', 'B'].map((marketId) => ({ itemKey, marketId })))
      .find(({ itemKey, marketId }) => !fit.cell(itemKey, marketId));
    if (unobserved) expect(fit.predict(unobserved.itemKey, unobserved.marketId)?.estimated).toBe(true);
  });

  it('re-estimates k by moments only with enough multi-market evidence, within bounds', () => {
    const rich = syntheticWorld({ months: 24, markets: { A: 0, B: 0.03, C: -0.02 }, interaction: 0.05, products: 30, perTrip: 20 });
    const { fit } = fitWorld(rich.records, rich.rates, '2026-12');
    expect(fit.k).toBeGreaterThanOrEqual(1);
    expect(fit.k).toBeLessThanOrEqual(10);

    const poor = syntheticWorld({ months: 4, markets: { A: 0, B: 0.03 } });
    expect(fitWorld(poor.records, poor.rates, '2025-04').fit.k).toBe(2);
    expect(fitWorld(poor.records, [], '2025-04').fit.k).toBe(3);
  });

  it('keeps a single bad entry from moving the market level', () => {
    const world = syntheticWorld({ months: 18, markets: { A: 0, B: Math.log(1.08) } });
    const clean = fitWorld(world.records, world.rates, '2026-06').fit;
    const typo = world.records.map((record, index) => (index === 3 ? { ...record, normalizedPriceInMinorUnits: record.normalizedPriceInMinorUnits * 10 } : record));
    const dirty = fitWorld(typo, world.rates, '2026-06').fit;
    const level = (fit: typeof clean) => (fit.marketLevels.get('B') ?? 0) - (fit.marketLevels.get('A') ?? 0);
    expect(Math.abs(level(dirty) - level(clean))).toBeLessThan(0.01);
  });
});

describe('interval calibration', () => {
  it('keeps the 90% interval close to its nominal coverage on synthetic monthly data', () => {
    let covered = 0;
    let total = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      for (const [months, ratio] of [[12, 1.03], [18, 1.08], [24, 1.0]] as const) {
        const world = syntheticWorld({ months, markets: { A: 0, B: Math.log(ratio), C: Math.log(0.95) }, seed, interaction: 0.03 });
        const reference = `${2025 + Math.floor((months - 1) / 12)}-${String(((months - 1) % 12) + 1).padStart(2, '0')}`;
        const { fit, errorVariance } = fitWorld(world.records, world.rates, reference);
        const comparison = compareMarkets(fit, 'B', 'A', errorVariance);
        total += 1;
        if (comparison.low <= Math.log(ratio) && Math.log(ratio) <= comparison.high) covered += 1;
      }
    }
    expect(covered / total).toBeGreaterThanOrEqual(0.8);
  });
});

describe('personal inflation', () => {
  it('detects a basket drifting faster than the deflator and shrinks it', () => {
    // Prices grow 0.8%/month but the "official" deflator says 0.5%/month.
    const world = syntheticWorld({ months: 24, markets: { A: 0, B: 0.02 }, inflationPercent: 0.8, noise: 0.01 });
    const officialRates = world.rates.map((rate) => ({ ...rate, ratePercent: 0.5 }));
    const { personal } = fitWorld(world.records, officialRates, '2026-12');
    expect(personal.rawKappa).toBeGreaterThan(0.002);
    expect(personal.kappa).toBeGreaterThan(0);
    expect(personal.kappa).toBeLessThanOrEqual(personal.rawKappa);
  });

  it('stays at zero without repeat pairs', () => {
    expect(estimatePersonalInflation([], true)).toMatchObject({ kappa: 0, pairs: 0, posteriorVariance: 0.0015 ** 2 });
  });
});

describe('comparison rules', () => {
  it('applies the 90% interval rules', () => {
    expect(assessDifference(-0.06, 0.01).verdict).toBe('cheaper');
    expect(assessDifference(0.06, 0.01).verdict).toBe('more_expensive');
    expect(assessDifference(0.004, 0.005).verdict).toBe('equivalent');
    expect(assessDifference(-0.03, 0.03).verdict).toBe('inconclusive');
    // significant but below the 1% meaningful difference
    expect(assessDifference(-0.005, 0.001).verdict).toBe('equivalent');
    expect(assessDifference(0, Number.POSITIVE_INFINITY).probabilityACheaper).toBe(0.5);
  });

  it('adds the deflator error between visit dates', () => {
    const world = syntheticWorld({ months: 18, markets: { A: 0, B: Math.log(1.03) } });
    const { fit, errorVariance } = fitWorld(world.records, world.rates, '2026-06');
    const withDeflator = compareMarkets(fit, 'A', 'B', errorVariance);
    const withoutDeflator = compareMarkets(fit, 'A', 'B', () => 0);
    expect(withDeflator.standardError).toBeGreaterThanOrEqual(withoutDeflator.standardError);
  });

  it('totals a list per market with estimated share and comparison to the cheapest', () => {
    const world = syntheticWorld({ months: 18, markets: { A: 0, B: Math.log(1.1) } });
    const { fit, errorVariance } = fitWorld(world.records, world.rates, '2026-06');
    const lines = [...fit.itemLevels.keys()].slice(0, 10).map((itemKey) => ({ itemKey, quantity: 2, contentFactor: 1 }));
    lines.push({ itemKey: 'never|un', quantity: 1, contentFactor: 1 });
    const totals = estimateListTotals(fit, lines, ['A', 'B'], errorVariance);
    expect(totals.map((total) => total.marketId)).toEqual(['A', 'B']);
    expect(totals[0]?.versusCheapest).toBeNull();
    expect(totals[0]?.missingCount).toBe(1);
    expect(totals[1]?.versusCheapest?.deltaLog).toBeGreaterThan(0.05);
    expect(['more_expensive', 'inconclusive']).toContain(totals[1]?.versusCheapest?.verdict);
    expect(totals[0]!.estimatedCount + totals[0]!.observedCount).toBe(10);
    expect(Number.isInteger(totals[0]!.totalInMinorUnits)).toBe(true);
  });
});
