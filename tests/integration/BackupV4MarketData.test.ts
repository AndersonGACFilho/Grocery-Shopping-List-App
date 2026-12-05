import { FixedClock } from '../../src/core/date/AppClock';
import { PriceRecord, PurchaseWithItems } from '../../src/core/domain/entities';
import { JsonBackupExporter } from '../../src/infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../src/infrastructure/backup/JsonBackupImporter';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import {
  SqliteCategoryRepository,
  SqliteCycleRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
  SqliteWalletRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { createMarketRepositories } from '../../src/app/bootstrap/createMarketServices';
import {
  ExecuteImportUseCase,
  ExportBackupJsonUseCase,
  PreviewImportUseCase,
} from '../../src/modules/importExport/application/ImportExportUseCases';

const PURCHASE_ID = '6f1c2b8e-7a4d-4c1e-9b2a-3d5e6f7a8b9c';
const clock = new FixedClock('2026-12-05T12:00:00Z');

async function device() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const core = {
    categoryRepo: new SqliteCategoryRepository(driver),
    productRepo: new SqliteProductRepository(driver),
    purchaseRepo: new SqlitePurchaseRepository(driver),
    cycleRepo: new SqliteCycleRepository(driver),
    walletRepo: new SqliteWalletRepository(driver),
  };
  const repos = createMarketRepositories(driver);
  const store = { markets: repos.marketRepo, shoppingLists: repos.shoppingListRepo, priceRecords: repos.priceRecordRepo };
  const importer = new JsonBackupImporter();
  const invalidate = jest.fn();
  return {
    ...core,
    repos,
    invalidate,
    exportBackup: new ExportBackupJsonUseCase(new JsonBackupExporter(), core.categoryRepo, core.productRepo, core.purchaseRepo, clock, core.walletRepo, store),
    preview: new PreviewImportUseCase(importer, core.categoryRepo, core.productRepo, core.purchaseRepo, core.walletRepo, store),
    importBackup: new ExecuteImportUseCase(driver, importer, core.categoryRepo, core.productRepo, core.purchaseRepo, core.cycleRepo, core.walletRepo, clock, store, { invalidate }),
  };
}

const purchase: PurchaseWithItems = {
  id: PURCHASE_ID,
  cycleId: 'cycle_2026-11-10_2026-12-09',
  purchaseDate: '2026-11-20',
  purchaseTime: '10:00:00',
  totalInCents: 2500,
  currencyCode: 'BRL',
  shoppingListId: 'list-1',
  marketId: 'market-1',
  latitude: -30.03,
  longitude: -51.23,
  createdAt: '2026-11-20T10:00:00Z',
  items: [
    { id: 'item-rice', purchaseId: PURCHASE_ID, productId: 'rice', quantity: 1, unitPriceInCents: 2000, totalInCents: 2000 },
    { id: 'item-salt', purchaseId: PURCHASE_ID, productId: 'salt', quantity: 1, unitPriceInCents: 500, totalInCents: 500, isUnplanned: true },
  ],
};

const shelfCheck: PriceRecord = {
  id: 'shelf-1', productId: 'rice', marketId: 'market-2', purchaseId: null, source: 'shelf_check', unitPriceInMinorUnits: 2200,
  currencyCode: 'BRL', quantity: 1, measureUnit: 'un', packageSize: 5, packageUnit: 'kg', normalizedPriceInMinorUnits: 440,
  normalizedUnit: 'kg', promotionFlag: false, priceCondition: null, recordedOn: '2026-11-25', createdAt: '2026-11-25T10:00:00Z',
};

async function seedDeviceA() {
  const a = await device();
  await a.categoryRepo.saveCategory({ id: 'cat', name: 'Mercearia', ipcaCategoryId: '7170', createdAt: 'a', updatedAt: 'a' });
  await a.productRepo.saveProducts([
    { id: 'rice', name: 'Arroz 5 kg', categoryId: 'cat', measureUnit: 'un', packageSize: 5, packageUnit: 'kg', ipcaCategoryId: '7172', createdAt: 'a', updatedAt: 'a' },
    { id: 'salt', name: 'Sal', categoryId: 'cat', createdAt: 'a', updatedAt: 'a' },
  ]);
  await a.repos.marketRepo.save({ id: 'market-1', name: 'Minimercado do prédio', latitude: -30.03, longitude: -51.23, osmId: null, createdAt: 'a', updatedAt: 'a' });
  await a.repos.marketRepo.save({ id: 'market-2', name: 'Atacado', latitude: null, longitude: null, osmId: 'node/42', createdAt: 'a', updatedAt: 'a' });
  await a.repos.shoppingListRepo.save({
    id: 'list-1', name: 'Mês', status: 'shopping', baseListId: null, timesUsed: 3, lastUsedAt: '2026-11-20T10:00:00Z', createdAt: 'a', updatedAt: 'a',
    items: [{ id: 'li-1', listId: 'list-1', productId: 'rice', quantity: 2, position: 0, createdAt: 'a' }],
  });
  await a.purchaseRepo.savePurchasesWithItems([purchase]);
  const [rice, salt] = purchase.items;
  await a.repos.priceRecordRepo.saveMany([
    { ...shelfCheck, id: rice!.id, marketId: 'market-1', purchaseId: PURCHASE_ID, source: 'purchase', unitPriceInMinorUnits: 2000, normalizedPriceInMinorUnits: 400, recordedOn: '2026-11-20', promotionFlag: true },
    { ...shelfCheck, id: salt!.id, productId: 'salt', marketId: 'market-1', purchaseId: PURCHASE_ID, source: 'purchase', unitPriceInMinorUnits: 500, packageSize: null, packageUnit: null, normalizedPriceInMinorUnits: 500, normalizedUnit: 'un', recordedOn: '2026-11-20' },
    shelfCheck,
  ]);
  return a;
}

