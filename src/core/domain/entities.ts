import { CurrencyCode, MoneyInCents } from '../money/Money';
import { ExchangeConversionStatus, ExchangeRateSnapshot, ExchangeUnavailableReason } from '../exchange/ExchangeRate';

export interface Wallet {
  readonly id: string;
  readonly name: string;
  readonly defaultBudgetInCents: MoneyInCents;
  readonly cycleStartDay: number; // 1 to 31
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly currencyCode?: CurrencyCode;
}

export interface BillingCycle {
  readonly id: string;
  readonly walletId: string;
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string; // YYYY-MM-DD
  readonly budgetInCents: MoneyInCents;
  /** Currency used for the cycle budget and its primary summary. */
  readonly currencyCode?: CurrencyCode;
  readonly createdAt: string;
}

export interface Category {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly categoryId: string;
  readonly lastPriceInCents?: MoneyInCents | null;
  readonly lastPriceCurrencyCode?: CurrencyCode | null;
  readonly lastPurchaseDate?: string | null; // YYYY-MM-DD
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A persisted, explicit shopping intention. It is deliberately separate from
 * Product (catalogue) and PurchaseItem (immutable history).
 */
export interface PlannedPurchaseItem {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents | null;
  readonly currencyCode: CurrencyCode | null;
  readonly quantityWasExplicitlyEdited: boolean;
  readonly priceWasExplicitlyEdited: boolean;
  readonly updatedAt: string;
}

export interface Purchase {
  readonly id: string; // UUID
  readonly cycleId: string;
  readonly purchaseDate: string; // YYYY-MM-DD
  readonly purchaseTime: string; // HH:MM:SS
  readonly sourceInstanceId?: string | null;
  readonly totalInCents: MoneyInCents;
  /** Currency captured at finalization; absent on legacy backups means BRL. */
  readonly currencyCode?: CurrencyCode;
  /** Immutable original purchase currency; `currencyCode` is retained for legacy data. */
  readonly originalCurrency?: CurrencyCode;
  readonly originalTotalInMinorUnits?: MoneyInCents;
  /** Immutable cycle currency captured at finalization. */
  readonly cycleCurrency?: CurrencyCode;
  readonly convertedTotalInMinorUnits?: MoneyInCents | null;
  readonly exchangeConversionStatus?: ExchangeConversionStatus;
  readonly exchangeUnavailableReason?: ExchangeUnavailableReason | null;
  readonly exchangeRateSnapshot?: ExchangeRateSnapshot | null;
  readonly createdAt: string;
}

export interface PurchaseItem {
  readonly id: string;
  readonly purchaseId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly totalInCents: MoneyInCents;
}

export interface PurchaseWithItems extends Purchase {
  readonly items: ReadonlyArray<PurchaseItem>;
}

export interface ProductOccurrence {
  readonly purchaseId: string;
  readonly productId?: string;
  readonly purchaseDate: string;
  readonly purchaseTime: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly itemTotalInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
}

export interface AggregatedProductSummary {
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly totalQuantity: number;
  readonly totalSpentInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
  readonly occurrences: ReadonlyArray<ProductOccurrence>;
}

export interface AggregatedCategorySummary {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly totalSpentInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
  readonly products: ReadonlyArray<AggregatedProductSummary>;
}

export interface CycleSummary {
  readonly cycle: BillingCycle;
  readonly purchases?: ReadonlyArray<PurchaseWithItems>;
  readonly totalSpentInCents: MoneyInCents;
  readonly remainingBudgetInCents: MoneyInCents; // can be negative when exceeded
  readonly percentageUsed: number;
  readonly isExceeded: boolean;
  readonly exceededAmountInCents: MoneyInCents;
  readonly purchaseCount: number;
  readonly categories: ReadonlyArray<AggregatedCategorySummary>;
  /** Totals kept separate per currency; no FX conversion is performed. */
  readonly currencyTotals?: ReadonlyArray<{
    readonly currencyCode: CurrencyCode;
    readonly totalSpentInCents: MoneyInCents;
  }>;
  readonly hasPartialConversion?: boolean;
  readonly unconvertedTotals?: ReadonlyArray<{
    readonly currencyCode: CurrencyCode;
    readonly totalInCents: MoneyInCents;
  }>;
}
