import {
  CategoryRepository,
  ProductRepository,
  PurchaseRepository,
  CycleRepository,
  WalletRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';
import { JsonBackupExporter, JsonExportResult } from '../../../infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../../infrastructure/backup/JsonBackupImporter';
import { AppClock } from '../../../core/date/AppClock';
import { buildImportMergePlan } from '../../../core/domain/backup/ImportMergePlan';
import {
  ImportPreviewSummary,
  ImportExecutionResult,
} from '../../../core/domain/backup/BackupTypes';

export class ExportBackupJsonUseCase {
  constructor(
    private exporter: JsonBackupExporter,
    private categoryRepo: CategoryRepository,
    private productRepo: ProductRepository,
    private purchaseRepo: PurchaseRepository,
    private clock: AppClock,
    private walletRepo?: WalletRepository,
  ) {}

  async execute(sourceInstanceId: string = 'app-instance'): Promise<JsonExportResult> {
    const categories = await this.categoryRepo.getAllCategories();
    const products = await this.productRepo.getAllProducts();
    const purchases = await this.purchaseRepo.getAllPurchases();
    const wallet = await this.walletRepo?.getWallet();
    const today = this.clock.today();

    return this.exporter.exportBackup(categories, products, purchases, sourceInstanceId, today, wallet?.currencyCode);
  }
}

export class PreviewImportUseCase {
  constructor(
    private importer: JsonBackupImporter,
    private categoryRepo: CategoryRepository,
    private productRepo: ProductRepository,
    private purchaseRepo: PurchaseRepository,
    private walletRepo: WalletRepository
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
      cycleStartDay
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
    private clock: AppClock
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
      wallet.cycleStartDay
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

      // 5. Insert unique purchases and items
      await this.purchaseRepo.savePurchasesWithItems(plan.purchasesToInsert);
    });

    return {
      purchasesImported: plan.purchasesToInsert.length,
      duplicatesIgnored: plan.duplicatePurchaseIds.length,
      productsCreated: plan.productsToInsert.length,
      categoriesCreated: plan.categoriesToInsert.length,
      affectedCycleIds: plan.affectedCycleIds,
    };
  }
}
