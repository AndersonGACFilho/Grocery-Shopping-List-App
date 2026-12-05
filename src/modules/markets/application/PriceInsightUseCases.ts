import { AppClock } from '../../../core/date/AppClock';
import { monthIndex } from '../../../core/date/LocalDate';
import { NormalizedUnit, PriceRecord, Product } from '../../../core/domain/entities';
import {
  PriceRecordRepository,
  ProductRepository,
  PurchaseRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import {
  contentFactorOf,
  isPossibleShrinkflation,
  normalizeUnitPrice,
  normalizedUnitOf,
  packageContent,
  priceVarianceClass,
  unitPriceInputFor,
} from '../../../core/domain/UnitPrice';
import { CurrencyCode, MoneyInMinorUnits } from '../../../core/money/Money';
import { anchorItems } from '../../../core/pricing/AnchorItems';
import { EntryWarning, checkPriceEntry } from '../../../core/pricing/EntryValidator';
import { PriceModel, PricePrediction } from '../../../core/pricing/PriceModel';
import { itemKeyOf } from '../../../core/pricing/PriceSeries';
import { PriceSignal, TripItem, classifyTrip } from '../../../core/pricing/PromotionDetector';
import { PRICING_CONFIG } from '../../../core/pricing/pricingConfig';
import { MarketComparison, compareMarkets, compareProductAcrossMarkets } from '../../../core/pricing/StoreComparison';
import { PriceModelSource } from './PriceModelService';
import { PromotionAnswerStore } from './PromotionStores';

const newestFirst = (a: PriceRecord, b: PriceRecord) => b.recordedOn.localeCompare(a.recordedOn) || b.createdAt.localeCompare(a.createdAt);

/** Price per shelf unit (package or kg/L sold by weight) from a normalized prediction. */
export function shelfPrice(prediction: PricePrediction, product: Product): MoneyInMinorUnits {
  return Math.round(prediction.priceInMinorUnits * contentFactorOf(product));
}

export interface BestMarketPrice {
  readonly marketId: string;
  readonly prediction: PricePrediction;
  /** The prediction per package (or per kg/L for products sold by weight). */
  readonly shelfPriceInMinorUnits: MoneyInMinorUnits;
  /** Best market (A) versus the current market (B); null when already at the best. */
  readonly versusCurrent: MarketComparison | null;
}

export interface ProductPriceInsight {
  readonly productId: string;
  readonly unit: NormalizedUnit;
  readonly lastHere: PriceRecord | null;
  readonly lastAnywhere: PriceRecord | null;
  /** Expected regular price today, at the current market when it is known. */
  readonly reference: PricePrediction | null;
  /** The reference per package (or per kg/L for products sold by weight). */
  readonly referenceShelfPriceInMinorUnits: MoneyInMinorUnits | null;
  readonly best: BestMarketPrice | null;
  /** Other markets with a price for this product. */
  readonly otherMarketsCount: number;
  /** "Seen for R$ X on sale at market B on 03/12". */
  readonly lastPromotion: PriceRecord | null;
  readonly possibleShrinkflation: boolean;
}

function bestMarket(model: PriceModel, product: Product, unit: NormalizedUnit, currentMarketId: string | null): BestMarketPrice | null {
  const priced = model.marketsPricing(product.id, unit)
    .map((marketId) => ({ marketId, prediction: model.predict(product.id, unit, marketId) }))
    .filter((entry): entry is { marketId: string; prediction: PricePrediction } => entry.prediction !== null)
    .sort((a, b) => a.prediction.logPrice - b.prediction.logPrice);
  const best = priced[0];
  if (!best || priced.length < 2) return null;
  const versusCurrent = currentMarketId && currentMarketId !== best.marketId
    ? compareProductAcrossMarkets(model.fit, itemKeyOf({ productId: product.id, normalizedUnit: unit }), best.marketId, currentMarketId, model.deflatorErrorVariance)
    : null;
  return { marketId: best.marketId, prediction: best.prediction, shelfPriceInMinorUnits: shelfPrice(best.prediction, product), versusCurrent };
}

function possibleShrinkflation(records: ReadonlyArray<PriceRecord>): boolean {
  const [latest, ...older] = records;
  if (!latest) return false;
  const previous = older.find((record) => record.packageSize !== latest.packageSize || record.packageUnit !== latest.packageUnit);
  if (!previous) return false;
  return isPossibleShrinkflation(
    { content: packageContent(previous.packageSize, previous.packageUnit), unitPriceInMinorUnits: previous.unitPriceInMinorUnits },
    { content: packageContent(latest.packageSize, latest.packageUnit), unitPriceInMinorUnits: latest.unitPriceInMinorUnits },
  );
}

/** Line hints for the purchase and list screens. */
export class GetProductPriceInsightsUseCase {
  constructor(
    private readonly models: PriceModelSource,
    private readonly priceRepo: PriceRecordRepository,
    private readonly productRepo: ProductRepository,
  ) {}

  async execute(input: { readonly productIds: ReadonlyArray<string>; readonly marketId: string | null; readonly currency: CurrencyCode }): Promise<Map<string, ProductPriceInsight>> {
    const [model, records, products] = await Promise.all([
      this.models.get(input.currency),
      this.priceRepo.getAll(),
      this.productRepo.getAllProducts(),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const recordsByProduct = new Map<string, PriceRecord[]>();
    for (const record of records) {
      if (record.currencyCode !== input.currency) continue;
      const list = recordsByProduct.get(record.productId) ?? [];
      list.push(record);
      recordsByProduct.set(record.productId, list);
    }
    const insights = new Map<string, ProductPriceInsight>();
    for (const productId of input.productIds) {
      const product = productsById.get(productId);
      if (!product) continue;
      const unit = normalizedUnitOf(product);
      const history = (recordsByProduct.get(productId) ?? []).sort(newestFirst);
      const reference = (input.marketId ? model.predict(productId, unit, input.marketId) : null) ?? model.typicalPrice(productId, unit);
      const markets = new Set(history.map((record) => record.marketId).filter((marketId): marketId is string => marketId !== null));
      insights.set(productId, {
        productId,
        unit,
        lastHere: input.marketId ? history.find((record) => record.marketId === input.marketId) ?? null : null,
        lastAnywhere: history[0] ?? null,
        reference,
        referenceShelfPriceInMinorUnits: reference ? shelfPrice(reference, product) : null,
        best: bestMarket(model, product, unit, input.marketId),
        otherMarketsCount: [...markets].filter((marketId) => marketId !== input.marketId).length,
        lastPromotion: history.find((record) => record.promotionFlag === true) ?? null,
        possibleShrinkflation: possibleShrinkflation(history),
      });
    }
    return insights;
  }
}

export interface MarketLevel {
  readonly marketId: string;
  readonly linkingProducts: number;
  /** Enough products shared with other markets to compare its level. */
  readonly comparable: boolean;
  readonly isCheapest: boolean;
  /** This market (A) against the cheapest comparable market (B). */
  readonly versusCheapest: MarketComparison | null;
}

/** "Market A is ~4% more expensive than B ±3%", or "not comparable yet". */
export class GetMarketLevelsUseCase {
  constructor(private readonly models: PriceModelSource) {}

  async execute(currency: CurrencyCode): Promise<MarketLevel[]> {
    const model = await this.models.get(currency);
    const { fit } = model;
    const minimum = PRICING_CONFIG.cpd.minLinkingProducts;
    const markets = fit.markets();
    const cheapestIn = new Map<string, string>();
    for (const marketId of markets) {
      if (fit.linkingProducts(marketId) < minimum) continue;
      const component = fit.componentOf({ marketId }) ?? marketId;
      const current = cheapestIn.get(component);
      if (current === undefined || (fit.marketLevels.get(marketId) ?? 0) < (fit.marketLevels.get(current) ?? 0)) cheapestIn.set(component, marketId);
    }
    return markets.map((marketId) => {
      const comparable = fit.linkingProducts(marketId) >= minimum;
      const cheapest = cheapestIn.get(fit.componentOf({ marketId }) ?? marketId) ?? null;
      const isCheapest = comparable && cheapest === marketId;
      return {
        marketId,
        linkingProducts: fit.linkingProducts(marketId),
        comparable,
        isCheapest,
        versusCheapest: comparable && cheapest && !isCheapest ? compareMarkets(fit, marketId, cheapest, model.deflatorErrorVariance) : null,
      };
    });
  }
}

export interface MarketProductPrice {
  readonly productId: string;
  readonly unit: NormalizedUnit;
  readonly lastHere: PriceRecord | null;
  readonly prediction: PricePrediction | null;
  /** The prediction per package (or per kg/L for products sold by weight). */
  readonly shelfPriceInMinorUnits: MoneyInMinorUnits | null;
  /** Cheapest expected price among at least two markets. */
  readonly isBestPrice: boolean;
}

/** Every product with a price at a market, for the market detail screen. */
export class GetMarketPricesUseCase {
  constructor(
    private readonly models: PriceModelSource,
    private readonly priceRepo: PriceRecordRepository,
    private readonly productRepo: ProductRepository,
  ) {}

  async execute(marketId: string, currency: CurrencyCode): Promise<MarketProductPrice[]> {
    const [model, records, products] = await Promise.all([
      this.models.get(currency),
      this.priceRepo.getByMarketId(marketId),
      this.productRepo.getAllProducts(),
    ]);
    const here = records.filter((record) => record.currencyCode === currency).sort(newestFirst);
    const productIds = new Set(here.map((record) => record.productId));
    return products
      .filter((product) => productIds.has(product.id) || model.predict(product.id, normalizedUnitOf(product), marketId) !== null)
      .map((product) => {
        const unit = normalizedUnitOf(product);
        const prediction = model.predict(product.id, unit, marketId);
        const best = bestMarket(model, product, unit, null);
        return {
          productId: product.id,
          unit,
          lastHere: here.find((record) => record.productId === product.id) ?? null,
          prediction,
          shelfPriceInMinorUnits: prediction ? shelfPrice(prediction, product) : null,
          isBestPrice: best?.marketId === marketId,
        };
      });
  }
}

export interface MarketPriceHistory {
  readonly marketId: string | null;
  readonly records: ReadonlyArray<PriceRecord>;
}

/** A product's prices grouped by market, newest first. */
export class GetProductMarketPriceHistoryUseCase {
  constructor(private readonly priceRepo: PriceRecordRepository) {}

  async execute(productId: string): Promise<MarketPriceHistory[]> {
    const records = (await this.priceRepo.getByProductId(productId)).sort(newestFirst);
    const groups = new Map<string | null, PriceRecord[]>();
    for (const record of records) {
      const list = groups.get(record.marketId) ?? [];
      list.push(record);
      groups.set(record.marketId, list);
    }
    return [...groups.entries()].map(([marketId, list]) => ({ marketId, records: list }));
  }
}

export interface TripPriceInput {
  readonly productId: string;
  readonly unitPriceInMinorUnits: MoneyInMinorUnits;
  readonly promotionFlag: boolean | null;
}

export interface TripPriceCheck {
  readonly productId: string;
  readonly signal: PriceSignal | null;
  readonly score: number | null;
  readonly centeredLogRelative: number | null;
  readonly entryWarning: EntryWarning | null;
  /** Expected regular shelf price today (per package, or per kg/L by weight). */
  readonly referenceInMinorUnits: MoneyInMinorUnits | null;
  /** Log of the expected normalized price (kept for the V filter after finalizing). */
  readonly referenceLogPrice: number | null;
  /** Ask "Was it on sale?" once. */
  readonly askPromotion: boolean;
}

/**
 * Checks the prices typed in the cart against references fitted on past
 * prices only (the cart is not recorded yet): typing mistakes, and
 * promotions with the trip-centered one-sided rule.
 */
export class CheckTripPricesUseCase {
  constructor(
    private readonly models: PriceModelSource,
    private readonly productRepo: ProductRepository,
    private readonly answers: PromotionAnswerStore,
  ) {}

  async execute(input: { readonly marketId: string | null; readonly currency: CurrencyCode; readonly items: ReadonlyArray<TripPriceInput> }): Promise<Map<string, TripPriceCheck>> {
    const [model, products, thresholds] = await Promise.all([
      this.models.get(input.currency),
      this.productRepo.getAllProducts(),
      this.answers.thresholds(),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const lastRegular = new Map<string, PriceRecord>();
    for (const record of [...model.referenceRecords].sort(newestFirst)) {
      const key = itemKeyOf(record);
      if (!lastRegular.has(key)) lastRegular.set(key, record);
    }

    const prepared = input.items.flatMap((item) => {
      const product = productsById.get(item.productId);
      if (!product || item.unitPriceInMinorUnits <= 0) return [];
      const normalized = normalizeUnitPrice(unitPriceInputFor(product, item.unitPriceInMinorUnits));
      const unit = normalized.normalizedUnit;
      const reference = (input.marketId ? model.predict(product.id, unit, input.marketId) : null) ?? model.typicalPrice(product.id, unit);
      const fallback = lastRegular.get(itemKeyOf({ productId: product.id, normalizedUnit: unit }))?.normalizedPriceInMinorUnits ?? null;
      return [{ item, product, normalized, reference, fallback }];
    });

    const tripItems: TripItem[] = prepared
      .filter((entry) => entry.reference !== null)
      .map((entry) => ({
        key: entry.product.id,
        logRelative: Math.log(entry.normalized.normalizedPriceInMinorUnits) - (entry.reference as PricePrediction).logPrice,
        varianceClass: priceVarianceClass(entry.product.measureUnit),
        promotionFlag: entry.item.promotionFlag,
      }));
    const signals = new Map(classifyTrip(tripItems, model.residualHistory(), thresholds).map((signal) => [signal.key, signal]));

    return new Map(prepared.map(({ item, product, normalized, reference, fallback }) => {
      const signal = signals.get(product.id) ?? null;
      const entryWarning = checkPriceEntry({
        normalizedPriceInMinorUnits: normalized.normalizedPriceInMinorUnits,
        referenceInMinorUnits: reference?.priceInMinorUnits ?? fallback,
        markedAsPromotion: item.promotionFlag === true,
      });
      return [product.id, {
        productId: product.id,
        signal: signal?.signal ?? null,
        score: signal?.score ?? null,
        centeredLogRelative: signal?.centeredLogRelative ?? null,
        entryWarning,
        referenceInMinorUnits: reference ? shelfPrice(reference, product) : null,
        referenceLogPrice: reference?.logPrice ?? null,
        askPromotion: signal?.signal === 'probable_promotion' && item.promotionFlag === null,
      }];
    }));
  }
}

/** Frequently bought products still without a price at this market this month. */
export class GetAnchorItemsUseCase {
  constructor(
    private readonly purchaseRepo: PurchaseRepository,
    private readonly priceRepo: PriceRecordRepository,
    private readonly productRepo: ProductRepository,
    private readonly clock: AppClock,
  ) {}

  async execute(marketId: string, excludedProductIds: ReadonlySet<string> = new Set()): Promise<string[]> {
    const [purchases, records, products] = await Promise.all([
      this.purchaseRepo.getAllPurchases(),
      this.priceRepo.getByMarketId(marketId),
      this.productRepo.getAllProducts(),
    ]);
    const month = monthIndex(this.clock.today().toString());
    const pricedHere = new Set([
      ...records.filter((record) => monthIndex(record.recordedOn) === month).map((record) => record.productId),
      ...excludedProductIds,
    ]);
    const measureUnits = new Map(products.map((product) => [product.id, product.measureUnit]));
    return anchorItems(purchases, (productId) => priceVarianceClass(measureUnits.get(productId)), pricedHere)
      .filter((productId) => measureUnits.has(productId));
  }
}
