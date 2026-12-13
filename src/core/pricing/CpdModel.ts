import { PriceVarianceClass } from '../domain/UnitPrice';
import { MonthlyObservation, productIdOfItemKey, recencyWeight } from './PriceSeries';
import { PRICING_CONFIG } from './pricingConfig';
import { huberMean, huberWeight, invertMatrix } from './RobustStats';

/**
 * Country-Product-Dummy (CPD) model adapted to one shopping trip a month:
 *
 *   ỹ(product, market, month) = γ_product + π_market + u_product×market + ε
 *
 * where ỹ is the log price already deflated to the reference month.
 * - Observations are first reduced to cells (product × market) with a Huber
 *   mean; σ (within-cell noise) is pooled per variance class with a prior.
 * - γ and π are fitted by weighted alternating means (the CPD normal
 *   equations) with Huber IRLS on standardized cell residuals, weights =
 *   spending importance × recency / cell variance, and a weak Gaussian prior
 *   on π (sd 8%) that only matters with very little data.
 * - Cov(π) is a sandwich B⁻¹MB⁻¹ around the market Laplacian implied by
 *   shared products (only products seen in more than one market inform π),
 *   valid for the non-inverse-variance weights, times a dispersion φ ≥ 1.
 * - Item × market effects are shrunk: û = n/(n+k)·r (BLUP, k = σ²/τ²).
 */
export interface CpdCell {
  readonly itemKey: string;
  readonly productId: string;
  readonly marketId: string;
  readonly value: number;
  readonly nEff: number;
  readonly count: number;
  readonly lastMonth: number;
  readonly meanMonth: number;
  readonly varianceClass: PriceVarianceClass;
}

export interface CpdFitOptions {
  readonly referenceMonth: number;
  readonly importance: ReadonlyMap<string, number>;
  readonly hasOfficialData: boolean;
}

export interface CpdPrediction {
  readonly logPrice: number;
  /** True when the product was never seen at that market. */
  readonly estimated: boolean;
}

type ClassSigma = Record<PriceVarianceClass, number>;

const cellKey = (itemKey: string, marketId: string) => `${itemKey}#${marketId}`;

class UnionFind {
  private readonly parent = new Map<string, string>();

  find(node: string): string {
    let root = this.parent.get(node) ?? node;
    if (!this.parent.has(node)) this.parent.set(node, node);
    while (root !== (this.parent.get(root) ?? root)) root = this.parent.get(root) ?? root;
    this.parent.set(node, root);
    return root;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.parent.set(rootA, rootB);
  }
}

export class CpdFit {
  constructor(
    readonly cells: ReadonlyMap<string, CpdCell>,
    readonly itemLevels: ReadonlyMap<string, number>,
    readonly marketLevels: ReadonlyMap<string, number>,
    readonly residuals: ReadonlyMap<string, number>,
    readonly sigma: ClassSigma,
    readonly k: number,
    readonly phi: number,
    private readonly components: ReadonlyMap<string, string>,
    private readonly covariance: ReadonlyMap<string, ReadonlyMap<string, number>>,
    private readonly linking: ReadonlyMap<string, number>,
    private readonly meanMonths: ReadonlyMap<string, number>,
  ) {}

  markets(): string[] {
    return [...this.marketLevels.keys()];
  }

  componentOf(id: { readonly marketId?: string; readonly itemKey?: string }): string | null {
    if (id.marketId) return this.components.get(`m:${id.marketId}`) ?? null;
    if (id.itemKey) return this.components.get(`i:${id.itemKey}`) ?? null;
    return null;
  }

  /** Products seen at this market and at another market of the same component. */
  linkingProducts(marketId: string): number {
    return this.linking.get(marketId) ?? 0;
  }

  /** Both markets can be compared: same component and enough shared products. */
  areComparable(a: string, b: string): boolean {
    const componentA = this.componentOf({ marketId: a });
    if (!componentA || componentA !== this.componentOf({ marketId: b })) return false;
    const minimum = PRICING_CONFIG.cpd.minLinkingProducts;
    return this.linkingProducts(a) >= minimum && this.linkingProducts(b) >= minimum;
  }

