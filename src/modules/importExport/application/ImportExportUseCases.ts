import {
  CategoryRepository,
  ProductRepository,
  PurchaseRepository,
  CycleRepository,
  WalletRepository,
  MarketRepository,
  ShoppingListRepository,
  PriceRecordRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';
import { JsonBackupExporter, JsonExportResult } from '../../../infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../../infrastructure/backup/JsonBackupImporter';
import { AppClock } from '../../../core/date/AppClock';
import { buildImportMergePlan } from '../../../core/domain/backup/ImportMergePlan';
import { ExistingMarketData, NO_MARKET_DATA } from '../../../core/domain/backup/MarketDataMergePlan';
import {
  BackupMarketData,
  ImportPreviewSummary,
  ImportExecutionResult,
} from '../../../core/domain/backup/BackupTypes';

/** Where the schema v4 sections (markets, lists, price history) live. */
export interface BackupMarketDataStore {
  readonly markets: Pick<MarketRepository, 'getAll' | 'save'>;
  readonly shoppingLists: Pick<ShoppingListRepository, 'getAll' | 'save'>;
  readonly priceRecords: Pick<PriceRecordRepository, 'getAll' | 'saveMany'>;
}

async function readMarketData(store: BackupMarketDataStore | undefined): Promise<BackupMarketData> {
  if (!store) return {};
  const [markets, shoppingLists, priceRecords] = await Promise.all([
    store.markets.getAll(),
    store.shoppingLists.getAll(),
    store.priceRecords.getAll(),
  ]);
  return { markets, shoppingLists, priceRecords };
}

async function readExistingMarketData(store: BackupMarketDataStore | undefined): Promise<ExistingMarketData> {
  if (!store) return NO_MARKET_DATA;
  const data = await readMarketData(store);
  return {
    markets: data.markets ?? [],
    shoppingListIds: new Set((data.shoppingLists ?? []).map((list) => list.id)),
    priceRecordIds: new Set((data.priceRecords ?? []).map((record) => record.id)),
  };
}

export class ExportBackupJsonUseCase {
  constructor(
    private exporter: JsonBackupExporter,
    private categoryRepo: CategoryRepository,
    private productRepo: ProductRepository,
    private purchaseRepo: PurchaseRepository,
    private clock: AppClock,
    private walletRepo?: WalletRepository,
    private marketData?: BackupMarketDataStore,
  ) {}

  async execute(sourceInstanceId: string = 'app-instance'): Promise<JsonExportResult> {
    const categories = await this.categoryRepo.getAllCategories();
    const products = await this.productRepo.getAllProducts();
    const purchases = await this.purchaseRepo.getAllPurchases();
    const wallet = await this.walletRepo?.getWallet();
    const marketData = await readMarketData(this.marketData);
    const today = this.clock.today();

    return this.exporter.exportBackup(categories, products, purchases, sourceInstanceId, today, wallet?.currencyCode, marketData);
  }
}

export class PreviewImportUseCase {
  constructor(
    private importer: JsonBackupImporter,
    private categoryRepo: CategoryRepository,
    private productRepo: ProductRepository,
    private purchaseRepo: PurchaseRepository,
    private walletRepo: WalletRepository,
    private marketData?: BackupMarketDataStore,
  ) {}

  async execute(jsonString: string): Promise<ImportPreviewSummary> {
    const backupData = this.importer.parseAndValidate(jsonString);

    const categories = await this.categoryRepo.getAllCategories();
    const products = await this.productRepo.getAllProducts();
    const existingUuids = await this.purchaseRepo.getExistingPurchaseUuids();
    const wallet = await this.walletRepo.getWallet();
    const cycleStartDay = wallet?.cycleStartDay ?? 10;

    const plan = buildImportMergePlan(
      backupData,
      categories,
      products,
      existingUuids,
      cycleStartDay,
      await readExistingMarketData(this.marketData),
    );

    return plan.preview;
  }
}

export class ExecuteImportUseCase {
  constructor(
    private dbDriver: DatabaseDriver,
    private importer: JsonBackupImporter,
    private categoryRepo: CategoryRepository,
    private productRepo: ProductRepository,
    private purchaseRepo: PurchaseRepository,
    private cycleRepo: CycleRepository,
    private walletRepo: WalletRepository,
    private clock: AppClock,
    private marketData?: BackupMarketDataStore,
    /** Cached price models are rebuilt after imported prices land. */
    private priceModels?: { invalidate(): void },
  ) {}

  async execute(jsonString: string): Promise<ImportExecutionResult> {
    const backupData = this.importer.parseAndValidate(jsonString);

    const categories = await this.categoryRepo.getAllCategories();
    const products = await this.productRepo.getAllProducts();
    const existingUuids = await this.purchaseRepo.getExistingPurchaseUuids();

    let wallet = await this.walletRepo.getWallet();
    if (!wallet) {
      wallet = {
        id: 'default_wallet',
        name: 'Groceries',
        defaultBudgetInCents: 120000,
        cycleStartDay: 10,
        createdAt: this.clock.now().toISOString(),
        updatedAt: this.clock.now().toISOString(),
      };
      await this.walletRepo.saveWallet(wallet);
    }

    const plan = buildImportMergePlan(
      backupData,
      categories,
      products,
      existingUuids,
      wallet.cycleStartDay,
      await readExistingMarketData(this.marketData),
    );

    // Execute atomic merge transaction
    await this.dbDriver.transaction(async () => {
      // 1. Insert new categories
      await this.categoryRepo.saveCategories(plan.categoriesToInsert);

      // 2. Insert new products
      await this.productRepo.saveProducts(plan.productsToInsert);

      // 3. Update existing products with newer last prices
      for (const updatedProd of plan.updatedProducts) {
        if (updatedProd.lastPriceInCents != null && updatedProd.lastPurchaseDate) {
          await this.productRepo.updateLastPrice(
            updatedProd.id,
            updatedProd.lastPriceInCents,
            updatedProd.lastPurchaseDate,
            updatedProd.lastPriceCurrencyCode ?? undefined
          );
        }
      }

      // 4. Ensure all affected local cycles exist in DB
      for (const cycleId of plan.affectedCycleIds) {
        const existingCycle = await this.cycleRepo.getCycleById(cycleId);
        if (!existingCycle) {
          // Parse dates from cycle ID (cycle_YYYY-MM-DD_YYYY-MM-DD)
          const parts = cycleId.replace('cycle_', '').split('_');
          if (parts[0] && parts[1]) {
            await this.cycleRepo.createCycle({
              id: cycleId,
              walletId: wallet.id,
              startDate: parts[0],
              endDate: parts[1],
              budgetInCents: wallet.defaultBudgetInCents,
              createdAt: this.clock.now().toISOString(),
            });
          }
        }
      }

      // 5. Insert new markets before the purchases that point to them
      const marketData = this.marketData;
      if (marketData) {
        for (const market of plan.marketsToInsert) await marketData.markets.save(market);
      }

      // 6. Insert unique purchases and items
      await this.purchaseRepo.savePurchasesWithItems(plan.purchasesToInsert);

      // 7. Insert shopping lists and price history
      if (marketData) {
        for (const list of plan.shoppingListsToInsert) await marketData.shoppingLists.save(list);
        await marketData.priceRecords.saveMany(plan.priceRecordsToInsert);
      }
    });
    if (this.marketData && plan.priceRecordsToInsert.length > 0) this.priceModels?.invalidate();

    return {
      purchasesImported: plan.purchasesToInsert.length,
      duplicatesIgnored: plan.duplicatePurchaseIds.length,
      productsCreated: plan.productsToInsert.length,
      categoriesCreated: plan.categoriesToInsert.length,
      marketsCreated: this.marketData ? plan.marketsToInsert.length : 0,
      shoppingListsCreated: this.marketData ? plan.shoppingListsToInsert.length : 0,
      priceRecordsImported: this.marketData ? plan.priceRecordsToInsert.length : 0,
      affectedCycleIds: plan.affectedCycleIds,
    };
  }
}
