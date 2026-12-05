import { FixedClock } from '../../src/core/date/AppClock';
import { GeoFix, GeoPoint, OsmPlace } from '../../src/core/domain/entities';
import { PlacesProvider, PlacesProviderError } from '../../src/core/domain/Places';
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
import { CurrencyConverter } from '../../src/modules/exchange/application/ExchangeRateUseCases';
import { createCartServices } from '../../src/modules/purchases/application/CartUseCases';
import { FinalizePurchaseUseCase } from '../../src/modules/purchases/application/FinalizePurchaseUseCase';

const STORE: OsmPlace = { osmId: 'node/42', name: 'Mercado da Esquina', latitude: -23.5501, longitude: -46.6331, kind: 'supermarket' };
const FIX: GeoFix = { latitude: -23.55012, longitude: -46.63318, accuracyMeters: 20, capturedAt: '2026-12-05T15:00:00.000Z' };

class FakePlaces implements PlacesProvider {
  online = false;
  readonly calls: Array<{ center: GeoPoint; radius: number }> = [];

  async findNearbyShops(center: GeoPoint, radius: number): Promise<OsmPlace[]> {
    this.calls.push({ center, radius });
    if (!this.online) throw new PlacesProviderError('offline');
    return [STORE];
  }
}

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
  const places = new FakePlaces();
  const services = createMarketServices({ driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo }, repos, { placesProvider: places });
  const cart = createCartServices(repos.cartRepo, productRepo, clock, [services.markets.discardSessionLookup]);
  await wallets.saveWallet({ id: 'default_wallet', name: 'Yur Market', defaultBudgetInCents: 120000, cycleStartDay: 10, currencyCode: 'BRL', createdAt: now, updatedAt: now });
  await categoryRepo.saveCategory({ id: 'cat', name: 'Mercearia', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'rice', name: 'Arroz', categoryId: 'cat', createdAt: now, updatedAt: now });
  await services.markets.updateSettings.execute({ osmConsent: true });
  const finalize = new FinalizePurchaseUseCase(
    driver, purchaseRepo, productRepo, cycles, wallets, clock, undefined, new CurrencyConverter(), plannedPurchaseRepo,
    { priceRecordRepository: repos.priceRecordRepo, cartRepository: repos.cartRepo, marketLookupRepository: repos.marketLookupQueueRepo },
  );
  /** A purchase made offline: its lookup was queued during the session. */
  const buyOffline = async (marketId: string | null = null) => {
    const { lookupId } = await services.markets.findSessionPlaces.execute(FIX, null);
    await cart.updateSession.execute({ position: FIX, lookupId });
    const purchase = await finalize.execute({ items: [{ productId: 'rice', quantity: 1, unitPriceInCents: 2500 }], position: FIX, lookupId, marketId });
    return { purchase, lookupId: lookupId as string };
  };
  return { clock, repos, services, places, cart, purchaseRepo, buyOffline };
}