  /** φ·C_ab: covariance of two market levels. */
  marketCovariance(a: string, b: string): number {
    return this.phi * (this.covariance.get(a)?.get(b) ?? Number.NaN);
  }

  /** Variance of π_a − π_b. */
  differenceVariance(a: string, b: string): number {
    return this.marketCovariance(a, a) + this.marketCovariance(b, b) - 2 * this.marketCovariance(a, b);
  }

  /** Recency-weighted mean month of the market's observations. */
  marketMeanMonth(marketId: string): number | null {
    return this.meanMonths.get(marketId) ?? null;
  }

  cell(itemKey: string, marketId: string): CpdCell | null {
    return this.cells.get(cellKey(itemKey, marketId)) ?? null;
  }

  /** BLUP of the item × market effect: n/(n+k) of the cell residual. */
  itemMarketEffect(itemKey: string, marketId: string): number {
    const key = cellKey(itemKey, marketId);
    const cell = this.cells.get(key);
    const residual = this.residuals.get(key);
    if (!cell || residual === undefined) return 0;
    return (cell.nEff / (cell.nEff + this.k)) * residual;
  }

  predict(itemKey: string, marketId: string): CpdPrediction | null {
    const itemLevel = this.itemLevels.get(itemKey);
    const marketLevel = this.marketLevels.get(marketId);
    if (itemLevel === undefined || marketLevel === undefined) return null;
    if (this.componentOf({ itemKey }) !== this.componentOf({ marketId })) return null;
    const cell = this.cells.get(cellKey(itemKey, marketId));
    return { logPrice: itemLevel + marketLevel + this.itemMarketEffect(itemKey, marketId), estimated: !cell };
  }
}

function buildCells(observations: ReadonlyArray<MonthlyObservation>, referenceMonth: number, sigma: ClassSigma): Map<string, CpdCell> {
  const groups = new Map<string, MonthlyObservation[]>();
  for (const observation of observations) {
    const key = cellKey(observation.itemKey, observation.marketId);
    const list = groups.get(key) ?? [];
    list.push(observation);
    groups.set(key, list);
  }
  const cells = new Map<string, CpdCell>();
  for (const [key, list] of groups) {
    const first = list[0] as MonthlyObservation;
    const weights = list.map((observation) => recencyWeight(observation.month, referenceMonth));
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    const weightSquares = weights.reduce((sum, weight) => sum + weight ** 2, 0);
    cells.set(key, {
      itemKey: first.itemKey,
      productId: first.productId,
      marketId: first.marketId,
      value: huberMean(list.map((observation) => observation.logPrice), weights, sigma[first.varianceClass], PRICING_CONFIG.cpd.huberC),
      nEff: weightSquares > 0 ? weightSum ** 2 / weightSquares : 1,
      count: list.length,
      lastMonth: Math.max(...list.map((observation) => observation.month)),
      meanMonth: list.reduce((sum, observation, index) => sum + observation.month * (weights[index] ?? 0), 0) / (weightSum || 1),
      varianceClass: first.varianceClass,
    });
  }
  return cells;
}

/** Pooled within-cell noise per class, combined with its prior and floored. */
function estimateSigma(observations: ReadonlyArray<MonthlyObservation>, cells: ReadonlyMap<string, CpdCell>): ClassSigma {
  const config = PRICING_CONFIG.cpd;
  const sums: Record<PriceVarianceClass, { squares: number; df: number }> = { packaged: { squares: 0, df: 0 }, variable: { squares: 0, df: 0 } };
  for (const observation of observations) {
    const cell = cells.get(cellKey(observation.itemKey, observation.marketId));
    if (!cell || cell.count < 2) continue;
    sums[cell.varianceClass].squares += (observation.logPrice - cell.value) ** 2;
    sums[cell.varianceClass].df += (cell.count - 1) / cell.count;
  }
  const sigmaFor = (varianceClass: PriceVarianceClass) => {
    const { squares, df } = sums[varianceClass];
    const prior = config.sigmaPrior[varianceClass];
    const pooled = Math.sqrt((squares + config.sigmaPriorDf * prior ** 2) / (df + config.sigmaPriorDf));
    return Math.max(config.sigmaFloor[varianceClass], pooled);
  };
  return { packaged: sigmaFor('packaged'), variable: sigmaFor('variable') };
}

