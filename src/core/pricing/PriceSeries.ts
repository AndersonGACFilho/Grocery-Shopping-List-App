import { monthIndex } from '../date/LocalDate';
import { PriceRecord, Product } from '../domain/entities';
import { PriceVarianceClass, priceVarianceClass } from '../domain/UnitPrice';
import { CurrencyCode } from '../money/Money';
import { Deflator, DeflatorKey } from './Deflator';
import { PRICING_CONFIG } from './pricingConfig';

/**
 * Turns raw price records into the model's observations: one log price per
 * (month, market, product), deflated to the reference month.
 */
export interface MonthlyObservation {
  /** Product and normalized unit: prices per kg and per unit never mix. */
  readonly itemKey: string;
  readonly productId: string;
  readonly marketId: string;
  readonly month: number;
  /** Mean log of the normalized price (geometric mean of the month). */
  readonly logPrice: number;
  readonly count: number;
  readonly lastDate: string;
  readonly varianceClass: PriceVarianceClass;
}

export interface ProductPricingProfile {
  readonly productId: string;
  readonly varianceClass: PriceVarianceClass;
  readonly deflatorKey: DeflatorKey;
}

export function itemKeyOf(record: Pick<PriceRecord, 'productId' | 'normalizedUnit'>): string {
  return `${record.productId}|${record.normalizedUnit}`;
}

export function productIdOfItemKey(itemKey: string): string {
  return itemKey.split('|')[0] ?? itemKey;
}

export function profileForProduct(
  product: Pick<Product, 'id' | 'measureUnit' | 'ipcaCategoryId'>,
  categoryIpcaNodeId: string | null,
): ProductPricingProfile {
  const varianceClass = priceVarianceClass(product.measureUnit);
  return {
    productId: product.id,
    varianceClass,
    deflatorKey: { productNodeId: product.ipcaCategoryId ?? null, categoryNodeId: categoryIpcaNodeId, varianceClass },
  };
}

/** A regular, unconditional, positive price in the requested currency and window. */
export function isReferencePrice(record: PriceRecord, currency: CurrencyCode, today: string): boolean {
  if (record.currencyCode !== currency || record.normalizedPriceInMinorUnits <= 0) return false;
  if (record.promotionFlag === true || record.priceCondition !== null) return false;
  const age = monthIndex(today) - monthIndex(record.recordedOn);
  return age >= 0 && age < PRICING_CONFIG.window.months;
}

export function aggregateMonthly(
  records: ReadonlyArray<PriceRecord>,
  profiles: ReadonlyMap<string, ProductPricingProfile>,
): MonthlyObservation[] {
  const groups = new Map<string, { record: PriceRecord; logs: number[]; lastDate: string }>();
  for (const record of records) {
    if (!record.marketId) continue;
    const key = `${itemKeyOf(record)}#${record.marketId}#${monthIndex(record.recordedOn)}`;
    const group = groups.get(key) ?? { record, logs: [], lastDate: record.recordedOn };
    group.logs.push(Math.log(record.normalizedPriceInMinorUnits));
    if (record.recordedOn > group.lastDate) group.lastDate = record.recordedOn;
    groups.set(key, group);
  }
  return [...groups.values()].map(({ record, logs, lastDate }) => ({
    itemKey: itemKeyOf(record),
    productId: record.productId,
    marketId: record.marketId as string,
    month: monthIndex(record.recordedOn),
    logPrice: logs.reduce((sum, value) => sum + value, 0) / logs.length,
    count: logs.length,
    lastDate,
    varianceClass: profiles.get(record.productId)?.varianceClass ?? 'packaged',
  }));
}

/** Moves every observation to the reference month's price level. */
export function deflateObservations(
  observations: ReadonlyArray<MonthlyObservation>,
  profiles: ReadonlyMap<string, ProductPricingProfile>,
  deflator: Deflator,
  referenceMonth: number,
  kappa = 0,
): MonthlyObservation[] {
  return observations.map((observation) => {
    const key = profiles.get(observation.productId)?.deflatorKey
      ?? { productNodeId: null, categoryNodeId: null, varianceClass: observation.varianceClass };
    const official = deflator.logLevel(key, observation.month, referenceMonth);
    return { ...observation, logPrice: observation.logPrice + official + kappa * (referenceMonth - observation.month) };
  });
}

export function recencyWeight(month: number, referenceMonth: number): number {
  return 0.5 ** (Math.max(0, referenceMonth - month) / PRICING_CONFIG.window.recencyHalfLifeMonths);
}

/** CPD-W style weights: each product's share of spending, bounded. */
export function productImportance(records: ReadonlyArray<PriceRecord>): Map<string, number> {
  const spend = new Map<string, number>();
  for (const record of records) {
    if (record.source !== 'purchase') continue;
    spend.set(record.productId, (spend.get(record.productId) ?? 0) + record.unitPriceInMinorUnits * record.quantity);
  }
  const values = [...spend.values()];
  const mean = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const [low, high] = PRICING_CONFIG.cpd.importanceBounds;
  const importance = new Map<string, number>();
  for (const [productId, value] of spend) importance.set(productId, mean > 0 ? Math.min(high, Math.max(low, value / mean)) : 1);
  return importance;
}
