import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import {
  SqliteWalletRepository,
  SqliteCycleRepository,
  SqliteCategoryRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { FixedClock } from '../../src/core/date/AppClock';
import { GetWalletSummaryUseCase, UpdateWalletConfigUseCase } from '../../src/modules/wallet/application/WalletUseCases';
import {
  InitializeDefaultCategoriesUseCase,
} from '../../src/modules/categories/application/CategoryUseCases';
import {
  CreateProductUseCase,
  GetProductPriceHistoryUseCase,
} from '../../src/modules/products/application/ProductUseCases';
import { FinalizePurchaseUseCase } from '../../src/modules/purchases/application/FinalizePurchaseUseCase';
import { GetCycleHistoryUseCase, GetCycleDetailsUseCase, ExportCycleXlsxUseCase } from '../../src/modules/history/application/HistoryUseCases';
import {
  ExportBackupJsonUseCase,
  PreviewImportUseCase,
  ExecuteImportUseCase,
} from '../../src/modules/importExport/application/ImportExportUseCases';
import { ApplyRetentionPolicyUseCase } from '../../src/modules/cycles/application/ApplyRetentionPolicyUseCase';
import { JsonBackupExporter } from '../../src/infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../src/infrastructure/backup/JsonBackupImporter';
import { XlsxCycleExporter } from '../../src/infrastructure/spreadsheet/XlsxCycleExporter';
import { SqlitePlannedPurchaseRepository } from '../../src/infrastructure/database/repositories/SqlitePlannedPurchaseRepository';

describe('Application Layer Use Cases (Full Flow Integration)', () => {
  let driver: MemoryDatabaseDriver;
  let walletRepo: SqliteWalletRepository;
  let cycleRepo: SqliteCycleRepository;
  let categoryRepo: SqliteCategoryRepository;
  let productRepo: SqliteProductRepository;
  let purchaseRepo: SqlitePurchaseRepository;
  let plannedPurchaseRepo: SqlitePlannedPurchaseRepository;
  let clock: FixedClock;

  beforeEach(async () => {
    driver = new MemoryDatabaseDriver();
    await runMigrations(driver);

    walletRepo = new SqliteWalletRepository(driver);
    cycleRepo = new SqliteCycleRepository(driver);
    categoryRepo = new SqliteCategoryRepository(driver);
    productRepo = new SqliteProductRepository(driver);
    purchaseRepo = new SqlitePurchaseRepository(driver);
    plannedPurchaseRepo = new SqlitePlannedPurchaseRepository(driver);
    clock = new FixedClock('2026-08-26T12:00:00Z');
  });

  afterEach(async () => {
    await driver.close();
  });

  it('executes full grocery shopping lifecycle', async () => {
    // 1. Initialize Wallet & Default Categories
    const getWalletSummaryUseCase = new GetWalletSummaryUseCase(
      walletRepo,
      cycleRepo,
      purchaseRepo,
      productRepo,
      categoryRepo,
      clock
    );
    const initialSummary = await getWalletSummaryUseCase.execute();
    expect(initialSummary.wallet.defaultBudgetInCents).toBe(120000); // R$ 1.200,00
    expect(initialSummary.currentCycle.id).toBe('cycle_2026-08-10_2026-09-09');

    const initCategories = new InitializeDefaultCategoriesUseCase(categoryRepo);
    const defaultCategories = await initCategories.execute('pt-BR');
    expect(defaultCategories.length).toBe(12);
    expect(defaultCategories[0]?.name).toBe('Sem categoria');
    expect(defaultCategories.map((c) => c.name)).toContain('Mercearia');

    const mercearia = defaultCategories.find((c) => c.name === 'Mercearia')!;

    // 2. Register Products
    const createProductUseCase = new CreateProductUseCase(productRepo, categoryRepo);
    const rice = await createProductUseCase.execute({
      name: 'Arroz 5kg',
      categoryId: mercearia.id,
      initialPriceInCents: 2490,
    });
    expect(rice.name).toBe('Arroz 5kg');

    const beans = await createProductUseCase.execute({
      name: 'Feijão Carioca',
      categoryId: mercearia.id,
      initialPriceInCents: 850,
    });

    // 3. Finalize Shopping Trip 1 (12/08)
    const finalizePurchaseUseCase = new FinalizePurchaseUseCase(
      driver,
      purchaseRepo,
      productRepo,
      cycleRepo,
      walletRepo,
      clock
    );

    const purchase1 = await finalizePurchaseUseCase.execute({
      purchaseDate: '2026-08-12',
      purchaseTime: '18:10:00',
      items: [
        { productId: rice.id, quantity: 2, unitPriceInCents: 2390 }, // R$ 47,80
        { productId: beans.id, quantity: 1, unitPriceInCents: 800 },  // R$ 8,00
      ],
    });
    expect(purchase1.totalInCents).toBe(5580); // R$ 55,80

    // Product last price updated
    const updatedRiceAfterP1 = await productRepo.getProductById(rice.id);
    expect(updatedRiceAfterP1?.lastPriceInCents).toBe(2390);
    expect(updatedRiceAfterP1?.lastPurchaseDate).toBe('2026-08-12');

    // 4. Finalize Shopping Trip 2 (26/08)
    const purchase2 = await finalizePurchaseUseCase.execute({
      purchaseDate: '2026-08-26',
      purchaseTime: '19:00:00',
      items: [
        { productId: rice.id, quantity: 1, unitPriceInCents: 2490 }, // R$ 24,90
      ],
    });
    expect(purchase2.totalInCents).toBe(2490);

    // 5. Verify Consolidated Cycle Metrics
    const midCycleSummary = await getWalletSummaryUseCase.execute();
    // Total spent: 55.80 + 24.90 = 80.70 (8070 cents)
    expect(midCycleSummary.summary.totalSpentInCents).toBe(8070);
    expect(midCycleSummary.summary.remainingBudgetInCents).toBe(120000 - 8070);
    expect(midCycleSummary.summary.purchaseCount).toBe(2);

    // 6. Verify Product Price History
    const getPriceHistory = new GetProductPriceHistoryUseCase(purchaseRepo, productRepo);
    const riceHistory = await getPriceHistory.execute(rice.id);
    expect(riceHistory.history.length).toBe(2);
    expect(riceHistory.history[0]?.unitPriceInCents).toBe(2490); // Most recent first
    expect(riceHistory.history[1]?.unitPriceInCents).toBe(2390);

    // 7. Verify History & Excel Export
    const getCycleHistoryUseCase = new GetCycleHistoryUseCase(
      cycleRepo,
      purchaseRepo,
      productRepo,
      categoryRepo
    );
    const historyList = await getCycleHistoryUseCase.execute();
    expect(historyList.length).toBe(1);

    const getCycleDetailsUseCase = new GetCycleDetailsUseCase(
      cycleRepo,
      purchaseRepo,
      productRepo,
      categoryRepo
    );
    const exportXlsx = new ExportCycleXlsxUseCase(getCycleDetailsUseCase, new XlsxCycleExporter());
    const xlsxResult = await exportXlsx.execute(initialSummary.currentCycle.id);
    expect(xlsxResult.filename).toBe('grocery-cycle_2026-08-10_2026-09-09.xlsx');
    expect(xlsxResult.binaryData.length).toBeGreaterThan(0);

    // 8. JSON Backup Export & Cross-Device Import
    const jsonExporter = new JsonBackupExporter();
    const jsonImporter = new JsonBackupImporter();
    const exportBackupUseCase = new ExportBackupJsonUseCase(
      jsonExporter,
      categoryRepo,
      productRepo,
      purchaseRepo,
      clock
    );
    const backupResult = await exportBackupUseCase.execute('device-A');

    // Create Device B with separate database
    const driverB = new MemoryDatabaseDriver();
    await runMigrations(driverB);
    const walletRepoB = new SqliteWalletRepository(driverB);
    const cycleRepoB = new SqliteCycleRepository(driverB);
    const categoryRepoB = new SqliteCategoryRepository(driverB);
    const productRepoB = new SqliteProductRepository(driverB);
    const purchaseRepoB = new SqlitePurchaseRepository(driverB);

    const previewUseCaseB = new PreviewImportUseCase(
      jsonImporter,
      categoryRepoB,
      productRepoB,
      purchaseRepoB,
      walletRepoB
    );
    const previewB = await previewUseCaseB.execute(backupResult.jsonString);
    expect(previewB.totalPurchasesInBackup).toBe(2);
    expect(previewB.uniquePurchasesToImport).toBe(2);
    expect(previewB.duplicatePurchasesIgnored).toBe(0);

    const executeImportUseCaseB = new ExecuteImportUseCase(
      driverB,
      jsonImporter,
      categoryRepoB,
      productRepoB,
      purchaseRepoB,
      cycleRepoB,
      walletRepoB,
      clock
    );
    const importResultB = await executeImportUseCaseB.execute(backupResult.jsonString);
    expect(importResultB.purchasesImported).toBe(2);

    // Re-importing same file must be 100% idempotent
    const reimportResultB = await executeImportUseCaseB.execute(backupResult.jsonString);
    expect(reimportResultB.purchasesImported).toBe(0);
    expect(reimportResultB.duplicatesIgnored).toBe(2);

    // 9. Retention Policy
    const applyRetention = new ApplyRetentionPolicyUseCase(cycleRepo, walletRepo, clock);
    const retentionResult = await applyRetention.execute();
    expect(retentionResult.prunedCycleCount).toBe(0);
  });

  it('clears every planned item after finalizing a cart', async () => {
    const category = {
      id: 'category-grocery',
      name: 'Mercearia',
      createdAt: '2026-08-26T12:00:00Z',
      updatedAt: '2026-08-26T12:00:00Z',
    };
    await categoryRepo.saveCategory(category);

    const boughtProduct = await new CreateProductUseCase(productRepo, categoryRepo).execute({
      name: 'Arroz',
      categoryId: category.id,
      initialPriceInCents: 1000,
    });
    const unboughtProduct = await new CreateProductUseCase(productRepo, categoryRepo).execute({
      name: 'Feijao',
      categoryId: category.id,
      initialPriceInCents: 800,
    });

    await plannedPurchaseRepo.save({
      productId: boughtProduct.id,
      quantity: 1,
      unitPriceInCents: 1000,
      currencyCode: 'BRL',
      quantityWasExplicitlyEdited: false,
      priceWasExplicitlyEdited: false,
      updatedAt: '2026-08-26T12:00:00Z',
    });
    await plannedPurchaseRepo.save({
      productId: unboughtProduct.id,
      quantity: 2,
      unitPriceInCents: 800,
      currencyCode: 'BRL',
      quantityWasExplicitlyEdited: true,
      priceWasExplicitlyEdited: false,
      updatedAt: '2026-08-26T12:00:00Z',
    });

    const finalizePurchaseUseCase = new FinalizePurchaseUseCase(
      driver,
      purchaseRepo,
      productRepo,
      cycleRepo,
      walletRepo,
      clock,
      undefined,
      undefined,
      plannedPurchaseRepo,
    );

    await finalizePurchaseUseCase.execute({
      purchaseDate: '2026-08-26',
      purchaseTime: '12:00:00',
      items: [{ productId: boughtProduct.id, quantity: 1, unitPriceInCents: 1000 }],
    });

    expect(await plannedPurchaseRepo.getAll()).toEqual([]);
  });

  it('updates the active cycle budget while preserving historical cycle budgets', async () => {
    const getWalletSummary = new GetWalletSummaryUseCase(
      walletRepo,
      cycleRepo,
      purchaseRepo,
      productRepo,
      categoryRepo,
      clock,
    );
    const initial = await getWalletSummary.execute();
    await cycleRepo.createCycle({
      id: 'cycle_2026-07-10_2026-08-09',
      walletId: initial.wallet.id,
      startDate: '2026-07-10',
      endDate: '2026-08-09',
      budgetInCents: 120000,
      createdAt: '2026-07-10T00:00:00Z',
      currencyCode: 'BRL',
    });

    await new UpdateWalletConfigUseCase(
      walletRepo,
      cycleRepo,
      clock,
      purchaseRepo,
      driver,
    ).execute({ defaultBudgetInCents: 250000 });

    const refreshed = await getWalletSummary.execute();
    expect(refreshed.wallet.defaultBudgetInCents).toBe(250000);
    expect(refreshed.currentCycle.budgetInCents).toBe(250000);
    expect(refreshed.summary.remainingBudgetInCents).toBe(250000);
    expect((await cycleRepo.getCycleById('cycle_2026-07-10_2026-08-09'))?.budgetInCents).toBe(120000);
  });
});