describe('backup v4: markets, shopping lists and price history', () => {
  it('moves markets, lists, prices and purchase links to another device, idempotently', async () => {
    const a = await seedDeviceA();
    const { jsonString, data } = await a.exportBackup.execute('device-A');
    expect(data.schemaVersion).toBe(4);
    expect(data.markets).toHaveLength(2);
    expect(data.priceRecords).toHaveLength(3);

    const b = await device();
    // Device B already knows the wholesale store from OpenStreetMap.
    await b.repos.marketRepo.save({ id: 'b-atacado', name: 'Atacadão', latitude: null, longitude: null, osmId: 'node/42', createdAt: 'b', updatedAt: 'b' });

    const preview = await b.preview.execute(jsonString);
    expect(preview).toMatchObject({ uniquePurchasesToImport: 1, newMarketsCount: 1, newShoppingListsCount: 1, newPriceRecordsCount: 3 });

    const result = await b.importBackup.execute(jsonString);
    expect(result).toMatchObject({ purchasesImported: 1, marketsCreated: 1, shoppingListsCreated: 1, priceRecordsImported: 3 });
    expect(b.invalidate).toHaveBeenCalledTimes(1);

    const markets = await b.repos.marketRepo.getAll();
    expect(markets.map((m) => m.id).sort()).toEqual(['b-atacado', 'market-1']);

    const [imported] = await b.purchaseRepo.getAllPurchases();
    expect(imported).toMatchObject({ marketId: 'market-1', shoppingListId: 'list-1', latitude: -30.03, longitude: -51.23 });
    expect(imported?.items.find((item) => item.productId === 'salt')?.isUnplanned).toBe(true);

    const [rice] = (await b.productRepo.getAllProducts()).filter((p) => p.id === 'rice');
    expect(rice).toMatchObject({ packageSize: 5, packageUnit: 'kg', ipcaCategoryId: '7172' });
    expect((await b.categoryRepo.getAllCategories()).find((c) => c.id === 'cat')?.ipcaCategoryId).toBe('7170');

    const lists = await b.repos.shoppingListRepo.getAll();
    expect(lists).toHaveLength(1);
    expect(lists[0]).toMatchObject({ id: 'list-1', status: 'draft', timesUsed: 3 });
    expect(lists[0]?.items.map((item) => [item.productId, item.quantity])).toEqual([['rice', 2]]);

    const records = await b.repos.priceRecordRepo.getAll();
    expect(records.find((r) => r.id === 'shelf-1')?.marketId).toBe('b-atacado');
    expect(records.find((r) => r.id === 'item-rice')).toMatchObject({ marketId: 'market-1', promotionFlag: true, normalizedUnit: 'kg' });

    const again = await b.importBackup.execute(jsonString);
    expect(again).toMatchObject({ purchasesImported: 0, marketsCreated: 0, shoppingListsCreated: 0, priceRecordsImported: 0 });
    expect(await b.repos.priceRecordRepo.getAll()).toHaveLength(3);
    expect(b.invalidate).toHaveBeenCalledTimes(1);
  });

  it('derives the price history of purchases from older backups', async () => {
    const a = await seedDeviceA();
    const { data } = await a.exportBackup.execute('device-A');
    const { markets: _m, shoppingLists: _l, priceRecords: _p, ...rest } = data;
    const v3 = JSON.stringify({
      ...rest,
      schemaVersion: 3,
      purchases: rest.purchases.map(({ marketId: _market, shoppingListId: _list, latitude: _lat, longitude: _lon, ...p }) => p),
    });

    const b = await device();
    const result = await b.importBackup.execute(v3);
    expect(result).toMatchObject({ purchasesImported: 1, marketsCreated: 0, shoppingListsCreated: 0, priceRecordsImported: 2 });
    const records = await b.repos.priceRecordRepo.getAll();
    expect(records.map((r) => [r.id, r.marketId, r.normalizedPriceInMinorUnits]).sort()).toEqual([
      ['item-rice', null, 400],
      ['item-salt', null, 500],
    ]);

    // Importing the v4 backup afterwards adds what v3 lacked without duplicating prices.
    const v4 = await a.exportBackup.execute('device-A');
    const later = await b.importBackup.execute(v4.jsonString);
    expect(later).toMatchObject({ purchasesImported: 0, marketsCreated: 2, priceRecordsImported: 1 });
    expect(await b.repos.priceRecordRepo.getAll()).toHaveLength(3);
  });
});
