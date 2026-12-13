import { FixedClock } from '../../src/core/date/AppClock';
import { Product } from '../../src/core/domain/entities';
import { createMarketRepositories, createMarketServices } from '../../src/app/bootstrap/createMarketServices';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqlitePlannedPurchaseRepository } from '../../src/infrastructure/database/repositories/SqlitePlannedPurchaseRepository';
import {
  SqliteCategoryRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { createCartServices } from '../../src/modules/purchases/application/CartUseCases';
import { usePurchaseDraftStore } from '../../src/modules/purchases/presentation/usePurchaseDraftStore';

async function setup() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const clock = new FixedClock('2026-12-05T12:00:00-03:00');
  const now = clock.now().toISOString();
  const categoryRepo = new SqliteCategoryRepository(driver);
  const productRepo = new SqliteProductRepository(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const plannedPurchaseRepo = new SqlitePlannedPurchaseRepository(driver);
  const repos = createMarketRepositories(driver);
  const services = createMarketServices({ driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo }, repos);
  const cart = createCartServices(repos.cartRepo, productRepo, clock, [services.shoppingLists.stopUsingList, services.markets.discardSessionLookup]);
  await categoryRepo.saveCategory({ id: 'cat', name: 'Mercearia', createdAt: now, updatedAt: now });
  const rice: Product = { id: 'rice', name: 'Arroz', categoryId: 'cat', lastPriceInCents: 2490, createdAt: now, updatedAt: now };
  const beans: Product = { id: 'beans', name: 'Feijão', categoryId: 'cat', lastPriceInCents: 890, createdAt: now, updatedAt: now };
  await productRepo.saveProduct(rice);
  await productRepo.saveProduct(beans);
  return { repos, services, cart, productRepo, rice, beans };
}

/** What a fresh app start sees: an empty in-memory draft. */
function simulateRestart() {
  usePurchaseDraftStore.setState({ items: new Map(), purchaseDate: null, currentCurrency: 'BRL', restoredItemCount: 0 });
}

describe('Persistent cart', () => {
  afterEach(() => {
    usePurchaseDraftStore.getState().clearDraft();
  });

  it('starts a session with the first item and drops items whose product was deleted', async () => {
    const { cart, repos, productRepo } = await setup();
    await cart.saveItem.execute({ productId: 'rice', quantity: 2, unitPriceInMinorUnits: 2490, promotionFlag: true, priceCondition: null });
    await cart.saveItem.execute({ productId: 'beans', quantity: 1, unitPriceInMinorUnits: 890, promotionFlag: null, priceCondition: 'loyalty' });
    await productRepo.deleteProduct('beans');

    const restored = await cart.restore.execute();

    expect(restored.session).toMatchObject({ shoppingListId: null, startedAt: '2026-12-05T15:00:00.000Z' });
    expect(restored.items).toHaveLength(1);
    expect(restored.items[0]).toMatchObject({ productId: 'rice', quantity: 2, promotionFlag: true, product: { name: 'Arroz' } });
    expect(await repos.cartRepo.getItems()).toHaveLength(1);
  });

  it('merges session changes and, when cleared, detaches the list in use', async () => {
    const { cart, services, repos } = await setup();
    const list = await services.shoppingLists.createList.execute({ name: 'Mês', items: [{ productId: 'rice', quantity: 1 }] });
    await services.shoppingLists.useListForShopping.execute(list.id);

    const session = await cart.updateSession.execute({ purchaseDate: '2026-12-04' });
    expect(session).toMatchObject({ shoppingListId: list.id, purchaseDate: '2026-12-04' });

    await cart.clear.execute();
    expect(await repos.cartRepo.getSession()).toBeNull();
    expect((await repos.shoppingListRepo.getById(list.id))?.status).toBe('draft');
  });

  it('brings back items, date, currency and list after the app restarts', async () => {
    const { cart, services, rice, beans } = await setup();
    const list = await services.shoppingLists.createList.execute({ name: 'Mês', items: [{ productId: 'rice', quantity: 1 }] });
    await services.shoppingLists.useListForShopping.execute(list.id);
    const store = usePurchaseDraftStore.getState();
    await store.restore(cart);
    expect(usePurchaseDraftStore.getState().session.shoppingListId).toBe(list.id);

    store.toggleProduct(rice);
    store.setQuantity('rice', 1.5);
    store.toggleProduct(beans);
    store.toggleProduct(beans);
    store.setPurchaseDate('2026-12-04');
    store.setCurrentCurrency('USD');
    store.setUnitPrice('rice', 500);
    await usePurchaseDraftStore.getState().whenSaved();

    simulateRestart();
    await usePurchaseDraftStore.getState().restore(cart);

    const state = usePurchaseDraftStore.getState();
    expect([...state.items.keys()]).toEqual(['rice']);
    expect(state.items.get('rice')).toMatchObject({ productName: 'Arroz', quantity: 1.5, unitPriceInCents: 500, itemTotalInCents: 750 });
    expect(state).toMatchObject({ purchaseDate: '2026-12-04', currentCurrency: 'USD', restoredItemCount: 1 });
    expect(state.session.shoppingListId).toBe(list.id);
  });

  it('keeps the default date and currency when nothing was in the cart', async () => {
    const { cart } = await setup();
    await cart.updateSession.execute({ purchaseDate: '2026-11-01', currencyCode: 'EUR' });

    simulateRestart();
    await usePurchaseDraftStore.getState().restore(cart);

    expect(usePurchaseDraftStore.getState()).toMatchObject({ purchaseDate: null, currentCurrency: 'BRL', restoredItemCount: 0 });
  });

  it('clearing the draft empties the saved cart', async () => {
    const { cart, repos, rice } = await setup();
    const store = usePurchaseDraftStore.getState();
    await store.restore(cart);
    store.toggleProduct(rice);
    store.clearDraft();
    await usePurchaseDraftStore.getState().whenSaved();

    expect(await repos.cartRepo.getItems()).toEqual([]);
    expect(await repos.cartRepo.getSession()).toBeNull();
  });
});
