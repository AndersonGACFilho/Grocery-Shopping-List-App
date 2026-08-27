import { Category, Product, PurchaseWithItems } from '../entities';
import { CurrencyCode, MoneyInCents } from '../../money/Money';

export const CURRENT_BACKUP_SCHEMA_VERSION = 3;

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
}

export interface ImportPreviewSummary {
  readonly totalPurchasesInBackup: number;
  readonly uniquePurchasesToImport: number;
  readonly duplicatePurchasesIgnored: number;
  readonly totalProductsInBackup: number;
  readonly newProductsCount: number;
  readonly newCategoriesCount: number;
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
  readonly affectedCycleIds: ReadonlyArray<string>;
}
