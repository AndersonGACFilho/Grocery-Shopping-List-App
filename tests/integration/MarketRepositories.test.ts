import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqliteCategoryRepository, SqliteProductRepository, SqlitePurchaseRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import {
  SqliteMarketCorrectionRepository,
  SqliteMarketLookupQueueRepository,
  SqliteMarketRepository,
  SqlitePriceRecordRepository,
} from '../../src/infrastructure/database/repositories/SqliteMarketRepositories';
import { SqliteShoppingListRepository } from '../../src/infrastructure/database/repositories/SqliteShoppingListRepository';
import { SqliteCartRepository } from '../../src/infrastructure/database/repositories/SqliteCartRepository';
import { SqliteInflationIndexRepository } from '../../src/infrastructure/database/repositories/SqliteInflationIndexRepository';
import { SqliteSettingsRepository } from '../../src/infrastructure/database/repositories/SqliteSettingsRepository';
import { PriceRecord } from '../../src/core/domain/entities';

const record = (id: string, overrides: Partial<PriceRecord> = {}): PriceRecord => ({
  id, productId: 'rice', marketId: 'm1', purchaseId: 'p1', source: 'purchase', unitPriceInMinorUnits: 2590,
  currencyCode: 'BRL', quantity: 1, measureUnit: 'un', packageSize: 5, packageUnit: 'kg',
  normalizedPriceInMinorUnits: 518, normalizedUnit: 'kg', promotionFlag: null, priceCondition: null,
  recordedOn: '2026-11-10', createdAt: '2026-11-10T10:00:00Z', ...overrides,
});

