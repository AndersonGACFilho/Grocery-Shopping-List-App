import { MoneyInMinorUnits, addMoney, multiplyMoney } from '../money/Money';
import { CpdFit } from './CpdModel';
import { PRICING_CONFIG } from './pricingConfig';
import { normalCdf, seededRandom } from './RobustStats';

export type ComparisonVerdict = 'cheaper' | 'more_expensive' | 'equivalent' | 'inconclusive' | 'not_comparable';

export interface DifferenceAssessment {
  /** Log difference A − B: negative means A is cheaper. */
  readonly deltaLog: number;
  readonly standardError: number;
  readonly low: number;
  readonly high: number;
  /** Verdict from A's point of view. */
  readonly verdict: ComparisonVerdict;
  readonly probabilityACheaper: number;
}

export interface MarketComparison extends DifferenceAssessment {
  readonly marketA: string;
  readonly marketB: string;
}

/** Variance of the deflator error between the two markets' mean visit months. */
export type DeflatorErrorVariance = (monthA: number, monthB: number) => number;

/**
 * 90% interval rules: "cheaper" when it excludes 0 and the difference is at
 * least 1%; "equivalent" when it lies within ±2%; otherwise "inconclusive".
 */
export function assessDifference(deltaLog: number, standardError: number): DifferenceAssessment {
  const config = PRICING_CONFIG.comparison;
  const se = Number.isFinite(standardError) ? Math.max(0, standardError) : Number.POSITIVE_INFINITY;
  const low = deltaLog - config.z * se;
  const high = deltaLog + config.z * se;
  let verdict: ComparisonVerdict = 'inconclusive';
  if (high < 0 && Math.abs(deltaLog) >= config.minMeaningfulLog) verdict = 'cheaper';
  else if (low > 0 && Math.abs(deltaLog) >= config.minMeaningfulLog) verdict = 'more_expensive';
  else if (low >= -config.equivalenceLog && high <= config.equivalenceLog) verdict = 'equivalent';
  const probabilityACheaper = se === 0 ? (deltaLog < 0 ? 1 : 0) : Number.isFinite(se) ? normalCdf(-deltaLog / se) : 0.5;
  return { deltaLog, standardError: se, low, high, verdict, probabilityACheaper };
}

const NOT_COMPARABLE: DifferenceAssessment = {
  deltaLog: 0, standardError: Number.POSITIVE_INFINITY, low: Number.NEGATIVE_INFINITY, high: Number.POSITIVE_INFINITY,
  verdict: 'not_comparable', probabilityACheaper: 0.5,
};

const notComparable = (marketA: string, marketB: string): MarketComparison => ({ marketA, marketB, ...NOT_COMPARABLE });

function deflatorVariance(fit: CpdFit, a: string, b: string, deflatorError: DeflatorErrorVariance): number {
  const monthA = fit.marketMeanMonth(a);
  const monthB = fit.marketMeanMonth(b);
  return monthA === null || monthB === null ? 0 : deflatorError(monthA, monthB);
}

/** Market price level comparison: π_A − π_B with model and deflator error. */
export function compareMarkets(fit: CpdFit, a: string, b: string, deflatorError: DeflatorErrorVariance): MarketComparison {
  if (!fit.areComparable(a, b)) return notComparable(a, b);
  const deltaLog = (fit.marketLevels.get(a) ?? 0) - (fit.marketLevels.get(b) ?? 0);
  const variance = fit.differenceVariance(a, b) + deflatorVariance(fit, a, b, deflatorError);
  return { marketA: a, marketB: b, ...assessDifference(deltaLog, Math.sqrt(Math.max(0, variance))) };
}

/**
 * One product at two markets: predicted log prices with the market level,
 * deflator and item × market (BLUP posterior σ²/(n+k)) uncertainty.
 */
export function compareProductAcrossMarkets(
  fit: CpdFit,
  itemKey: string,
  a: string,
  b: string,
  deflatorError: DeflatorErrorVariance,
): MarketComparison {
  const predictionA = fit.predict(itemKey, a);
  const predictionB = fit.predict(itemKey, b);
  if (!predictionA || !predictionB || !fit.areComparable(a, b)) return notComparable(a, b);
  const cellVariance = (marketId: string) => {
    const cell = fit.cell(itemKey, marketId);
    const sigma = fit.sigma[cell?.varianceClass ?? 'packaged'];
    return sigma ** 2 / ((cell?.nEff ?? 0) + fit.k);
  };
  const variance = fit.differenceVariance(a, b) + deflatorVariance(fit, a, b, deflatorError) + cellVariance(a) + cellVariance(b);
  return { marketA: a, marketB: b, ...assessDifference(predictionA.logPrice - predictionB.logPrice, Math.sqrt(Math.max(0, variance))) };
}

export interface ListLine {
  readonly itemKey: string;
  readonly quantity: number;
  /** Package content in kg/L when prices are per kg/L; 1 otherwise. */
  readonly contentFactor: number;
}