interface SolveResult {
  /** Final fit weights (importance × recency / variance × Huber). */
  readonly fitWeights: Map<string, number>;
  readonly itemLevels: Map<string, number>;
  readonly marketLevels: Map<string, number>;
  readonly residuals: Map<string, number>;
  readonly robust: Map<string, number>;
  readonly variance: Map<string, number>;
}

function solve(cells: ReadonlyMap<string, CpdCell>, sigma: ClassSigma, k: number, options: CpdFitOptions): SolveResult {
  const config = PRICING_CONFIG.cpd;
  const variance = new Map<string, number>();
  const baseWeight = new Map<string, number>();
  for (const [key, cell] of cells) {
    const noise = sigma[cell.varianceClass] ** 2;
    const cellVariance = noise / k + noise / cell.nEff;
    variance.set(key, cellVariance);
    const importance = options.importance.get(cell.productId) ?? 1;
    baseWeight.set(key, (importance * recencyWeight(cell.lastMonth, options.referenceMonth)) / cellVariance);
  }
  const ridge = 1 / config.marketLevelPriorSd ** 2;
  const robust = new Map<string, number>([...cells.keys()].map((key) => [key, 1]));
  const itemLevels = new Map<string, number>();
  const marketLevels = new Map<string, number>();
  const residuals = new Map<string, number>();

  for (let round = 0; round <= config.irlsRounds; round += 1) {
    const weight = (key: string) => (baseWeight.get(key) ?? 0) * (robust.get(key) ?? 1);
    for (const cell of cells.values()) {
      if (!marketLevels.has(cell.marketId)) marketLevels.set(cell.marketId, 0);
    }
    for (let iteration = 0; iteration < config.maxIterations; iteration += 1) {
      const itemSums = new Map<string, { sum: number; weight: number }>();
      for (const [key, cell] of cells) {
        const entry = itemSums.get(cell.itemKey) ?? { sum: 0, weight: 0 };
        entry.sum += weight(key) * (cell.value - (marketLevels.get(cell.marketId) ?? 0));
        entry.weight += weight(key);
        itemSums.set(cell.itemKey, entry);
      }
      for (const [itemKey, entry] of itemSums) itemLevels.set(itemKey, entry.weight > 0 ? entry.sum / entry.weight : 0);

      const marketSums = new Map<string, { sum: number; weight: number }>();
      for (const [key, cell] of cells) {
        const entry = marketSums.get(cell.marketId) ?? { sum: 0, weight: 0 };
        entry.sum += weight(key) * (cell.value - (itemLevels.get(cell.itemKey) ?? 0));
        entry.weight += weight(key);
        marketSums.set(cell.marketId, entry);
      }
      let change = 0;
      for (const [marketId, entry] of marketSums) {
        const next = entry.sum / (entry.weight + ridge);
        change = Math.max(change, Math.abs(next - (marketLevels.get(marketId) ?? 0)));
        marketLevels.set(marketId, next);
      }
      if (change < config.tolerance) break;
    }
    for (const [key, cell] of cells) {
      const residual = cell.value - (itemLevels.get(cell.itemKey) ?? 0) - (marketLevels.get(cell.marketId) ?? 0);
      residuals.set(key, residual);
      if (round < config.irlsRounds) robust.set(key, huberWeight(residual / Math.sqrt(variance.get(key) ?? 1), config.huberC));
    }
  }
  const fitWeights = new Map([...cells.keys()].map((key) => [key, (baseWeight.get(key) ?? 0) * (robust.get(key) ?? 1)]));
  return { fitWeights, itemLevels, marketLevels, residuals, robust, variance };
}

