import { FixedClock } from '../../src/core/date/AppClock';
import { createMarketRepositories, createMarketServices } from '../../src/app/bootstrap/createMarketServices';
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
import { DeletePurchaseItemUseCase, DeletePurchaseUseCase } from '../../src/modules/history/application/HistoryUseCases';
import { FinalizePurchaseUseCase } from '../../src/modules/purchases/application/FinalizePurchaseUseCase';
import { CurrencyConverter } from '../../src/modules/exchange/application/ExchangeRateUseCases';

async function setup() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const clock = new FixedClock('2026-12-05T12:00:00-03:00');
  const now = clock.now().toISOString();
  const wallets = new SqliteWalletRepository(driver);
  const cycles = new SqliteCycleRepository(driver);
  const categoryRepo = new SqliteCategoryRepository(driver);
  const productRepo = new SqliteProductRepository(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const plannedPurchaseRepo = new SqlitePlannedPurchaseRepository(driver);
  const repos = createMarketRepositories(driver);
  const services = createMarketServices({ driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo }, repos);
  await wallets.saveWallet({ id: 'default_wallet', name: 'Yur Market', defaultBudgetInCents: 120000, cycleStartDay: 10, currencyCode: 'BRL', createdAt: now, updatedAt: now });
  await categoryRepo.saveCategory({ id: 'cat', name: 'Mercearia', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'rice', name: 'Arroz', categoryId: 'cat', measureUnit: 'un', packageSize: 5, packageUnit: 'kg', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'banana', name: 'Banana', categoryId: 'cat', measureUnit: 'kg', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'gum', name: 'Chiclete', categoryId: 'cat', createdAt: now, updatedAt: now });
  const finalize = new FinalizePurchaseUseCase(
    driver, purchaseRepo, productRepo, cycles, wallets, clock, undefined, new CurrencyConverter(), plannedPurchaseRepo,
    {
      priceRecordRepository: repos.priceRecordRepo,
      shoppingListRepository: repos.shoppingListRepo,
      cartRepository: repos.cartRepo,
      listener: services.afterPurchaseFinalized,
    },
  );
  const cleanup = { priceRecordRepository: repos.priceRecordRepo, invalidator: services.priceModels };
  return { driver, clock, wallets, cycles, productRepo, purchaseRepo, plannedPurchaseRepo, repos, services, finalize, cleanup };
}

