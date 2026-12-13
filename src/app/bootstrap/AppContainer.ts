import { DatabaseDriver } from '../../infrastructure/database/driver/DatabaseDriver';
import { SeedSampleDataUseCase } from '../../modules/importExport/application/SeedSampleDataUseCase';
import { PersistentSqliteDriver } from '../../infrastructure/database/driver/PersistentSqliteDriver';
import { runMigrations } from '../../infrastructure/database/migrations/migrations';
import {
  SqliteWalletRepository,
  SqliteCycleRepository,
  SqliteCategoryRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
} from '../../infrastructure/database/repositories/SqliteRepositories';
import {
  WalletRepository,
  CycleRepository,
  CategoryRepository,
  ProductRepository,
  PurchaseRepository,
  PlannedPurchaseRepository,
} from '../../core/domain/repositories/RepositoryContracts';
import { AppClock, SystemClock } from '../../core/date/AppClock';
import { XlsxCycleExporter } from '../../infrastructure/spreadsheet/XlsxCycleExporter';
import { JsonBackupExporter } from '../../infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../infrastructure/backup/JsonBackupImporter';
import { SqliteExchangeRateRepository } from '../../infrastructure/database/repositories/SqliteExchangeRateRepository';
import { SqlitePlannedPurchaseRepository } from '../../infrastructure/database/repositories/SqlitePlannedPurchaseRepository';
import { FrankfurterExchangeRateProvider } from '../../infrastructure/exchange/FrankfurterExchangeRateProvider';
import { CurrencyConverter, ResolveExchangeRateUseCase } from '../../modules/exchange/application/ExchangeRateUseCases';
import { ReconvertPendingPurchasesUseCase } from '../../modules/exchange/application/ReconvertPendingPurchasesUseCase';
import { ExchangeRateRepository } from '../../core/exchange/ExchangeRate';

// Use Cases
import { GetWalletSummaryUseCase, UpdateWalletConfigUseCase } from '../../modules/wallet/application/WalletUseCases';
import {
  GetCategoriesUseCase,
  CreateCategoryUseCase,
  UpdateCategoryUseCase,
  DeleteCategoryUseCase,
  InitializeDefaultCategoriesUseCase,
} from '../../modules/categories/application/CategoryUseCases';
import {
  GetProductsUseCase,
  CreateProductUseCase,
  UpdateProductUseCase,
  DeleteProductUseCase,
  GetProductPriceHistoryUseCase,
} from '../../modules/products/application/ProductUseCases';
import { CartServices, createCartServices } from '../../modules/purchases/application/CartUseCases';
import { IbgeInflationIndexProvider } from '../../infrastructure/inflation/IbgeInflationIndexProvider';
import { OverpassPlacesProvider } from '../../infrastructure/places/OverpassPlacesProvider';
import { DeviceLocationProvider } from '../../infrastructure/location/DeviceLocationProvider';
import { LocationProvider } from '../../core/domain/Location';
import { APP_CONFIG } from '../config/appConfig';
import { createUpdateServices, UpdateServices } from './createUpdateServices';
import { GitHubReleaseClient } from '../../infrastructure/updates/GitHubReleaseClient';
import { createAppUpdateGateway } from '../../infrastructure/updates/createAppUpdateGateway';
import { RnfsUpdateFileStore } from '../../infrastructure/updates/RnfsUpdateFileStore';
import { FinalizePurchaseUseCase } from '../../modules/purchases/application/FinalizePurchaseUseCase';
import { BuildPurchaseProductSectionsUseCase, GetPlannedPurchaseItemsUseCase, GetRecentlyPurchasedProductsUseCase, RemovePlannedPurchaseItemUseCase, SavePlannedPurchaseItemUseCase } from '../../modules/purchases/application/PurchasePlanningUseCases';
import { ChangePurchaseCurrencyUseCase } from '../../modules/purchases/application/ChangePurchaseCurrencyUseCase';
import { InitializeCurrencyPreferenceUseCase } from '../../modules/settings/application/InitializeCurrencyPreferenceUseCase';
import { ClearAllProductDataUseCase } from '../../modules/settings/application/ClearAllProductDataUseCase';
import {
  GetCycleHistoryUseCase,
  GetCycleDetailsUseCase,
  DeletePurchaseUseCase,
  DeletePurchaseItemUseCase,
  ExportCycleXlsxUseCase,
} from '../../modules/history/application/HistoryUseCases';
import {
  ExportBackupJsonUseCase,
  PreviewImportUseCase,
  ExecuteImportUseCase,
} from '../../modules/importExport/application/ImportExportUseCases';
import { ApplyRetentionPolicyUseCase } from '../../modules/cycles/application/ApplyRetentionPolicyUseCase';
import { MarketRepositories, MarketServices, createMarketRepositories, createMarketServices } from './createMarketServices';

