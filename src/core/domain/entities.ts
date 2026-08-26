import { MoneyInCents } from '../money/Money';

export interface Wallet {
  readonly id: string;
  readonly name: string;
  readonly defaultBudgetInCents: MoneyInCents;
  readonly cycleStartDay: number; // 1 to 31
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BillingCycle {
  readonly id: string;
  readonly walletId: string;
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string; // YYYY-MM-DD
  readonly budgetInCents: MoneyInCents;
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
  readonly lastPurchaseDate?: string | null; // YYYY-MM-DD
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Purchase {
  readonly id: string; // UUID
  readonly cycleId: string;
  readonly purchaseDate: string; // YYYY-MM-DD
  readonly purchaseTime: string; // HH:MM:SS
  readonly sourceInstanceId?: string | null;
  readonly totalInCents: MoneyInCents;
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
  readonly purchaseDate: string;
  readonly purchaseTime: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly itemTotalInCents: MoneyInCents;
}

export interface AggregatedProductSummary {
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly totalQuantity: number;
  readonly totalSpentInCents: MoneyInCents;
  readonly occurrences: ReadonlyArray<ProductOccurrence>;
}

export interface AggregatedCategorySummary {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly totalSpentInCents: MoneyInCents;
  readonly products: ReadonlyArray<AggregatedProductSummary>;
}

export interface CycleSummary {
  readonly cycle: BillingCycle;
  readonly totalSpentInCents: MoneyInCents;
  readonly remainingBudgetInCents: MoneyInCents; // can be negative when exceeded
  readonly percentageUsed: number;
  readonly isExceeded: boolean;
  readonly exceededAmountInCents: MoneyInCents;
  readonly purchaseCount: number;
  readonly categories: ReadonlyArray<AggregatedCategorySummary>;
}
