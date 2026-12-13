import { monthIndex } from '../date/LocalDate';
import { Category, NormalizedUnit, PriceRecord, Product } from '../domain/entities';
import { CurrencyCode, MoneyInMinorUnits } from '../money/Money';
import { CpdFit, CpdPrediction, fitCpd } from './CpdModel';
import { Deflator, DeflatorKey, MonthlyRate } from './Deflator';
import { IpcaNode, IpcaTree } from './IpcaTree';
import { PersonalInflationEstimate, estimatePersonalInflation } from './PersonalInflation';
import {
  ProductPricingProfile,
  aggregateMonthly,
  deflateObservations,
  isReferencePrice,
  itemKeyOf,
  productImportance,
  profileForProduct,
} from './PriceSeries';
import { HistoricalResidual } from './PromotionDetector';
import { DeflatorErrorVariance } from './StoreComparison';

export interface PriceModelInput {
  readonly records: ReadonlyArray<PriceRecord>;
  readonly products: ReadonlyArray<Product>;
  readonly categories: ReadonlyArray<Category>;
  readonly ipcaNodes: ReadonlyArray<IpcaNode>;
  readonly rates: ReadonlyArray<MonthlyRate>;
  readonly region: string;
  readonly currency: CurrencyCode;
  readonly today: string; // YYYY-MM-DD
}

export interface PricePrediction {
  /** Price per normalized unit (kg, L or unit) at today's price level. */
  readonly priceInMinorUnits: MoneyInMinorUnits;
  readonly logPrice: number;
  /** True when the product was never seen at that market. */
  readonly estimated: boolean;
}

/** Deflator key used for market-level comparisons (a typical packaged basket). */
const BASKET_KEY: DeflatorKey = { productNodeId: null, categoryNodeId: null, varianceClass: 'packaged' };

/**
 * The fitted price model for one currency: the deflator, the user's personal
 * drift and the CPD fit, with helpers that hide log units from callers.
 */
export class PriceModel {
  constructor(
    readonly currency: CurrencyCode,
    readonly referenceMonth: number,
    readonly fit: CpdFit,
    readonly deflator: Deflator,
    readonly personal: PersonalInflationEstimate,
    readonly profiles: ReadonlyMap<string, ProductPricingProfile>,
    /** Regular, unconditional prices in the window that fed the fit. */
    readonly referenceRecords: ReadonlyArray<PriceRecord>,
  ) {}

  /** Deflator plus personal drift error between two markets' mean visit months. */
  readonly deflatorErrorVariance: DeflatorErrorVariance = (monthA, monthB) =>
    this.deflator.errorVariance(BASKET_KEY, Math.round(monthA), Math.round(monthB))
    + this.personal.posteriorVariance * (monthA - monthB) ** 2;

  predict(productId: string, unit: NormalizedUnit, marketId: string): PricePrediction | null {
    return toPrice(this.fit.predict(itemKeyOf({ productId, normalizedUnit: unit }), marketId));
  }

  /** Price of the product at a typical market of its group (mean market level). */
  typicalPrice(productId: string, unit: NormalizedUnit): PricePrediction | null {
    const itemKey = itemKeyOf({ productId, normalizedUnit: unit });
    const itemLevel = this.fit.itemLevels.get(itemKey);
    if (itemLevel === undefined) return null;
    const component = this.fit.componentOf({ itemKey });
    const levels = this.fit.markets()
      .filter((marketId) => this.fit.componentOf({ marketId }) === component)
      .map((marketId) => this.fit.marketLevels.get(marketId) ?? 0);
    const meanLevel = levels.length > 0 ? levels.reduce((sum, level) => sum + level, 0) / levels.length : 0;
    return toPrice({ logPrice: itemLevel + meanLevel, estimated: true });
  }

  /** Markets where the model can price this product. */
  marketsPricing(productId: string, unit: NormalizedUnit): string[] {
    return this.fit.markets().filter((marketId) => this.predict(productId, unit, marketId) !== null);
  }

  /** Cell residuals of the fit, the history used to scale promotion scores. */
  residualHistory(): HistoricalResidual[] {
    return [...this.fit.cells.entries()].map(([key, cell]) => ({
      varianceClass: cell.varianceClass,
      value: this.fit.residuals.get(key) ?? 0,
    }));
  }
}

function toPrice(prediction: CpdPrediction | null): PricePrediction | null {
  if (!prediction || !Number.isFinite(prediction.logPrice)) return null;
  return {
    priceInMinorUnits: Math.max(0, Math.round(Math.exp(prediction.logPrice))),
    logPrice: prediction.logPrice,
    estimated: prediction.estimated,
  };
}

/**
 * The whole pipeline: regular prices → monthly log observations → deflated by
 * the hierarchical IPCA deflator → personal drift κ → deflated again with κ →
 * CPD fit at the current month.
 */
export function buildPriceModel(input: PriceModelInput): PriceModel {
  const referenceMonth = monthIndex(input.today);
  const deflator = new Deflator(new IpcaTree(input.ipcaNodes), input.rates, input.region);
  const categoryNodes = new Map(input.categories.map((category) => [category.id, category.ipcaCategoryId ?? null]));
  const profiles = new Map(input.products.map((product) => [
    product.id,
    profileForProduct(product, categoryNodes.get(product.categoryId) ?? null),
  ]));
  const records = input.records.filter((record) => isReferencePrice(record, input.currency, input.today));
  const monthly = aggregateMonthly(records, profiles);
  const officiallyDeflated = deflateObservations(monthly, profiles, deflator, referenceMonth);
  const personal = estimatePersonalInflation(officiallyDeflated, deflator.hasOfficialData());
  const deflated = deflateObservations(monthly, profiles, deflator, referenceMonth, personal.kappa);
  const fit = fitCpd(deflated, {
    referenceMonth,
    importance: productImportance(records),
    hasOfficialData: deflator.hasOfficialData(),
  });
  return new PriceModel(input.currency, referenceMonth, fit, deflator, personal, profiles, records);
}
