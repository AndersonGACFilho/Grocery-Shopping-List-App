import {
  evaluateCycleRetention,
  MAX_RETAINED_CYCLES,
} from '../../src/core/domain/CycleRetentionPolicy';
import { BillingCycle } from '../../src/core/domain/entities';

describe('CycleRetentionPolicy (Domain Service)', () => {
  function makeCycle(id: string, startDate: string, endDate: string): BillingCycle {
    return {
      id,
      walletId: 'w1',
      startDate,
      endDate,
      budgetInCents: 120000,
      createdAt: `${startDate}T00:00:00Z`,
    };
  }

  it('keeps all cycles when total cycles are <= 7 (Current + 6 previous)', () => {
    const current = makeCycle('c_current', '2026-08-10', '2026-09-09');
    const previous = [
      makeCycle('c_prev1', '2026-07-10', '2026-08-09'),
      makeCycle('c_prev2', '2026-06-10', '2026-07-09'),
      makeCycle('c_prev3', '2026-05-10', '2026-06-09'),
      makeCycle('c_prev4', '2026-04-10', '2026-05-09'),
      makeCycle('c_prev5', '2026-03-10', '2026-04-09'),
      makeCycle('c_prev6', '2026-02-10', '2026-03-09'),
    ];

    const result = evaluateCycleRetention(current.id, [current, ...previous]);

    expect(result.cyclesToKeep.length).toBe(7);
    expect(result.cyclesToPrune.length).toBe(0);
    expect(result.cyclesToKeep.map((c) => c.id)).toContain(current.id);
  });

  it('flags cycles beyond 7th as eligible for pruning while never pruning current cycle', () => {
    const current = makeCycle('c_current', '2026-08-10', '2026-09-09');
    const previous = [
      makeCycle('c_prev1', '2026-07-10', '2026-08-09'),
      makeCycle('c_prev2', '2026-06-10', '2026-07-09'),
      makeCycle('c_prev3', '2026-05-10', '2026-06-09'),
      makeCycle('c_prev4', '2026-04-10', '2026-05-09'),
      makeCycle('c_prev5', '2026-03-10', '2026-04-09'),
      makeCycle('c_prev6', '2026-02-10', '2026-03-09'),
      makeCycle('c_prev7_old', '2026-01-10', '2026-02-09'),
      makeCycle('c_prev8_older', '2025-12-10', '2026-01-09'),
    ];

    const result = evaluateCycleRetention(current.id, [current, ...previous]);

    expect(result.cyclesToKeep.length).toBe(MAX_RETAINED_CYCLES);
    expect(result.cyclesToKeep.map((c) => c.id)).toContain('c_current');
    expect(result.cyclesToKeep.map((c) => c.id)).toContain('c_prev1');
    expect(result.cyclesToKeep.map((c) => c.id)).toContain('c_prev6');

    expect(result.cyclesToPrune.length).toBe(2);
    expect(result.cyclesToPrune.map((c) => c.id)).toEqual(['c_prev7_old', 'c_prev8_older']);
  });

  it('handles empty cycle lists safely', () => {
    const result = evaluateCycleRetention('none', []);
    expect(result.cyclesToKeep).toEqual([]);
    expect(result.cyclesToPrune).toEqual([]);
  });
});