function components(cells: ReadonlyMap<string, CpdCell>): Map<string, string> {
  const unionFind = new UnionFind();
  for (const cell of cells.values()) unionFind.union(`i:${cell.itemKey}`, `m:${cell.marketId}`);
  const result = new Map<string, string>();
  for (const cell of cells.values()) {
    result.set(`i:${cell.itemKey}`, unionFind.find(`i:${cell.itemKey}`));
    result.set(`m:${cell.marketId}`, unionFind.find(`m:${cell.marketId}`));
  }
  return result;
}

function marketsByItem(cells: ReadonlyMap<string, CpdCell>): Map<string, CpdCell[]> {
  const byItem = new Map<string, CpdCell[]>();
  for (const cell of cells.values()) {
    const list = byItem.get(cell.itemKey) ?? [];
    list.push(cell);
    byItem.set(cell.itemKey, list);
  }
  return byItem;
}

function estimateK(cells: ReadonlyMap<string, CpdCell>, result: SolveResult, sigma: ClassSigma, fallback: number): number {
  const config = PRICING_CONFIG.cpd;
  const marketCount = new Set([...cells.values()].map((cell) => cell.marketId)).size;
  const multi = [...marketsByItem(cells).values()].filter((list) => list.length >= 2).flat();
  if (multi.length < config.kMinMultiMarketCells || marketCount < config.kMinMarkets) return fallback;
  // Residuals of a fitted model are smaller than the errors: correct by the
  // average leverage (parameters per cell) before the method of moments.
  const items = new Set([...cells.values()].map((cell) => cell.itemKey)).size;
  const leverage = Math.min(0.9, (items + marketCount - 1) / cells.size);
  let excess = 0;
  let noise = 0;
  for (const cell of multi) {
    const residual = result.residuals.get(cellKey(cell.itemKey, cell.marketId)) ?? 0;
    const sigma2 = sigma[cell.varianceClass] ** 2;
    excess += residual ** 2 / (1 - leverage) - sigma2 / cell.nEff;
    noise += sigma2;
  }
  const tau2 = Math.max(1e-8, excess / multi.length);
  const [low, high] = config.kBounds;
  return Math.min(high, Math.max(low, noise / multi.length / tau2));
}

/**
 * Sandwich covariance of the market levels: the fit uses importance × recency
 * weights, which are not inverse variances, so Cov(π̂) = B⁻¹ M B⁻¹ with
 * B = L_a + λI (the weighted market Laplacian plus the prior precision) and
 * M the variance of the profiled score built from the cell variances.
 */
function marketCovariance(cells: ReadonlyMap<string, CpdCell>, result: SolveResult): Map<string, Map<string, number>> {
  const markets = [...new Set([...cells.values()].map((cell) => cell.marketId))];
  const index = new Map(markets.map((marketId, position) => [marketId, position]));
  const zero = () => markets.map(() => markets.map(() => 0));
  const bread = zero();
  const meat = zero();
  const add = (matrix: number[][], row: number, column: number, value: number) => {
    const line = matrix[row] as number[];
    line[column] = (line[column] as number) + value;
  };
  for (const list of marketsByItem(cells).values()) {
    const keys = list.map((cell) => cellKey(cell.itemKey, cell.marketId));
    const weights = keys.map((key) => result.fitWeights.get(key) ?? 0);
    const variances = keys.map((key) => result.variance.get(key) ?? 0);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (list.length < 2 || total <= 0) continue;
    const positions = list.map((cell) => index.get(cell.marketId) as number);
    // Score contribution of item p: C[s][q] = a_s (δ_sq − a_q / n_p).
    const contribution = (s: number, q: number) => (weights[s] as number) * ((s === q ? 1 : 0) - (weights[q] as number) / total);
    for (let s = 0; s < list.length; s += 1) {
      for (let t = 0; t < list.length; t += 1) {
        add(bread, positions[s] as number, positions[t] as number, contribution(s, t));
        let covariance = 0;
        for (let q = 0; q < list.length; q += 1) covariance += contribution(s, q) * contribution(t, q) * (variances[q] as number);
        add(meat, positions[s] as number, positions[t] as number, covariance);
      }
    }
  }
  const ridge = 1 / PRICING_CONFIG.cpd.marketLevelPriorSd ** 2;
  bread.forEach((row, position) => { row[position] = (row[position] as number) + ridge; });
  // The prior adds its own (known) variance to the score: λ² · sd² = λ.
  meat.forEach((row, position) => { row[position] = (row[position] as number) + ridge; });
  const inverse = invertMatrix(bread);
  const covariance = new Map<string, Map<string, number>>();
  markets.forEach((marketA, a) => {
    const row = new Map<string, number>();
    markets.forEach((marketB, b) => {
      if (!inverse) {
        row.set(marketB, Number.NaN);
        return;
      }
      let value = 0;
      for (let i = 0; i < markets.length; i += 1) {
        for (let j = 0; j < markets.length; j += 1) value += (inverse[a]?.[i] ?? 0) * (meat[i]?.[j] ?? 0) * (inverse[j]?.[b] ?? 0);
      }
      row.set(marketB, value);
    });
    covariance.set(marketA, row);
  });
  return covariance;
}