export interface MarketListTotal {
  readonly marketId: string;
  readonly totalInMinorUnits: MoneyInMinorUnits;
  readonly observedCount: number;
  readonly estimatedCount: number;
  readonly missingCount: number;
  /** Share of the total coming from estimated prices. */
  readonly estimatedShare: number;
  readonly mostlyEstimated: boolean;
  /** Comparison with the cheapest market of the list (null for the cheapest). */
  readonly versusCheapest: DifferenceAssessment | null;
}

interface PricedLine {
  readonly cost: MoneyInMinorUnits;
  readonly estimated: boolean;
}

function priceLines(fit: CpdFit, lines: ReadonlyArray<ListLine>, marketId: string): Array<PricedLine | null> {
  return lines.map((line) => {
    const prediction = fit.predict(line.itemKey, marketId);
    if (!prediction) return null;
    const unitPrice = Math.round(Math.exp(prediction.logPrice) * line.contentFactor);
    return { cost: multiplyMoney(unitPrice, line.quantity), estimated: prediction.estimated };
  });
}

/** Laspeyres-style cost of the user's list at each market, with honest uncertainty. */
export function estimateListTotals(
  fit: CpdFit,
  lines: ReadonlyArray<ListLine>,
  marketIds: ReadonlyArray<string>,
  deflatorError: DeflatorErrorVariance,
): MarketListTotal[] {
  const config = PRICING_CONFIG.comparison;
  const priced = new Map(marketIds.map((marketId) => [marketId, priceLines(fit, lines, marketId)]));
  const base = marketIds.map((marketId) => {
    const values = priced.get(marketId) ?? [];
    const present = values.filter((value): value is PricedLine => value !== null);
    const total = addMoney(...present.map((value) => value.cost));
    const estimatedTotal = addMoney(...present.filter((value) => value.estimated).map((value) => value.cost));
    const estimatedShare = total > 0 ? estimatedTotal / total : 0;
    return {
      marketId,
      totalInMinorUnits: total,
      observedCount: present.filter((value) => !value.estimated).length,
      estimatedCount: present.filter((value) => value.estimated).length,
      missingCount: values.length - present.length,
      estimatedShare,
      mostlyEstimated: estimatedShare > config.maxEstimatedShare,
    };
  }).filter((total) => total.observedCount + total.estimatedCount > 0);

  // The cheapest market among those that priced the most lines.
  const maxPriced = Math.max(0, ...base.map((total) => total.observedCount + total.estimatedCount));
  const complete = base.filter((total) => total.observedCount + total.estimatedCount === maxPriced);
  const cheapest = [...complete].sort((a, b) => a.totalInMinorUnits - b.totalInMinorUnits)[0];

  return base
    .map((total) => ({
      ...total,
      versusCheapest: !cheapest || total.marketId === cheapest.marketId
        ? null
        : compareBaskets(fit, priced.get(total.marketId) ?? [], priced.get(cheapest.marketId) ?? [], total.marketId, cheapest.marketId, deflatorError),
    }))
    .sort((a, b) => b.observedCount + b.estimatedCount - (a.observedCount + a.estimatedCount) || a.totalInMinorUnits - b.totalInMinorUnits);
}

function compareBaskets(
  fit: CpdFit,
  linesA: ReadonlyArray<PricedLine | null>,
  linesB: ReadonlyArray<PricedLine | null>,
  marketA: string,
  marketB: string,
  deflatorError: DeflatorErrorVariance,
): DifferenceAssessment {
  if (!fit.areComparable(marketA, marketB)) return NOT_COMPARABLE;
  const pairs = linesA
    .map((line, index) => [line, linesB[index] ?? null] as const)
    .filter((pair): pair is readonly [PricedLine, PricedLine] => pair[0] !== null && pair[1] !== null && pair[1].cost > 0);
  const totalA = pairs.reduce((sum, [line]) => sum + line.cost, 0);
  const totalB = pairs.reduce((sum, [, line]) => sum + line.cost, 0);
  if (pairs.length === 0 || totalA <= 0 || totalB <= 0) return NOT_COMPARABLE;
  const deltaLog = Math.log(totalA / totalB);

  const config = PRICING_CONFIG.comparison;
  const random = seededRandom(config.bootstrapSeed);
  const samples: number[] = [];
  for (let sample = 0; sample < config.bootstrapSamples; sample += 1) {
    let sumA = 0;
    let sumB = 0;
    for (let draw = 0; draw < pairs.length; draw += 1) {
      const pair = pairs[Math.floor(random() * pairs.length)] as readonly [PricedLine, PricedLine];
      sumA += pair[0].cost;
      sumB += pair[1].cost;
    }
    if (sumA > 0 && sumB > 0) samples.push(Math.log(sumA / sumB));
  }
  const mean = samples.reduce((sum, value) => sum + value, 0) / (samples.length || 1);
  const bootstrapVariance = samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, samples.length - 1);
  const modelVariance = fit.differenceVariance(marketA, marketB);
  const monthA = fit.marketMeanMonth(marketA);
  const monthB = fit.marketMeanMonth(marketB);
  const deflator = monthA === null || monthB === null ? 0 : deflatorError(monthA, monthB);
  return assessDifference(deltaLog, Math.sqrt(Math.max(0, bootstrapVariance + modelVariance + deflator)));
}
