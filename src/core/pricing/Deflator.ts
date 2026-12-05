import { PriceVarianceClass } from '../domain/UnitPrice';
import { IpcaNode, IpcaTree } from './IpcaTree';
import { PRICING_CONFIG } from './pricingConfig';
import { monthIndex } from '../date/LocalDate';

/** One monthly IPCA (7060) or IPCA-15 (7062) variation for a classification node. */
export interface MonthlyRate {
  readonly tableId: '7060' | '7062';
  /** 'BR' for the national index or an IBGE metropolitan area id. */
  readonly region: string;
  readonly categoryId: string;
  readonly month: string; // YYYY-MM
  readonly ratePercent: number;
}

export type DeflatorSource = 'subitem' | 'item' | 'aggregate' | 'ipca15' | 'projected' | 'default';

/** How a product is deflated: its own node, then its category's node, then the aggregate. */
export interface DeflatorKey {
  readonly productNodeId: string | null;
  readonly categoryNodeId: string | null;
  readonly varianceClass: PriceVarianceClass;
}

export interface DeflatorStep {
  /** ln(1 + rate) of the month. */
  readonly logChange: number;
  /** Uncertainty of that month's change, in log units. */
  readonly omega: number;
  readonly source: DeflatorSource;
}

export const NATIONAL_REGION = 'BR';

/**
 * Hierarchical deflator. For every month it uses the most specific official
 * series available for a product: product node → category node → food at
 * home, with the chosen region falling back to the national series. A month
 * not yet published uses IPCA-15 for the same chain; then a short projection
 * of the aggregate (never of a seasonal subitem); then a default rate.
 */
export class Deflator {
  private readonly rates = new Map<string, number>();
  private readonly aggregate: IpcaNode | null;
  private readonly aggregateMonths: number[];
  private readonly stepCache = new Map<string, DeflatorStep>();
  private readonly config = PRICING_CONFIG.deflator;

  constructor(private readonly tree: IpcaTree, rates: ReadonlyArray<MonthlyRate>, private readonly region: string = NATIONAL_REGION) {
    for (const rate of rates) {
      if (Number.isFinite(rate.ratePercent)) this.rates.set(this.rateKey(rate.tableId, rate.region, rate.categoryId, monthIndex(rate.month)), rate.ratePercent);
    }
    this.aggregate = tree.aggregate();
    const aggregateId = this.aggregate?.id;
    this.aggregateMonths = aggregateId
      ? rates.filter((rate) => rate.tableId === '7060' && rate.categoryId === aggregateId && (rate.region === region || rate.region === NATIONAL_REGION))
        .map((rate) => monthIndex(rate.month))
        .filter((month, index, all) => all.indexOf(month) === index)
        .sort((a, b) => a - b)
      : [];
  }

  /** True when at least one official aggregate month is cached. */
  hasOfficialData(): boolean {
    return this.aggregateMonths.length > 0;
  }

  latestOfficialMonth(): number | null {
    return this.aggregateMonths[this.aggregateMonths.length - 1] ?? null;
  }

  /** Price level change from month `from` to month `to`, in log units. */
  logLevel(key: DeflatorKey, from: number, to: number): number {
    if (to === from) return 0;
    const [start, end, sign] = to > from ? [from, to, 1] : [to, from, -1];
    let total = 0;
    for (let month = start + 1; month <= end; month += 1) total += this.step(key, month).logChange;
    return sign * total;
  }

  /** Variance of the deflator error accumulated between two months. */
  errorVariance(key: DeflatorKey, from: number, to: number): number {
    const [start, end] = to >= from ? [from, to] : [to, from];
    let total = 0;
    for (let month = start + 1; month <= end; month += 1) total += this.step(key, month).omega ** 2;
    return total;
  }

  /** Source used for the given month (for coverage and status displays). */
  sourceFor(key: DeflatorKey, month: number): DeflatorSource {
    return this.step(key, month).source;
  }

  step(key: DeflatorKey, month: number): DeflatorStep {
    const cacheKey = `${key.productNodeId ?? '-'}|${key.categoryNodeId ?? '-'}|${key.varianceClass}|${month}`;
    const cached = this.stepCache.get(cacheKey);
    if (cached) return cached;
    const computed = this.computeStep(key, month);
    this.stepCache.set(cacheKey, computed);
    return computed;
  }

  private computeStep(key: DeflatorKey, month: number): DeflatorStep {
    const omega = this.config.omegaPercent;
    const chain = this.chain(key);
    for (const node of chain) {
      const rate = this.lookup('7060', node.id, month);
      if (rate !== null) return this.official(rate, node, key.varianceClass, 0);
    }
    for (const node of chain) {
      const rate = this.lookup('7062', node.id, month);
      if (rate !== null) return { ...this.official(rate, node, key.varianceClass, omega.ipca15Extra), source: 'ipca15' };
    }
    const projected = this.projectAggregate(month);
    if (projected !== null) {
      const sd = key.varianceClass === 'variable' ? omega.projectedVariable : omega.projected;
      return { logChange: Math.log1p(projected / 100), omega: sd / 100, source: 'projected' };
    }
    const sd = key.varianceClass === 'variable' ? omega.projectedVariable : omega.offline;
    return { logChange: Math.log1p(this.config.defaultMonthlyRatePercent / 100), omega: sd / 100, source: 'default' };
  }

  private official(ratePercent: number, node: IpcaNode, varianceClass: PriceVarianceClass, extraOmega: number): DeflatorStep {
    const omega = this.config.omegaPercent;
    const isAggregate = node.id === this.aggregate?.id || node.level === 'general';
    let sd: number;
    let source: DeflatorSource;
    if (isAggregate) {
      sd = varianceClass === 'variable' ? omega.aggregateVariable : omega.aggregatePackaged;
      source = 'aggregate';
    } else if (node.level === 'subitem') {
      sd = omega.subitem;
      source = 'subitem';
    } else {
      sd = omega.item;
      source = 'item';
    }
    return { logChange: Math.log1p(ratePercent / 100), omega: Math.hypot(sd, extraOmega) / 100, source };
  }

  private chain(key: DeflatorKey): IpcaNode[] {
    const ordered: IpcaNode[] = [];
    const push = (node: IpcaNode | null) => {
      if (node && !ordered.some((existing) => existing.id === node.id)) ordered.push(node);
    };
    push(this.tree.get(key.productNodeId));
    push(this.tree.get(key.categoryNodeId));
    push(this.aggregate);
    return ordered;
  }

  private lookup(tableId: '7060' | '7062', categoryId: string, month: number): number | null {
    return this.rates.get(this.rateKey(tableId, this.region, categoryId, month))
      ?? this.rates.get(this.rateKey(tableId, NATIONAL_REGION, categoryId, month))
      ?? null;
  }

  /** Mean of the aggregate months closest to `month` (normally the latest ones). */
  private projectAggregate(month: number): number | null {
    const aggregateId = this.aggregate?.id;
    if (!aggregateId || this.aggregateMonths.length === 0) return null;
    const closest = [...this.aggregateMonths]
      .sort((a, b) => Math.abs(month - a) - Math.abs(month - b) || b - a)
      .slice(0, this.config.projectionMonths);
    const values = closest.map((candidate) => this.lookup('7060', aggregateId, candidate)).filter((value): value is number => value !== null);
    return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private rateKey(tableId: string, region: string, categoryId: string, month: number): string {
    return `${tableId}|${region}|${categoryId}|${month}`;
  }
}
