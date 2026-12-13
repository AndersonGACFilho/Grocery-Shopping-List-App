import { Category, Market, PriceRecord, Product, PurchaseWithItems, ShoppingList } from '../entities';
import { CurrencyCode, MoneyInCents } from '../../money/Money';

export const CURRENT_BACKUP_SCHEMA_VERSION = 4;

export interface BackupMetadata {
  readonly schemaVersion: number;
  readonly exportedAt: string; // ISO 8601
  readonly sourceInstanceId: string;
  readonly applicationVersion: string;
}

export interface BackupData extends BackupMetadata {
  readonly defaultCurrency?: CurrencyCode;
  readonly categories: ReadonlyArray<Category>;
  readonly products: ReadonlyArray<Product>;
  readonly purchases: ReadonlyArray<PurchaseWithItems>;
  /** Schema v4+. Absent in older backups, which then carry no market data. */
  readonly markets?: ReadonlyArray<Market>;
  readonly shoppingLists?: ReadonlyArray<ShoppingList>;
  readonly priceRecords?: ReadonlyArray<PriceRecord>;
}

/** The schema v4 sections: markets, shopping lists and price history. */
export type BackupMarketData = Pick<BackupData, 'markets' | 'shoppingLists' | 'priceRecords'>;

export interface ImportPreviewSummary {
  readonly totalPurchasesInBackup: number;
  readonly uniquePurchasesToImport: number;
  readonly duplicatePurchasesIgnored: number;
  readonly totalProductsInBackup: number;
  readonly newProductsCount: number;
  readonly newCategoriesCount: number;
  readonly newMarketsCount: number;
  readonly newShoppingListsCount: number;
  readonly newPriceRecordsCount: number;
  readonly dateRange: {
    readonly earliestDate: string | null;
    readonly latestDate: string | null;
  };
  readonly totalValueInCents: number;
  readonly currencyTotals?: ReadonlyArray<{ currencyCode: CurrencyCode; totalValueInCents: MoneyInCents }>;
}

export interface ImportExecutionResult {
  readonly purchasesImported: number;
  readonly duplicatesIgnored: number;
  readonly productsCreated: number;
  readonly categoriesCreated: number;
  readonly marketsCreated: number;
  readonly shoppingListsCreated: number;
  readonly priceRecordsImported: number;
  readonly affectedCycleIds: ReadonlyArray<string>;
}
