import { Deflator, DeflatorKey } from '../../../src/core/pricing/Deflator';
import { IpcaTree } from '../../../src/core/pricing/IpcaTree';
import { monthIndex } from '../../../src/core/date/LocalDate';
import { aggregateMonthly, deflateObservations, profileForProduct } from '../../../src/core/pricing/PriceSeries';
import { IPCA_NODES, monthlyRates, priceRecord } from './fixtures';

const tree = new IpcaTree(IPCA_NODES);
const m = monthIndex;
const tomatoKey: DeflatorKey = { productNodeId: '7193', categoryNodeId: null, varianceClass: 'variable' };
const packagedKey: DeflatorKey = { productNodeId: null, categoryNodeId: null, varianceClass: 'packaged' };

describe('Deflator', () => {
  const rates = [
    ...monthlyRates('7171', '2026-01', '2026-10', 0.5),
    ...monthlyRates('7193', '2026-01', '2026-10', (month) => (month === '2026-03' ? 20 : -2)),
    ...monthlyRates('7611', '2026-01', '2026-10', 0.2),
  ];
  const deflator = new Deflator(tree, rates);

  it('uses the product subitem, then the category node, then the aggregate', () => {
    expect(deflator.step(tomatoKey, m('2026-03'))).toMatchObject({ source: 'subitem', logChange: Math.log1p(0.2) });
    const cleaning: DeflatorKey = { productNodeId: '7612', categoryNodeId: '7611', varianceClass: 'packaged' };
    expect(deflator.step(cleaning, m('2026-03'))).toMatchObject({ source: 'item', logChange: Math.log1p(0.002) });
    expect(deflator.step(packagedKey, m('2026-03'))).toMatchObject({ source: 'aggregate', logChange: Math.log1p(0.005) });
  });

  it('accumulates log levels in both directions', () => {
    const forward = deflator.logLevel(packagedKey, m('2026-01'), m('2026-04'));
    expect(forward).toBeCloseTo(3 * Math.log1p(0.005), 12);
    expect(deflator.logLevel(packagedKey, m('2026-04'), m('2026-01'))).toBeCloseTo(-forward, 12);
    expect(deflator.logLevel(packagedKey, m('2026-04'), m('2026-04'))).toBe(0);
  });

  it('falls back from the chosen region to the national series', () => {
    const regional = new Deflator(tree, [...rates, ...monthlyRates('7171', '2026-05', '2026-05', 1.0, '43')], '43');
    expect(regional.step(packagedKey, m('2026-05')).logChange).toBeCloseTo(Math.log1p(0.01), 12);
    expect(regional.step(packagedKey, m('2026-06')).logChange).toBeCloseTo(Math.log1p(0.005), 12);
  });

  it('uses IPCA-15 for an unpublished month: same node first, then the aggregate', () => {
    const withIpca15 = new Deflator(tree, [
      ...rates,
      ...monthlyRates('7193', '2026-11', '2026-11', 7, 'BR', '7062'),
      ...monthlyRates('7171', '2026-11', '2026-11', 0.3, 'BR', '7062'),
    ]);
    expect(withIpca15.step(tomatoKey, m('2026-11'))).toMatchObject({ source: 'ipca15', logChange: Math.log1p(0.07) });
    expect(withIpca15.step(packagedKey, m('2026-11'))).toMatchObject({ source: 'ipca15', logChange: Math.log1p(0.003) });
    expect(withIpca15.step(packagedKey, m('2026-11')).omega).toBeGreaterThan(withIpca15.step(packagedKey, m('2026-10')).omega);
  });

  it('projects only the aggregate, never a seasonal subitem', () => {
    const step = deflator.step(tomatoKey, m('2026-12'));
    expect(step.source).toBe('projected');
    expect(step.logChange).toBeCloseTo(Math.log1p(0.005), 12);
  });

  it('uses the default rate with offline uncertainty when nothing is cached', () => {
    const offline = new Deflator(tree, []);
    expect(offline.hasOfficialData()).toBe(false);
    const step = offline.step(packagedKey, m('2026-03'));
    expect(step).toMatchObject({ source: 'default', logChange: Math.log1p(0.004) });
    expect(step.omega).toBeCloseTo(0.009, 12);
  });

  it('gives each level its own monthly uncertainty', () => {
    expect(deflator.step(tomatoKey, m('2026-02')).omega).toBeCloseTo(0.003, 12);
    expect(deflator.step(packagedKey, m('2026-02')).omega).toBeCloseTo(0.004, 12);
    expect(deflator.step({ ...packagedKey, varianceClass: 'variable' }, m('2026-02')).omega).toBeCloseTo(0.012, 12);
    expect(deflator.errorVariance(packagedKey, m('2026-01'), m('2026-03'))).toBeCloseTo(2 * 0.004 ** 2, 12);
  });

  it('does not turn a 20% tomato jump into a market difference', () => {
    const profiles = new Map([['tomato', profileForProduct({ id: 'tomato', measureUnit: 'kg', ipcaCategoryId: '7193' }, null)]]);
    const observations = aggregateMonthly([
      priceRecord({ productId: 'tomato', marketId: 'A', recordedOn: '2026-02-10', normalizedPriceInMinorUnits: 800, normalizedUnit: 'kg' }),
      priceRecord({ productId: 'tomato', marketId: 'B', recordedOn: '2026-03-10', normalizedPriceInMinorUnits: 960, normalizedUnit: 'kg' }),
    ], profiles);
    const [a, b] = deflateObservations(observations, profiles, deflator, m('2026-03'));
    expect(Math.abs((a?.logPrice ?? 0) - (b?.logPrice ?? 0))).toBeLessThan(1e-3);

    const aggregateOnly = new Map([['tomato', profileForProduct({ id: 'tomato', measureUnit: 'kg', ipcaCategoryId: null }, null)]]);
    const [a2, b2] = deflateObservations(observations, aggregateOnly, deflator, m('2026-03'));
    expect((b2?.logPrice ?? 0) - (a2?.logPrice ?? 0)).toBeGreaterThan(0.17);
  });
});
