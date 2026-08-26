import { BillingCycle } from './entities';

export const MAX_RETAINED_CYCLES = 7; // Current cycle + 6 previous billing cycles

export interface RetentionEvaluationResult {
  readonly cyclesToKeep: ReadonlyArray<BillingCycle>;
  readonly cyclesToPrune: ReadonlyArray<BillingCycle>;
}

/**
 * Evaluates which cycles should be kept and which can be pruned under the retention policy.
 *
 * Rules:
 * 1. Current cycle is ALWAYS retained, regardless of date or position.
 * 2. Up to 6 previous completed billing cycles are retained.
 * 3. Any cycles older than the 6 previous cycles are flagged for pruning.
 *
 * @param currentCycleId ID of the active/current billing cycle.
 * @param allCycles All billing cycles currently stored in persistence.
 */
export function evaluateCycleRetention(
  currentCycleId: string,
  allCycles: ReadonlyArray<BillingCycle>
): RetentionEvaluationResult {
  if (allCycles.length === 0) {
    return { cyclesToKeep: [], cyclesToPrune: [] };
  }

  // Sort cycles descending by startDate (newest first)
  const sortedCycles = [...allCycles].sort((a, b) => b.startDate.localeCompare(a.startDate));

  const currentCycle = sortedCycles.find((c) => c.id === currentCycleId);
  const otherCycles = sortedCycles.filter((c) => c.id !== currentCycleId);

  // Take up to (MAX_RETAINED_CYCLES - 1) previous cycles
  const maxPrevious = MAX_RETAINED_CYCLES - (currentCycle ? 1 : 0);
  const previousCyclesToKeep = otherCycles.slice(0, maxPrevious);
  const cyclesToPrune = otherCycles.slice(maxPrevious);

  const cyclesToKeep = currentCycle
    ? [currentCycle, ...previousCyclesToKeep]
    : previousCyclesToKeep;

  return {
    cyclesToKeep,
    cyclesToPrune,
  };
}