export interface AppServices {
  readonly clock: AppClock;
  readonly driver: DatabaseDriver;
  // Repositories
  readonly walletRepo: WalletRepository;
  readonly cycleRepo: CycleRepository;
  readonly categoryRepo: CategoryRepository;
  readonly productRepo: ProductRepository;
  readonly purchaseRepo: PurchaseRepository;
  readonly plannedPurchaseRepo: PlannedPurchaseRepository;
  readonly exchangeRateRepo: ExchangeRateRepository;
  // Use Cases
  readonly getWalletSummaryUseCase: GetWalletSummaryUseCase;
  readonly updateWalletConfigUseCase: UpdateWalletConfigUseCase;
  readonly initializeCurrencyPreferenceUseCase: InitializeCurrencyPreferenceUseCase;
  readonly getCategoriesUseCase: GetCategoriesUseCase;
  readonly createCategoryUseCase: CreateCategoryUseCase;
  readonly updateCategoryUseCase: UpdateCategoryUseCase;
  readonly deleteCategoryUseCase: DeleteCategoryUseCase;
  readonly initializeDefaultCategoriesUseCase: InitializeDefaultCategoriesUseCase;
  readonly getProductsUseCase: GetProductsUseCase;
  readonly createProductUseCase: CreateProductUseCase;
  readonly updateProductUseCase: UpdateProductUseCase;
  readonly deleteProductUseCase: DeleteProductUseCase;
  readonly clearAllProductDataUseCase: ClearAllProductDataUseCase;
  readonly getProductPriceHistoryUseCase: GetProductPriceHistoryUseCase;
  readonly finalizePurchaseUseCase: FinalizePurchaseUseCase;
  readonly getPlannedPurchaseItemsUseCase: GetPlannedPurchaseItemsUseCase;
  readonly savePlannedPurchaseItemUseCase: SavePlannedPurchaseItemUseCase;
  readonly removePlannedPurchaseItemUseCase: RemovePlannedPurchaseItemUseCase;
  readonly getRecentlyPurchasedProductsUseCase: GetRecentlyPurchasedProductsUseCase;
  readonly buildPurchaseProductSectionsUseCase: BuildPurchaseProductSectionsUseCase;
  readonly changePurchaseCurrencyUseCase: ChangePurchaseCurrencyUseCase;
  readonly resolveExchangeRateUseCase: ResolveExchangeRateUseCase;
  readonly reconvertPendingPurchasesUseCase: ReconvertPendingPurchasesUseCase;
  readonly getCycleHistoryUseCase: GetCycleHistoryUseCase;
  readonly getCycleDetailsUseCase: GetCycleDetailsUseCase;
  readonly deletePurchaseUseCase: DeletePurchaseUseCase;
  readonly deletePurchaseItemUseCase: DeletePurchaseItemUseCase;
  readonly exportCycleXlsxUseCase: ExportCycleXlsxUseCase;
  readonly exportBackupJsonUseCase: ExportBackupJsonUseCase;
  readonly previewImportUseCase: PreviewImportUseCase;
  readonly executeImportUseCase: ExecuteImportUseCase;
  /** Debug builds: fills an empty test database with the sample backup. */
  readonly seedSampleDataUseCase: SeedSampleDataUseCase;
  readonly applyRetentionPolicyUseCase: ApplyRetentionPolicyUseCase;
  // Shopping lists, markets and prices
  readonly marketRepos: MarketRepositories;
  readonly priceModels: MarketServices['priceModels'];
  readonly afterPurchaseFinalized: MarketServices['afterPurchaseFinalized'];
  readonly markets: MarketServices['markets'];
  readonly shoppingLists: MarketServices['shoppingLists'];
  /** Persistent cart of the purchase in progress. */
  readonly cart: CartServices;
  /** Device position for the purchase in progress (no background tracking). */
  readonly location: LocationProvider;
  /** In-app updates from the GitHub releases. */
  readonly updates: UpdateServices;
}

/**
 * Factory creating production or test application services container.
 */