describe('FinalizePurchaseUseCase with lists, markets and prices', () => {
  it('records list, market, position, unplanned items and normalized prices, then completes the list and clears the cart', async () => {
    const { finalize, services, repos, purchaseRepo, plannedPurchaseRepo } = await setup();
    const market = await services.markets.createMarket.execute({ name: 'Mercadinho' });
    const list = await services.shoppingLists.createList.execute({ name: 'Mês', items: [{ productId: 'rice', quantity: 1 }, { productId: 'banana', quantity: 1 }] });
    await services.shoppingLists.useListForShopping.execute(list.id);
    await repos.cartRepo.saveItem({ productId: 'gum', quantity: 1, unitPriceInMinorUnits: 250, promotionFlag: null, priceCondition: null, updatedAt: 'x' });

    const purchase = await finalize.execute({
      shoppingListId: list.id,
      marketId: market.id,
      position: { latitude: -23.5, longitude: -46.6, accuracyMeters: 10, capturedAt: 'now' },
      items: [
        { productId: 'rice', quantity: 1, unitPriceInCents: 2590, promotionFlag: true },
        { productId: 'banana', quantity: 1.25, unitPriceInCents: 699 },
        { productId: 'gum', quantity: 1, unitPriceInCents: 250, priceCondition: 'multibuy' },
      ],
    });

    const saved = await purchaseRepo.getPurchaseById(purchase.id);
    expect(saved).toMatchObject({ shoppingListId: list.id, marketId: market.id, latitude: -23.5, longitude: -46.6 });
    expect(saved?.items.map((item) => [item.productId, item.isUnplanned])).toEqual([['rice', false], ['banana', false], ['gum', true]]);

    const records = await repos.priceRecordRepo.getByPurchaseId(purchase.id);
    const byProduct = new Map(records.map((record) => [record.productId, record]));
    expect(byProduct.get('rice')).toMatchObject({ marketId: market.id, normalizedPriceInMinorUnits: 518, normalizedUnit: 'kg', promotionFlag: true, source: 'purchase' });
    expect(byProduct.get('banana')).toMatchObject({ normalizedPriceInMinorUnits: 699, normalizedUnit: 'kg', quantity: 1.25 });
    expect(byProduct.get('gum')).toMatchObject({ priceCondition: 'multibuy', normalizedUnit: 'un' });

    expect(await services.shoppingLists.getList.execute(list.id)).toMatchObject({ status: 'completed', timesUsed: 1, lastUsedAt: expect.any(String) });
    expect(await repos.cartRepo.getItems()).toEqual([]);
    expect(await repos.cartRepo.getSession()).toBeNull();
    expect(await plannedPurchaseRepo.getAll()).toEqual([]);
    // The confirmed position teaches the market where it is.
    expect(await repos.marketRepo.getById(market.id)).toMatchObject({ latitude: -23.5, longitude: -46.6 });
  });

  it('leaves items unflagged without a list and remembers unanswered probable promotions for the V filter', async () => {
    const { finalize, services, repos } = await setup();
    const market = await services.markets.createMarket.execute({ name: 'Mercadinho' });

    const purchase = await finalize.execute({
      marketId: market.id,
      items: [{ productId: 'gum', quantity: 1, unitPriceInCents: 200, probablePromotionReferenceLog: Math.log(300) }],
    });

    expect(purchase.items[0]?.isUnplanned).toBeUndefined();
    const [record] = await repos.priceRecordRepo.getByPurchaseId(purchase.id);
    expect(record?.promotionFlag).toBeNull();
    const pending = JSON.parse(await repos.settingsRepo.get('promotion.probable') ?? '[]');
    expect(pending).toEqual([expect.objectContaining({ recordId: record?.id, productId: 'gum', marketId: market.id, referenceLogPrice: Math.log(300) })]);
  });

  it('keeps the purchase when the follow-up fails', async () => {
    const { driver, clock, wallets, cycles, productRepo, repos, purchaseRepo } = await setup();
    const failing = new FinalizePurchaseUseCase(
      driver, purchaseRepo, productRepo, cycles, wallets, clock,
      undefined,
      new CurrencyConverter(),
      undefined,
      { priceRecordRepository: repos.priceRecordRepo, listener: { onPurchaseFinalized: async () => { throw new Error('boom'); } } },
    );
    const purchase = await failing.execute({ items: [{ productId: 'gum', quantity: 1, unitPriceInCents: 200 }] });
    expect(await purchaseRepo.getPurchaseById(purchase.id)).not.toBeNull();
    expect(await repos.priceRecordRepo.getByPurchaseId(purchase.id)).toHaveLength(1);
  });

  it('deletes recorded prices with the purchase or the item, keeping shelf checks', async () => {
    const { finalize, services, repos, purchaseRepo, cleanup } = await setup();
    const market = await services.markets.createMarket.execute({ name: 'Mercadinho' });
    const first = await finalize.execute({ marketId: market.id, items: [{ productId: 'rice', quantity: 1, unitPriceInCents: 2590 }, { productId: 'gum', quantity: 1, unitPriceInCents: 250 }] });
    await services.markets.recordShelfPrice.execute({ productId: 'rice', marketId: market.id, unitPriceInMinorUnits: 2490, currencyCode: 'BRL' });

    await new DeletePurchaseItemUseCase(purchaseRepo, cleanup).execute(first.id, 'gum');
    expect((await repos.priceRecordRepo.getByPurchaseId(first.id)).map((record) => record.productId)).toEqual(['rice']);

    await new DeletePurchaseUseCase(purchaseRepo, cleanup).execute(first.id);
    const remaining = await repos.priceRecordRepo.getAll();
    expect(remaining).toEqual([expect.objectContaining({ source: 'shelf_check', productId: 'rice' })]);
  });
});
