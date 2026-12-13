import { Category, Product, PurchaseWithItems } from '../../core/domain/entities';
import { BackupData, BackupMarketData, CURRENT_BACKUP_SCHEMA_VERSION } from '../../core/domain/backup/BackupTypes';
import { LocalDate } from '../../core/date/LocalDate';
import { CurrencyCode } from '../../core/money/Money';

export interface JsonExportResult {
  readonly filename: string;
  readonly jsonString: string;
  readonly data: BackupData;
}

export class JsonBackupExporter {
  exportBackup(
    categories: ReadonlyArray<Category>,
    products: ReadonlyArray<Product>,
    purchases: ReadonlyArray<PurchaseWithItems>,
    sourceInstanceId: string,
    today: LocalDate,
    defaultCurrency?: CurrencyCode,
    marketData: BackupMarketData = {},
  ): JsonExportResult {
    const data: BackupData = {
      schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      sourceInstanceId,
      applicationVersion: '1.0.0',
      defaultCurrency,
      categories,
      products,
      purchases,
      markets: marketData.markets ?? [],
      shoppingLists: marketData.shoppingLists ?? [],
      priceRecords: marketData.priceRecords ?? [],
    };

    const jsonString = JSON.stringify(data, null, 2);
    const filename = `yur-market-backup_${today.toString()}.json`;

    return {
      filename,
      jsonString,
      data,
    };
  }
}
