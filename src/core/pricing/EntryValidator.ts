import { MoneyInMinorUnits } from '../money/Money';
import { PRICING_CONFIG } from './pricingConfig';

export type EntryWarning = 'misplaced_comma' | 'wrong_unit' | 'unusual_price';

export interface EntryCheck {
  readonly normalizedPriceInMinorUnits: MoneyInMinorUnits;
  /** Model prediction (fitted without this entry) or the last regular price. */
  readonly referenceInMinorUnits: MoneyInMinorUnits | null;
  readonly markedAsPromotion: boolean;
}

const inBand = (ratio: number, [low, high]: readonly [number, number]) =>
  (ratio >= low && ratio <= high) || (ratio > 0 && 1 / ratio >= low && 1 / ratio <= high);

/**
 * Deterministic checks while typing a price. Nothing is discarded: the user is
 * only asked to confirm. A fixed ratio cut-off (≥2.5× or ≤0.4× the reference)
 * is the outlier rule used by official price index tooling; the comma and
 * unit bands catch the most common typing mistakes first.
 */
export function checkPriceEntry(check: EntryCheck): EntryWarning | null {
  const config = PRICING_CONFIG.entry;
  const { normalizedPriceInMinorUnits: price, referenceInMinorUnits: reference } = check;
  if (!reference || reference <= 0 || price <= 0) return null;
  const ratio = price / reference;
  if (inBand(ratio, config.commaBand)) return 'misplaced_comma';
  if (inBand(ratio, config.unitBand)) return 'wrong_unit';
  if (ratio >= config.highRatio) return 'unusual_price';
  if (ratio <= config.lowRatio && !check.markedAsPromotion) return 'unusual_price';
  return null;
}
