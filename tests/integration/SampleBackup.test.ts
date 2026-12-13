import fs from 'fs';
import path from 'path';
import { FixedClock } from '../../src/core/date/AppClock';
import { normalizeUnitPrice } from '../../src/core/domain/UnitPrice';
import { BackupData } from '../../src/core/domain/backup/BackupTypes';
import { JsonBackupImporter } from '../../src/infrastructure/backup/JsonBackupImporter';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqlitePlannedPurchaseRepository } from '../../src/infrastructure/database/repositories/SqlitePlannedPurchaseRepository';
import {
  SqliteCategoryRepository,
  SqliteCycleRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
  SqliteWalletRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { createMarketRepositories, createMarketServices } from '../../src/app/bootstrap/createMarketServices';
import { ExecuteImportUseCase, PreviewImportUseCase } from '../../src/modules/importExport/application/ImportExportUseCases';

const { buildBackup } = require('../../scripts/sample-data/generateSampleBackup') as { buildBackup(): BackupData };

const SAMPLE_PATH = path.join(__dirname, '..', '..', 'docs', 'samples', 'sample-backup-v4.json');
const json = fs.readFileSync(SAMPLE_PATH, 'utf8');
const backup = JSON.parse(json) as BackupData;

const PORTO_ALEGRE = ['demo-mkt-morro', 'demo-mkt-protasio', 'demo-mkt-bento'];
const ELSEWHERE = ['demo-mkt-bueno', 'demo-mkt-gravatai', 'demo-mkt-goianiaWholesale'];

async function importedDevice() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const clock = new FixedClock('2026-12-07T12:00:00-03:00');
  const categoryRepo = new SqliteCategoryRepository(driver);
  const productRepo = new SqliteProductRepository(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const cycleRepo = new SqliteCycleRepository(driver);
  const walletRepo = new SqliteWalletRepository(driver);
  const repos = createMarketRepositories(driver);
  const services = createMarketServices(
    { driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo: new SqlitePlannedPurchaseRepository(driver) },
    repos,
  );
  const store = { markets: repos.marketRepo, shoppingLists: repos.shoppingListRepo, priceRecords: repos.priceRecordRepo };
  const importer = new JsonBackupImporter();
  const preview = await new PreviewImportUseCase(importer, categoryRepo, productRepo, purchaseRepo, walletRepo, store).execute(json);
  const importBackup = new ExecuteImportUseCase(driver, importer, categoryRepo, productRepo, purchaseRepo, cycleRepo, walletRepo, clock, store, {
    invalidate: () => services.priceModels.invalidate(),
  });
  const result = await importBackup.execute(json);
  return { preview, result, importBackup, purchaseRepo, repos, services };
}

describe('sample backup (docs/samples/sample-backup-v4.json)', () => {
  it('is what the generator writes', () => {
    expect(JSON.parse(JSON.stringify(buildBackup()))).toEqual(backup);
  });

  it('keeps every total in whole cents and every id unique', () => {
    for (const purchase of backup.purchases) {
      expect(purchase.totalInCents).toBe(purchase.items.reduce((sum, item) => sum + item.totalInCents, 0));
      for (const item of purchase.items) {
        expect(Number.isInteger(item.unitPriceInCents)).toBe(true);
        expect(item.totalInCents).toBe(Math.round(item.unitPriceInCents * item.quantity));
      }
    }
    const purchaseIds = backup.purchases.map((purchase) => purchase.id);
    const itemIds = backup.purchases.flatMap((purchase) => purchase.items.map((item) => item.id));
    const shelfIds = (backup.priceRecords ?? []).filter((record) => record.source === 'shelf_check').map((record) => record.id);
    const all = [...purchaseIds, ...itemIds, ...shelfIds];
    expect(new Set(all).size).toBe(all.length);
  });

  it('carries promotion records that match their purchase item and the unit price rules', () => {
    const items = new Map(backup.purchases.flatMap((purchase) => purchase.items.map((item) => [item.id, item] as const)));
    const products = new Map(backup.products.map((product) => [product.id, product]));
    const purchaseRecords = (backup.priceRecords ?? []).filter((record) => record.source === 'purchase');
    expect(purchaseRecords.filter((record) => record.promotionFlag === true)).toHaveLength(3);
    expect(purchaseRecords.filter((record) => record.priceCondition === 'loyalty')).toHaveLength(1);
    for (const record of backup.priceRecords ?? []) {
      const product = products.get(record.productId);
      expect(product).toBeDefined();
      if (record.source === 'purchase') expect(items.get(record.id)?.unitPriceInCents).toBe(record.unitPriceInMinorUnits);
      expect(normalizeUnitPrice({
        unitPriceInMinorUnits: record.unitPriceInMinorUnits,
        measureUnit: product?.measureUnit ?? 'un',
        packageSize: product?.packageSize ?? null,
        packageUnit: product?.packageUnit ?? null,
      })).toEqual({ normalizedPriceInMinorUnits: record.normalizedPriceInMinorUnits, normalizedUnit: record.normalizedUnit });
    }
  });

  it('imports through the real import path, once', async () => {
    const { preview, result, importBackup, repos } = await importedDevice();
    expect(preview).toEqual(expect.objectContaining({
      totalPurchasesInBackup: 14,
      uniquePurchasesToImport: 14,
      newProductsCount: backup.products.length,
      newCategoriesCount: 7,
      newMarketsCount: 7,
      newShoppingListsCount: 4,
    }));
    expect(result).toEqual(expect.objectContaining({ purchasesImported: 14, marketsCreated: 7, shoppingListsCreated: 4 }));

    const records = await repos.priceRecordRepo.getAll();
    const itemCount = backup.purchases.reduce((sum, purchase) => sum + purchase.items.length, 0);
    expect(records).toHaveLength(itemCount + 14);
    expect(records.filter((record) => record.promotionFlag === true)).toHaveLength(3);

    const lists = await repos.shoppingListRepo.getAll();
    expect(lists.find((list) => list.id === 'demo-list-december')?.baseListId).toBe('demo-list-monthly');

    const again = await importBackup.execute(json);
    expect(again).toEqual(expect.objectContaining({ purchasesImported: 0, duplicatesIgnored: 14, marketsCreated: 0 }));
    expect(await repos.priceRecordRepo.getAll()).toHaveLength(records.length);
  });

  it('centres the comparison area on Morro Santana and leaves Gravataí and Goiânia out of the default radius', async () => {
    const { services } = await importedDevice();
    const area = await services.markets.getComparisonArea.execute({ sessionPosition: null });
    expect(area.reference?.source).toBe('recent_purchases');
    expect(area.reference?.point.latitude).toBeCloseTo(-30.05, 1);
    expect(area.reference?.point.longitude).toBeCloseTo(-51.14, 1);

    const overview = await services.markets.getMarketsOverview.execute('BRL', area);
    expect(overview.nearby.map((entry) => entry.market.id).sort()).toEqual([...PORTO_ALEGRE, 'demo-mkt-fair'].sort());
    expect(overview.elsewhere.map((entry) => entry.market.id).sort()).toEqual([...ELSEWHERE].sort());
    for (const id of PORTO_ALEGRE) expect(overview.nearby.find((entry) => entry.market.id === id)?.level).not.toBeNull();

    await services.markets.updateSettings.execute({ comparisonRadiusKm: null });
    const unlimited = await services.markets.getComparisonArea.execute({ sessionPosition: null });
    expect((await services.markets.getMarketsOverview.execute('BRL', unlimited)).elsewhere).toEqual([]);
  });

  it('points the monthly list to the wholesale store, ahead of the other nearby markets', async () => {
    const { services, repos } = await importedDevice();
    const area = await services.markets.getComparisonArea.execute({ sessionPosition: null });
    const list = (await repos.shoppingListRepo.getAll()).find((entry) => entry.id === 'demo-list-monthly');
    const items = (list?.items ?? []).map(({ productId, quantity }) => ({ productId, quantity }));
    const totals = await services.shoppingLists.compareListAcrossMarkets.execute(items, 'BRL', area);
    expect(totals.nearby[0]?.marketId).toBe('demo-mkt-bento');
    expect(totals.nearby.map((total) => total.marketId)).toEqual(expect.arrayContaining(PORTO_ALEGRE));
    expect(totals.elsewhere.map((total) => total.marketId).sort()).toEqual([...ELSEWHERE].sort());
  });

  it('ranks the wholesale store below the neighbourhood store', async () => {
    const { services } = await importedDevice();
    const model = await services.priceModels.get('BRL');
    expect(model.fit.markets()).toEqual(expect.arrayContaining(PORTO_ALEGRE));
    const level = (id: string) => model.fit.marketLevels.get(id) ?? 0;
    expect(level('demo-mkt-bento')).toBeLessThan(level('demo-mkt-protasio'));
    expect(level('demo-mkt-protasio')).toBeLessThan(level('demo-mkt-morro'));
  });
});