describe('market, price, list, cart and IPCA repositories', () => {
  let driver: MemoryDatabaseDriver;

  beforeEach(async () => {
    driver = new MemoryDatabaseDriver();
    await runMigrations(driver);
  });

  it('stores markets and corrections', async () => {
    const markets = new SqliteMarketRepository(driver);
    await markets.save({ id: 'm1', name: 'Minimercado do prédio', latitude: -23.5, longitude: -46.6, osmId: null, createdAt: 'a', updatedAt: 'a' });
    await markets.save({ id: 'm2', name: 'Atacadão', latitude: null, longitude: null, osmId: 'node/1', createdAt: 'a', updatedAt: 'a' });
    expect((await markets.getAll()).map((market) => market.name)).toEqual(['Atacadão', 'Minimercado do prédio']);
    expect(await markets.getById('m2')).toMatchObject({ osmId: 'node/1', latitude: null });
    await markets.delete('m2');
    expect(await markets.getById('m2')).toBeNull();

    const corrections = new SqliteMarketCorrectionRepository(driver);
    await corrections.save({ id: 'c1', latitude: 1, longitude: 2, rejectedMarketId: 'm1', createdAt: '2026-01-01' });
    expect(await corrections.getAll()).toEqual([{ id: 'c1', latitude: 1, longitude: 2, rejectedMarketId: 'm1', createdAt: '2026-01-01' }]);
    await corrections.deleteByMarketId('m1');
    expect(await corrections.getAll()).toEqual([]);
  });

  it('stores price records and reassigns markets', async () => {
    const prices = new SqlitePriceRecordRepository(driver);
    await prices.saveMany([record('a'), record('b', { productId: 'beans', promotionFlag: true, priceCondition: 'loyalty' }), record('c', { purchaseId: 'p2', marketId: null, source: 'shelf_check' })]);
    expect(await prices.getByProductId('beans')).toEqual([record('b', { productId: 'beans', promotionFlag: true, priceCondition: 'loyalty' })]);
    await prices.updatePromotionFlag('a', false);
    expect((await prices.getByMarketId('m1')).map((price) => [price.id, price.promotionFlag])).toEqual([['a', false], ['b', true]]);

    await prices.assignMarketToPurchase('p2', 'm9');
    expect((await prices.getByPurchaseId('p2'))[0]?.marketId).toBe('m9');
    await prices.reassignMarket('m9', null);
    expect((await prices.getByPurchaseId('p2'))[0]?.marketId).toBeNull();

    await prices.deleteByPurchaseAndProduct('p1', 'beans');
    expect((await prices.getAll()).map((price) => price.id).sort()).toEqual(['a', 'c']);
    await prices.deleteByPurchaseId('p1');
    await prices.deleteByProductId('rice');
    expect(await prices.getAll()).toEqual([]);
  });

  it('round-trips the lookup queue with candidates', async () => {
    const queue = new SqliteMarketLookupQueueRepository(driver);
    const lookup = {
      id: 'l1', purchaseId: 'p1', latitude: -23.5, longitude: -46.6, accuracy: 20, status: 'candidates' as const,
      candidates: [{ osmId: 'node/1', name: 'Mercadinho', latitude: -23.5, longitude: -46.6, kind: 'convenience' }],
      attempts: 2, nextAttemptAt: '2026-12-01T00:00:00Z', createdAt: '2026-11-30T00:00:00Z',
    };
    await queue.save(lookup);
    expect(await queue.getById('l1')).toEqual(lookup);
    await queue.save({ ...lookup, id: 'l2', candidates: null, status: 'pending' });
    expect((await queue.getAll()).map((entry) => entry.id)).toEqual(['l1', 'l2']);
    await queue.delete('l1');
    expect((await queue.getAll()).map((entry) => entry.id)).toEqual(['l2']);
  });

  it('saves lists with ordered items and replaces items on save', async () => {
    const lists = new SqliteShoppingListRepository(driver);
    const list = {
      id: 'l1', name: 'Mês', status: 'draft' as const, baseListId: null, timesUsed: 0, lastUsedAt: null, createdAt: 'a', updatedAt: 'b',
      items: [
        { id: 'i2', listId: 'l1', productId: 'beans', quantity: 1, position: 1, createdAt: 'a' },
        { id: 'i1', listId: 'l1', productId: 'rice', quantity: 2, position: 0, createdAt: 'a' },
      ],
    };
    await lists.save(list);
    expect((await lists.getById('l1'))?.items.map((item) => item.productId)).toEqual(['rice', 'beans']);
    await lists.save({ ...list, items: [list.items[1]!] });
    expect((await lists.getAll())[0]?.items.map((item) => item.productId)).toEqual(['rice']);
    await lists.delete('l1');
    expect(await lists.getAll()).toEqual([]);
  });

  it('persists the cart and its session until cleared', async () => {
    const cart = new SqliteCartRepository(driver);
    await cart.saveItem({ productId: 'rice', quantity: 2, unitPriceInMinorUnits: 2590, promotionFlag: true, priceCondition: null, updatedAt: '1' });
    await cart.saveItem({ productId: 'rice', quantity: 3, unitPriceInMinorUnits: 2590, promotionFlag: true, priceCondition: null, updatedAt: '2' });
    await cart.saveSession({
      shoppingListId: 'l1', marketId: null, position: { latitude: -23.5, longitude: -46.6, accuracyMeters: 12, capturedAt: 't' },
      purchaseDate: null, currencyCode: 'BRL', lookupId: null, startedAt: 's',
    });
    expect(await cart.getItems()).toEqual([{ productId: 'rice', quantity: 3, unitPriceInMinorUnits: 2590, promotionFlag: true, priceCondition: null, updatedAt: '2' }]);
    expect((await cart.getSession())?.position).toEqual({ latitude: -23.5, longitude: -46.6, accuracyMeters: 12, capturedAt: 't' });
    await cart.removeItem('rice');
    expect(await cart.getItems()).toEqual([]);
    await cart.clear();
    expect(await cart.getSession()).toBeNull();
  });

  it('caches IPCA rates and classification nodes', async () => {
    const ipca = new SqliteInflationIndexRepository(driver);
    await ipca.saveRates([
      { tableId: '7060', region: 'BR', categoryId: '7171', month: '2026-01', ratePercent: 0.45 },
      { tableId: '7060', region: 'BR', categoryId: '7171', month: '2026-01', ratePercent: 0.5 },
      { tableId: '7062', region: 'BR', categoryId: '7171', month: '2026-02', ratePercent: -0.1 },
    ], 'f1');
    expect(await ipca.getRates()).toEqual([
      { tableId: '7060', region: 'BR', categoryId: '7171', month: '2026-01', ratePercent: 0.5 },
      { tableId: '7062', region: 'BR', categoryId: '7171', month: '2026-02', ratePercent: -0.1 },
    ]);
    await ipca.replaceNodes([{ id: '7193', code: '1103003', name: 'Tomate', level: 'subitem', parentCode: '1103' }], '2026-12-01');
    await ipca.replaceNodes([{ id: '7171', code: '11', name: 'Alimentação no domicílio', level: 'subgroup', parentCode: '1' }], '2026-12-02');
    expect((await ipca.getNodes()).map((node) => node.id)).toEqual(['7171']);
    expect(await ipca.getNodesFetchedAt()).toBe('2026-12-02');
  });

  it('stores settings', async () => {
    const settings = new SqliteSettingsRepository(driver);
    expect(await settings.get('markets.radius')).toBeNull();
    await settings.set('markets.radius', '150');
    expect(await settings.get('markets.radius')).toBe('150');
    await settings.remove('markets.radius');
    expect(await settings.get('markets.radius')).toBeNull();
  });

  it('round-trips the new product, category, purchase and item columns', async () => {
    await new SqliteCategoryRepository(driver).saveCategory({ id: 'c', name: 'Limpeza', ipcaCategoryId: '7611', createdAt: 'a', updatedAt: 'a' });
    expect(await new SqliteCategoryRepository(driver).getCategoryById('c')).toMatchObject({ ipcaCategoryId: '7611' });
    const products = new SqliteProductRepository(driver);
    await products.saveProduct({ id: 'p', name: 'Café', categoryId: 'c', measureUnit: 'un', packageSize: 500, packageUnit: 'g', ipcaCategoryId: '7400', createdAt: 'a', updatedAt: 'a' });
    expect(await products.getProductById('p')).toMatchObject({ measureUnit: 'un', packageSize: 500, packageUnit: 'g', ipcaCategoryId: '7400' });

    const purchases = new SqlitePurchaseRepository(driver);
    await purchases.savePurchaseWithItems({
      id: 'pu', cycleId: 'cy', purchaseDate: '2026-11-10', purchaseTime: '10:00:00', totalInCents: 100, createdAt: 'a',
      shoppingListId: 'l1', marketId: 'm1', latitude: -23.5, longitude: -46.6,
      items: [{ id: 'it', purchaseId: 'pu', productId: 'p', quantity: 1, unitPriceInCents: 100, totalInCents: 100, isUnplanned: true }],
    });
    const saved = await purchases.getPurchaseById('pu');
    expect(saved).toMatchObject({ shoppingListId: 'l1', marketId: 'm1', latitude: -23.5, longitude: -46.6 });
    expect(saved?.items[0]?.isUnplanned).toBe(true);
    await purchases.updatePurchaseMarket('pu', 'm2');
    expect((await purchases.getAllPurchases())[0]?.marketId).toBe('m2');
  });
});
