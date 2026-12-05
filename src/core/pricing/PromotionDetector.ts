import { PriceVarianceClass } from '../domain/UnitPrice';
import { PRICING_CONFIG } from './pricingConfig';
import { MAD_TO_SIGMA, medianOf, robustScale } from './RobustStats';

export type PriceSignal = 'promotion' | 'regular' | 'probable_promotion' | 'below_normal' | 'above_normal' | 'normal';

export interface TripItem {
  readonly key: string;
  /** ln(price / reference), the reference fitted without this trip. */
  readonly logRelative: number;
  readonly varianceClass: PriceVarianceClass;
  /** Manual flag always wins. */
  readonly promotionFlag: boolean | null;
}

export interface HistoricalResidual {
  readonly varianceClass: PriceVarianceClass;
  readonly value: number;
}

export interface PromotionThresholds {
  readonly probableZ: number;
  readonly minDrop: number;
}

export interface ItemSignal {
  readonly key: string;
  readonly signal: PriceSignal;
  /** Robust z of the trip-centered log relative (null in the fallback rule). */
  readonly score: number | null;
  readonly centeredLogRelative: number;
}

export const DEFAULT_PROMOTION_THRESHOLDS: PromotionThresholds = {
  probableZ: PRICING_CONFIG.promotion.probableZ,
  minDrop: PRICING_CONFIG.promotion.probableMinDrop,
};

/** Minimum items with a reference for the trip median to be meaningful. */
const MIN_ITEMS_TO_CENTER = 5;

/**
 * Within-trip centering: subtracting the median log relative of the same trip
 * absorbs deflator error and that month's store level, so a wrong inflation
 * estimate does not turn every item into a false promotion.
 */
export function tripCenter(items: ReadonlyArray<TripItem>): number {
  const regular = items.filter((item) => item.promotionFlag !== true);
  return regular.length >= MIN_ITEMS_TO_CENTER ? medianOf(regular.map((item) => item.logRelative)) : 0;
}

/**
 * Scale per variance class, shrunk toward the global scale with 15
 * pseudo-residuals and floored (MAD × 1.4826).
 */
export function classScales(history: ReadonlyArray<HistoricalResidual>): Record<PriceVarianceClass, number> {
  const config = PRICING_CONFIG.promotion;
  const global = robustScale(history.map((residual) => residual.value), 0);
  const scaleFor = (varianceClass: PriceVarianceClass) => {
    const values = history.filter((residual) => residual.varianceClass === varianceClass).map((residual) => residual.value);
    const own = values.length > 0 ? MAD_TO_SIGMA * medianOf(values.map(Math.abs)) : global;
    const shrunk = Math.sqrt((values.length * own ** 2 + config.classShrinkPseudoCount * global ** 2) / (values.length + config.classShrinkPseudoCount));
    return Math.max(config.floor[varianceClass], shrunk);
  };
  return { packaged: scaleFor('packaged'), variable: scaleFor('variable') };
}

/**
 * One-sided promotion test on a trip. Promotions are price drops, so the
 * rule looks only downwards: M ≤ −2.5 and at least 10% below the reference.
 * A symmetric |M| > 3.5 rule would miss common 10–20% promotions.
 */
export function classifyTrip(
  items: ReadonlyArray<TripItem>,
  history: ReadonlyArray<HistoricalResidual>,
  thresholds: PromotionThresholds = DEFAULT_PROMOTION_THRESHOLDS,
): ItemSignal[] {
  const config = PRICING_CONFIG.promotion;
  const center = tripCenter(items);
  const fallback = history.length < config.minResiduals;
  const scales = classScales(history);
  return items.map((item) => {
    const centered = item.logRelative - center;
    if (item.promotionFlag !== null) {
      return { key: item.key, signal: item.promotionFlag ? 'promotion' : 'regular', score: null, centeredLogRelative: centered };
    }
    if (fallback) {
      const signal: PriceSignal = centered <= Math.log(1 - config.fallbackDrop) ? 'probable_promotion' : 'normal';
      return { key: item.key, signal, score: null, centeredLogRelative: centered };
    }
    const score = centered / scales[item.varianceClass];
    return { key: item.key, signal: signalFor(score, centered, thresholds), score, centeredLogRelative: centered };
  });
}

function signalFor(score: number, centered: number, thresholds: PromotionThresholds): PriceSignal {
  const config = PRICING_CONFIG.promotion;
  if (score <= thresholds.probableZ && centered <= Math.log(1 - thresholds.minDrop)) return 'probable_promotion';
  if (score <= config.belowNormalZ) return 'below_normal';
  if (score >= config.aboveNormalZ) return 'above_normal';
  return 'normal';
}

export type PromotionOutcome = 'confirmed' | 'new_regular_price' | 'probable';

/**
 * Sales filter adapted to monthly shopping (V shape): a low price followed by
 * a return to the reference confirms a promotion; staying at the low price
 * means a new regular price. Without a new observation it stays probable.
 */
export function confirmPromotion(lowLogPrice: number, referenceLogPrice: number, nextLogPrice: number | null): PromotionOutcome {
  const tolerance = PRICING_CONFIG.promotion.vFilterTolerance;
  if (nextLogPrice === null) return 'probable';
  if (nextLogPrice >= referenceLogPrice + Math.log(1 - tolerance)) return 'confirmed';
  if (Math.abs(nextLogPrice - lowLogPrice) <= Math.log(1 + tolerance)) return 'new_regular_price';
  return 'probable';
}

export interface PromotionAnswer {
  readonly score: number;
  readonly centeredLogRelative: number;
  readonly wasPromotion: boolean;
}

/** After enough user answers, pick the thresholds with the best F1 on them. */
export function calibrateThresholds(answers: ReadonlyArray<PromotionAnswer>): PromotionThresholds {
  if (answers.length < PRICING_CONFIG.promotion.minAnswersToCalibrate) return DEFAULT_PROMOTION_THRESHOLDS;
  const defaults = DEFAULT_PROMOTION_THRESHOLDS;
  // Ties go to the thresholds closest to the defaults (the documented prior).
  const distance = (z: number, drop: number) => Math.abs(z - defaults.probableZ) + 10 * Math.abs(drop - defaults.minDrop);
  let best = { thresholds: defaults, f1: -1 };
  for (const probableZ of [-1.5, -2, -2.5, -3, -3.5]) {
    for (const minDrop of [0.05, 0.1, 0.15, 0.2]) {
      let truePositive = 0;
      let falsePositive = 0;
      let falseNegative = 0;
      for (const answer of answers) {
        const predicted = answer.score <= probableZ && answer.centeredLogRelative <= Math.log(1 - minDrop);
        if (predicted && answer.wasPromotion) truePositive += 1;
        else if (predicted) falsePositive += 1;
        else if (answer.wasPromotion) falseNegative += 1;
      }
      const f1 = truePositive === 0 ? 0 : (2 * truePositive) / (2 * truePositive + falsePositive + falseNegative);
      const closer = distance(probableZ, minDrop) < distance(best.thresholds.probableZ, best.thresholds.minDrop);
      if (f1 > best.f1 || (f1 === best.f1 && closer)) best = { thresholds: { probableZ, minDrop }, f1 };
    }
  }
  return best.thresholds;
}
