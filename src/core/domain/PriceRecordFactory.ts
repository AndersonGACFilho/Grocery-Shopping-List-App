import { DEFAULT_CURRENCY } from '../money/Money';
import { PriceCondition, PriceRecord, Product, Purchase, PurchaseItem } from './entities';
import { normalizeUnitPrice, unitPriceInputFor } from './UnitPrice';

export interface PurchasePriceDetails {
  readonly promotionFlag?: boolean | null;
  readonly priceCondition?: PriceCondition | null;
}

/**
 * The price record of a purchase item. It reuses the item's id so that
 * re-deriving it (migration backfill, legacy backup import) is idempotent.
 */
export function priceRecordFromPurchaseItem(
  purchase: Pick<Purchase, 'purchaseDate' | 'marketId' | 'currencyCode' | 'originalCurrency' | 'createdAt'>,
  item: PurchaseItem,
  product: Pick<Product, 'measureUnit' | 'packageSize' | 'packageUnit'> | null,
  details: PurchasePriceDetails = {},
): PriceRecord {
  const input = unitPriceInputFor(product ?? {}, item.unitPriceInCents);
  return {
    id: item.id,
    productId: item.productId,
    marketId: purchase.marketId ?? null,
    purchaseId: item.purchaseId,
    source: 'purchase',
    unitPriceInMinorUnits: item.unitPriceInCents,
    currencyCode: purchase.originalCurrency ?? purchase.currencyCode ?? DEFAULT_CURRENCY,
    quantity: item.quantity,
    measureUnit: input.measureUnit,
    packageSize: input.packageSize,
    packageUnit: input.packageUnit,
    ...normalizeUnitPrice(input),
    promotionFlag: details.promotionFlag ?? null,
    priceCondition: details.priceCondition ?? null,
    recordedOn: purchase.purchaseDate,
    createdAt: purchase.createdAt,
  };
}