describe('Market lookup queue', () => {
  it('needs consent before sending a position online', async () => {
    const { services, places, repos } = await setup();
    await services.markets.updateSettings.execute({ osmConsent: false });

    expect(await services.markets.findSessionPlaces.execute(FIX, null)).toEqual({ places: [], lookupId: null });
    expect(places.calls).toEqual([]);
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
  });

  it('sends a coarsened position and drops the queued lookup once online', async () => {
    const { services, places, repos } = await setup();
    const offline = await services.markets.findSessionPlaces.execute(FIX, null);
    expect(offline.lookupId).not.toBeNull();

    places.online = true;
    const online = await services.markets.findSessionPlaces.execute(FIX, offline.lookupId);

    expect(online).toEqual({ places: [STORE], lookupId: null });
    const sent = places.calls[1]?.center;
    expect(sent).not.toEqual({ latitude: FIX.latitude, longitude: FIX.longitude });
    expect(Math.abs((sent?.latitude ?? 0) - FIX.latitude)).toBeLessThan(0.0005);
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
  });

  it('keeps the better of two offline readings', async () => {
    const { services, repos } = await setup();
    const { lookupId } = await services.markets.findSessionPlaces.execute({ ...FIX, accuracyMeters: 80 }, null);
    await services.markets.findSessionPlaces.execute({ ...FIX, latitude: -23.6, accuracyMeters: 300 }, lookupId);
    await services.markets.findSessionPlaces.execute({ ...FIX, accuracyMeters: 10 }, lookupId);

    expect(await repos.marketLookupQueueRepo.getById(lookupId as string)).toMatchObject({ latitude: FIX.latitude, accuracy: 10 });
  });

  it('links the lookup to the purchase, finds shops later and lets the user confirm one', async () => {
    const { services, places, repos, purchaseRepo, buyOffline, clock } = await setup();
    const { purchase, lookupId } = await buyOffline();
    expect(await repos.marketLookupQueueRepo.getById(lookupId)).toMatchObject({ purchaseId: purchase.id, status: 'pending' });

    expect(await services.markets.processLookupQueue.execute()).toEqual({ found: 0, stoppedOffline: true });
    expect(await repos.marketLookupQueueRepo.getById(lookupId)).toMatchObject({ attempts: 1, nextAttemptAt: '2026-12-05T15:05:00.000Z' });

    places.online = true;
    expect((await services.markets.processLookupQueue.execute()).found).toBe(0);
    clock.advanceDays(10 / 1440);
    expect((await services.markets.processLookupQueue.execute()).found).toBe(1);

    const [question] = await services.markets.getMarketQuestions.execute();
    expect(question).toMatchObject({ lookupId, manual: false, purchase: { id: purchase.id } });
    expect(question?.ranking.candidates[0]).toMatchObject({ source: 'osm', osmId: 'node/42' });
    expect(question?.ranking.positionUsed).toBe(true);

    await services.markets.answerMarketQuestion.execute(lookupId, { kind: 'osm', osmId: STORE.osmId });

    const [market] = await repos.marketRepo.getAll();
    expect(market).toMatchObject({ name: 'Mercado da Esquina', osmId: 'node/42' });
    expect((await purchaseRepo.getPurchaseById(purchase.id))?.marketId).toBe(market?.id);
    expect((await repos.priceRecordRepo.getAll()).every((record) => record.marketId === market?.id)).toBe(true);
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
    expect(await services.markets.getMarketQuestions.execute()).toEqual([]);
  });

  it('never replaces a market picked by hand', async () => {
    const { services, repos, buyOffline } = await setup();
    const market = await services.markets.createMarket.execute({ name: 'Minimercado do prédio' });
    const { lookupId } = await buyOffline(market.id);
    expect(await repos.marketLookupQueueRepo.getById(lookupId)).toBeNull();

    const second = await buyOffline();
    await services.markets.confirmPurchaseMarket.execute({ purchaseId: second.purchase.id, marketId: market.id });
    await services.markets.processLookupQueue.execute();
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
  });

  it('asks by hand after 14 days without a connection, until answered or dismissed', async () => {
    const { services, repos, clock, buyOffline } = await setup();
    const { lookupId } = await buyOffline();
    clock.advanceDays(14);
    await services.markets.processLookupQueue.execute();

    const [question] = await services.markets.getMarketQuestions.execute();
    expect(question).toMatchObject({ lookupId, manual: true });
    expect(question?.ranking.candidates.some((candidate) => candidate.source === 'osm')).toBe(false);

    await services.markets.answerMarketQuestion.execute(lookupId, { kind: 'dismiss' });
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
  });

  it('discards the lookup of a purchase that was never finished', async () => {
    const { services, repos, cart, clock } = await setup();
    const { lookupId } = await services.markets.findSessionPlaces.execute(FIX, null);
    await cart.updateSession.execute({ lookupId });
    await cart.clear.execute();
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);

    await services.markets.findSessionPlaces.execute(FIX, null);
    clock.advanceDays(2);
    await services.markets.processLookupQueue.execute();
    expect(await repos.marketLookupQueueRepo.getAll()).toEqual([]);
  });
});