function linkingProducts(cells: ReadonlyMap<string, CpdCell>): Map<string, number> {
  const linking = new Map<string, Set<string>>();
  for (const list of marketsByItem(cells).values()) {
    if (list.length < 2) continue;
    for (const cell of list) {
      const products = linking.get(cell.marketId) ?? new Set<string>();
      products.add(productIdOfItemKey(cell.itemKey));
      linking.set(cell.marketId, products);
    }
  }
  return new Map([...linking.entries()].map(([marketId, products]) => [marketId, products.size]));
}

function dispersion(cells: ReadonlyMap<string, CpdCell>, result: SolveResult, componentCount: number): number {
  const items = new Set([...cells.values()].map((cell) => cell.itemKey)).size;
  const markets = new Set([...cells.values()].map((cell) => cell.marketId)).size;
  const degreesOfFreedom = cells.size - items - markets + componentCount;
  if (degreesOfFreedom < 3) return 1;
  let sum = 0;
  for (const key of cells.keys()) {
    sum += ((result.robust.get(key) ?? 1) * (result.residuals.get(key) ?? 0) ** 2) / (result.variance.get(key) ?? 1);
  }
  return Math.max(1, sum / degreesOfFreedom);
}

export function fitCpd(observations: ReadonlyArray<MonthlyObservation>, options: CpdFitOptions): CpdFit {
  const config = PRICING_CONFIG.cpd;
  const prior: ClassSigma = { packaged: config.sigmaPrior.packaged, variable: config.sigmaPrior.variable };
  const firstCells = buildCells(observations, options.referenceMonth, prior);
  const sigma = estimateSigma(observations, firstCells);
  const cells = buildCells(observations, options.referenceMonth, sigma);
  const defaultK = options.hasOfficialData ? config.kWithIpca : config.kOffline;

  let result = solve(cells, sigma, defaultK, options);
  const k = estimateK(cells, result, sigma, defaultK);
  if (k !== defaultK) result = solve(cells, sigma, k, options);

  const componentMap = components(cells);
  const componentCount = new Set([...componentMap.entries()].filter(([node]) => node.startsWith('m:')).map(([, root]) => root)).size;
  const meanMonths = new Map<string, number>();
  for (const marketId of result.marketLevels.keys()) {
    const marketCells = [...cells.values()].filter((cell) => cell.marketId === marketId);
    const weights = marketCells.map((cell) => recencyWeight(cell.lastMonth, options.referenceMonth));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    meanMonths.set(marketId, marketCells.reduce((sum, cell, position) => sum + cell.meanMonth * (weights[position] ?? 0), 0) / (total || 1));
  }

  return new CpdFit(
    cells,
    result.itemLevels,
    result.marketLevels,
    result.residuals,
    sigma,
    k,
    dispersion(cells, result, componentCount),
    componentMap,
    marketCovariance(cells, result),
    linkingProducts(cells),
    meanMonths,
  );
}
