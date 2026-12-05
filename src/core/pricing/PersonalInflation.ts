import { MonthlyObservation } from './PriceSeries';
import { PRICING_CONFIG } from './pricingConfig';
import { huberWeight, robustScale } from './RobustStats';

export interface PersonalInflationEstimate {
  /** Shrunk monthly drift beyond the official deflator, in log units. */
  readonly kappa: number;
  readonly rawKappa: number;
  readonly standardError: number;
  /**
   * Posterior variance of κ (V₀·SE²/(V₀+SE²)): a level error that grows with
   * the distance in months between two markets' visits.
   */
  readonly posteriorVariance: number;
  readonly pairs: number;
}

interface RepeatPair {
  readonly months: number;
  readonly change: number;
}

/**
 * How much the user's own basket drifts away from the official deflator.
 * Repeat-sales on same product × same market pairs of already deflated
 * prices: κ̂ = ΣΔ·z / ΣΔ² (Huber IRLS), so pairs far apart in time weigh more
 * than noisy 1-month pairs. κ̂ is then shrunk toward 0 with a prior variance
 * V₀: κ* = κ̂ · V₀ / (V₀ + SE²), a continuous transition with no thresholds.
 */
export function estimatePersonalInflation(
  deflated: ReadonlyArray<MonthlyObservation>,
  hasOfficialData: boolean,
): PersonalInflationEstimate {
  const config = PRICING_CONFIG.personalInflation;
  const pairs = repeatPairs(deflated);
  const priorVariance = (hasOfficialData ? config.priorSdWithIpca : config.priorSdOffline) ** 2;
  if (pairs.length < 2) {
    return { kappa: 0, rawKappa: 0, standardError: Number.POSITIVE_INFINITY, posteriorVariance: priorVariance, pairs: pairs.length };
  }

  let weights = pairs.map(() => 1);
  let kappa = 0;
  let scale = 0;
  for (let round = 0; round < config.irlsRounds; round += 1) {
    const numerator = pairs.reduce((sum, pair, index) => sum + (weights[index] ?? 0) * pair.months * pair.change, 0);
    const denominator = pairs.reduce((sum, pair, index) => sum + (weights[index] ?? 0) * pair.months ** 2, 0);
    kappa = denominator > 0 ? numerator / denominator : 0;
    const residuals = pairs.map((pair) => pair.change - kappa * pair.months);
    scale = Math.max(robustScale(residuals, 0), 0.01);
    weights = residuals.map((residual) => huberWeight(residual / scale, config.huberC));
  }
  const information = pairs.reduce((sum, pair, index) => sum + (weights[index] ?? 0) * pair.months ** 2, 0);
  const standardError = information > 0 ? scale / Math.sqrt(information) : Number.POSITIVE_INFINITY;
  const finite = Number.isFinite(standardError);
  const shrink = finite ? priorVariance / (priorVariance + standardError ** 2) : 0;
  const posteriorVariance = finite ? (priorVariance * standardError ** 2) / (priorVariance + standardError ** 2) : priorVariance;
  return { kappa: kappa * shrink, rawKappa: kappa, standardError, posteriorVariance, pairs: pairs.length };
}

/** Consecutive observations of the same item at the same market. */
function repeatPairs(observations: ReadonlyArray<MonthlyObservation>): RepeatPair[] {
  const series = new Map<string, MonthlyObservation[]>();
  for (const observation of observations) {
    const key = `${observation.itemKey}#${observation.marketId}`;
    const list = series.get(key) ?? [];
    list.push(observation);
    series.set(key, list);
  }
  const pairs: RepeatPair[] = [];
  for (const list of series.values()) {
    list.sort((a, b) => a.month - b.month);
    for (let index = 1; index < list.length; index += 1) {
      const previous = list[index - 1] as MonthlyObservation;
      const current = list[index] as MonthlyObservation;
      const months = current.month - previous.month;
      if (months > 0) pairs.push({ months, change: current.logPrice - previous.logPrice });
    }
  }
  return pairs;
}