export async function createAppServices(
  customDriver?: DatabaseDriver,
  customClock?: AppClock
): Promise<AppServices> {
  // Tests provide MemoryDatabaseDriver explicitly. The installed mobile app uses
  // the app-private SQLite file, which Android retains during in-place updates.
  const driver = customDriver ?? await PersistentSqliteDriver.open();
  const clock = customClock ?? new SystemClock();

  // Run migrations
  await runMigrations(driver);

  // Repositories
  const walletRepo = new SqliteWalletRepository(driver);
  const cycleRepo = new SqliteCycleRepository(driver);
  const categoryRepo = new SqliteCategoryRepository(driver);
  const productRepo = new SqliteProductRepository(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const plannedPurchaseRepo = new SqlitePlannedPurchaseRepository(driver);
  const exchangeRateRepo = new SqliteExchangeRateRepository(driver);
  const marketRepos = createMarketRepositories(driver);
  const marketServices = createMarketServices(
    { driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo },
    marketRepos,
    {
      inflationProvider: new IbgeInflationIndexProvider(),
      placesProvider: new OverpassPlacesProvider(APP_CONFIG.userAgent),
    },
  );
  const exchangeProvider = new FrankfurterExchangeRateProvider(undefined, () => clock.now());
  const resolveExchangeRateUseCase = new ResolveExchangeRateUseCase(exchangeProvider, exchangeRateRepo, () => clock.now());
  const reconvertPendingPurchasesUseCase = new ReconvertPendingPurchasesUseCase(purchaseRepo, exchangeProvider, new CurrencyConverter());

  // Exporters & Importers
  const xlsxExporter = new XlsxCycleExporter();
  const jsonExporter = new JsonBackupExporter();
  const jsonImporter = new JsonBackupImporter();

  // Use Cases
  const getWalletSummaryUseCase = new GetWalletSummaryUseCase(
    walletRepo,
    cycleRepo,
    purchaseRepo,
    productRepo,
    categoryRepo,
    clock
  );
  const updateWalletConfigUseCase = new UpdateWalletConfigUseCase(walletRepo, cycleRepo, clock, purchaseRepo, driver);
  const initializeCurrencyPreferenceUseCase = new InitializeCurrencyPreferenceUseCase(walletRepo, clock);
  const getCategoriesUseCase = new GetCategoriesUseCase(categoryRepo);
  const createCategoryUseCase = new CreateCategoryUseCase(categoryRepo);
  const updateCategoryUseCase = new UpdateCategoryUseCase(categoryRepo);
  const deleteCategoryUseCase = new DeleteCategoryUseCase(categoryRepo);
  const initializeDefaultCategoriesUseCase = new InitializeDefaultCategoriesUseCase(categoryRepo);

  const getProductsUseCase = new GetProductsUseCase(productRepo);
  const createProductUseCase = new CreateProductUseCase(productRepo, categoryRepo);
  const updateProductUseCase = new UpdateProductUseCase(productRepo, categoryRepo);
  const deleteProductUseCase = new DeleteProductUseCase(productRepo);
  const clearAllProductDataUseCase = new ClearAllProductDataUseCase(productRepo, purchaseRepo, cycleRepo, plannedPurchaseRepo);
  const getProductPriceHistoryUseCase = new GetProductPriceHistoryUseCase(purchaseRepo, productRepo);

  const finalizePurchaseUseCase = new FinalizePurchaseUseCase(
    driver,
    purchaseRepo,
    productRepo,
    cycleRepo,
    walletRepo,
    clock,
    resolveExchangeRateUseCase,
    new CurrencyConverter(),
    plannedPurchaseRepo,
    {
      priceRecordRepository: marketRepos.priceRecordRepo,
      shoppingListRepository: marketRepos.shoppingListRepo,
      cartRepository: marketRepos.cartRepo,
      marketLookupRepository: marketRepos.marketLookupQueueRepo,
      listener: marketServices.afterPurchaseFinalized,
    },
  );
  const cart = createCartServices(marketRepos.cartRepo, productRepo, clock, [
    marketServices.shoppingLists.stopUsingList,
    marketServices.markets.discardSessionLookup,
  ]);
  const getPlannedPurchaseItemsUseCase = new GetPlannedPurchaseItemsUseCase(plannedPurchaseRepo);
  const savePlannedPurchaseItemUseCase = new SavePlannedPurchaseItemUseCase(plannedPurchaseRepo, () => clock.now());
  const removePlannedPurchaseItemUseCase = new RemovePlannedPurchaseItemUseCase(plannedPurchaseRepo);
  const getRecentlyPurchasedProductsUseCase = new GetRecentlyPurchasedProductsUseCase(purchaseRepo);
  const buildPurchaseProductSectionsUseCase = new BuildPurchaseProductSectionsUseCase();
  const changePurchaseCurrencyUseCase = new ChangePurchaseCurrencyUseCase(resolveExchangeRateUseCase, new CurrencyConverter());

  const getCycleHistoryUseCase = new GetCycleHistoryUseCase(
    cycleRepo,
    purchaseRepo,
    productRepo,
    categoryRepo
  );
  const getCycleDetailsUseCase = new GetCycleDetailsUseCase(
    cycleRepo,
    purchaseRepo,
    productRepo,
    categoryRepo
  );
  const purchasePriceCleanup = { priceRecordRepository: marketRepos.priceRecordRepo, invalidator: marketServices.priceModels };
  const deletePurchaseUseCase = new DeletePurchaseUseCase(purchaseRepo, purchasePriceCleanup);
  const deletePurchaseItemUseCase = new DeletePurchaseItemUseCase(purchaseRepo, purchasePriceCleanup);
  const exportCycleXlsxUseCase = new ExportCycleXlsxUseCase(getCycleDetailsUseCase, xlsxExporter);

  const backupMarketData = {
    markets: marketRepos.marketRepo,
    shoppingLists: marketRepos.shoppingListRepo,
    priceRecords: marketRepos.priceRecordRepo,
  };
  const exportBackupJsonUseCase = new ExportBackupJsonUseCase(
    jsonExporter,
    categoryRepo,
    productRepo,
    purchaseRepo,
    clock,
    walletRepo,
    backupMarketData,
  );
  const previewImportUseCase = new PreviewImportUseCase(
    jsonImporter,
    categoryRepo,
    productRepo,
    purchaseRepo,
    walletRepo,
    backupMarketData,
  );
  const executeImportUseCase = new ExecuteImportUseCase(
    driver,
    jsonImporter,
    categoryRepo,
    productRepo,
    purchaseRepo,
    cycleRepo,
    walletRepo,
    clock,
    backupMarketData,
    marketServices.priceModels,
  );
  const applyRetentionPolicyUseCase = new ApplyRetentionPolicyUseCase(cycleRepo, walletRepo, clock);

  return {
    clock,
    driver,
    walletRepo,
    cycleRepo,
    categoryRepo,
    productRepo,
    purchaseRepo,
    plannedPurchaseRepo,
    exchangeRateRepo,
    getWalletSummaryUseCase,
    updateWalletConfigUseCase,
    initializeCurrencyPreferenceUseCase,
    getCategoriesUseCase,
    createCategoryUseCase,
    updateCategoryUseCase,
    deleteCategoryUseCase,
    initializeDefaultCategoriesUseCase,
    getProductsUseCase,
    createProductUseCase,
    updateProductUseCase,
    deleteProductUseCase,
    clearAllProductDataUseCase,
    getProductPriceHistoryUseCase,
    finalizePurchaseUseCase,
    getPlannedPurchaseItemsUseCase,
    savePlannedPurchaseItemUseCase,
    removePlannedPurchaseItemUseCase,
    getRecentlyPurchasedProductsUseCase,
    buildPurchaseProductSectionsUseCase,
    changePurchaseCurrencyUseCase,
    resolveExchangeRateUseCase,
    reconvertPendingPurchasesUseCase,
    getCycleHistoryUseCase,
    getCycleDetailsUseCase,
    deletePurchaseUseCase,
    deletePurchaseItemUseCase,
    exportCycleXlsxUseCase,
    exportBackupJsonUseCase,
    previewImportUseCase,
    executeImportUseCase,
    seedSampleDataUseCase: new SeedSampleDataUseCase(purchaseRepo, executeImportUseCase),
    applyRetentionPolicyUseCase,
    marketRepos,
    ...marketServices,
    cart,
    location: new DeviceLocationProvider(),
    updates: createUpdateServices({
      releases: new GitHubReleaseClient(APP_CONFIG.github, APP_CONFIG.userAgent),
      device: createAppUpdateGateway(APP_CONFIG.version),
      files: new RnfsUpdateFileStore(APP_CONFIG.userAgent),
      settings: marketRepos.settingsRepo,
      clock,
    }),
  };
}
