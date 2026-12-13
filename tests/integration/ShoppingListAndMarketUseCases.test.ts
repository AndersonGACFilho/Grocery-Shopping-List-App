import { FixedClock } from '../../src/core/date/AppClock';
import { monthFromIndex, monthIndex } from '../../src/core/date/LocalDate';
import { PriceRecord, Product } from '../../src/core/domain/entities';
import { UNRESTRICTED_AREA } from '../../src/core/domain/MarketProximity';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqlitePlannedPurchaseRepository } from '../../src/infrastructure/database/repositories/SqlitePlannedPurchaseRepository';
import {
  SqliteCategoryRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { createMarketRepositories, createMarketServices } from '../../src/app/bootstrap/createMarketServices';
import { IPCA_NODES } from '../unit/pricing/fixtures';

const TODAY = '2026-12-05';

async function setup() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const clock = new FixedClock(`${TODAY}T12:00:00-03:00`);
  const productRepo = new SqliteProductRepository(driver);
  const categoryRepo = new SqliteCategoryRepository(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const plannedPurchaseRepo = new SqlitePlannedPurchaseRepository(driver);
  const repos = createMarketRepositories(driver);
  const services = createMarketServices({ driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo }, repos);
  await categoryRepo.saveCategory({ id: 'cat', name: 'Mercearia', createdAt: 'a', updatedAt: 'a' });
  return { driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo, repos, services };
}

const product = (id: string, overrides: Partial<Product> = {}): Product => ({
  id, name: id, categoryId: 'cat', measureUnit: 'un', createdAt: 'a', updatedAt: 'a', ...overrides,
});

let counter = 0;
const shelf = (productId: string, marketId: string, recordedOn: string, price: number, overrides: Partial<PriceRecord> = {}): PriceRecord => {
  counter += 1;
  return {
    id: `rec-${counter}`, productId, marketId, purchaseId: null, source: 'shelf_check', unitPriceInMinorUnits: price, currencyCode: 'BRL',
    quantity: 1, measureUnit: 'un', packageSize: null, packageUnit: null, normalizedPriceInMinorUnits: price, normalizedUnit: 'un',
    promotionFlag: null, priceCondition: null, recordedOn, createdAt: `${recordedOn}T10:00:00Z`, ...overrides,
  };
};

/** Market B is 10% more expensive than A on six shared products, one visit a month alternating. */
function twoMarketHistory(): PriceRecord[] {
  const base = [1000, 2000, 500, 800, 1500, 3000];
  const records: PriceRecord[] = [];
  for (let offset = 11; offset >= 1; offset -= 1) {
    const month = monthFromIndex(monthIndex(TODAY) - offset);
    const marketId = offset % 2 === 0 ? 'A' : 'B';
    base.forEach((price, index) => {
      const noise = 1 + 0.01 * (((index + offset) % 3) - 1);
      records.push(shelf(`p${index}`, marketId, `${month}-10`, Math.round(price * (marketId === 'B' ? 1.1 : 1) * noise)));
    });
  }
  return records;
}

describe('shopping list use cases', () => {
  it('creates, edits, duplicates and deletes lists, merging repeated products', async () => {
    const { services } = await setup();
    const lists = services.shoppingLists;
    const list = await lists.createList.execute({ name: '  Mês  ', items: [{ productId: 'rice', quantity: 1 }, { productId: 'beans', quantity: 2 }, { productId: 'rice', quantity: 3 }] });
    expect(list.name).toBe('Mês');
    expect(list.items.map((item) => [item.productId, item.quantity, item.position])).toEqual([['rice', 3, 0], ['beans', 2, 1]]);

    await expect(lists.createList.execute({ name: '   ' })).rejects.toThrow('name');
    await expect(lists.updateList.execute({ id: list.id, items: [{ productId: 'rice', quantity: 0 }] })).rejects.toThrow('Quantity');

    const copy = await lists.duplicateList.execute(list.id, 'Mês (cópia)');
    expect(copy).toMatchObject({ baseListId: list.id, status: 'draft', timesUsed: 0 });
    expect(copy.items.map((item) => item.productId)).toEqual(['rice', 'beans']);

    await lists.updateList.execute({ id: copy.id, name: 'Festa', items: [{ productId: 'coke', quantity: 6 }] });
    expect((await lists.getList.execute(copy.id))?.items.map((item) => item.productId)).toEqual(['coke']);

    await lists.deleteList.execute(copy.id);
    expect((await lists.getLists.execute()).map((item) => item.id)).toEqual([list.id]);
  });

  it('uses a list for shopping: plans its items, keeps explicit edits and attaches it to the cart session', async () => {
    const { services, plannedPurchaseRepo, repos } = await setup();
    const lists = services.shoppingLists;
    await plannedPurchaseRepo.save({ productId: 'rice', quantity: 5, unitPriceInCents: 2590, currencyCode: 'BRL', quantityWasExplicitlyEdited: true, priceWasExplicitlyEdited: true, updatedAt: 'x' });
    const list = await lists.createList.execute({ name: 'Mês', items: [{ productId: 'rice', quantity: 1 }, { productId: 'beans', quantity: 2 }] });

    const shopping = await lists.useListForShopping.execute(list.id);

    expect(shopping.status).toBe('shopping');
    const planned = new Map((await plannedPurchaseRepo.getAll()).map((item) => [item.productId, item]));
    expect(planned.get('rice')?.quantity).toBe(5);
    expect(planned.get('beans')).toMatchObject({ quantity: 2, quantityWasExplicitlyEdited: false, unitPriceInCents: null });
    expect((await repos.cartRepo.getSession())?.shoppingListId).toBe(list.id);

    await lists.stopUsingList.execute();
    expect((await repos.cartRepo.getSession())?.shoppingListId).toBeNull();
    expect((await lists.getList.execute(list.id))?.status).toBe('draft');
  });

  it('saves the cart and a past purchase as lists and recommends frequent items', async () => {
    const { services, repos, purchaseRepo } = await setup();
    await repos.cartRepo.saveItem({ productId: 'milk', quantity: 12, unitPriceInMinorUnits: 499, promotionFlag: null, priceCondition: null, updatedAt: 'x' });
    expect((await services.shoppingLists.saveCartAsList.execute('Leite')).items).toEqual([expect.objectContaining({ productId: 'milk', quantity: 12 })]);

    for (const [index, date] of ['2026-09-10', '2026-10-10', '2026-11-10'].entries()) {
      await purchaseRepo.savePurchaseWithItems({
        id: `pu${index}`, cycleId: 'c', purchaseDate: date, purchaseTime: '10:00:00', totalInCents: 100, createdAt: date,
        items: [
          { id: `i${index}a`, purchaseId: `pu${index}`, productId: 'coffee', quantity: 1, unitPriceInCents: 100, totalInCents: 100 },
          { id: `i${index}b`, purchaseId: `pu${index}`, productId: 'milk', quantity: 2, unitPriceInCents: 100, totalInCents: 200 },
        ],
      });
    }
    const fromPurchase = await services.shoppingLists.createListFromPurchase.execute('pu2', 'Novembro');
    expect(fromPurchase.items.map((item) => item.productId)).toEqual(['coffee', 'milk']);

    const recommendations = await services.shoppingLists.getRecommendations.execute();
    expect(recommendations.lastPurchase?.id).toBe('pu2');
    // milk is already in the cart.
    expect(recommendations.frequentItems.map((item) => item.productId)).toEqual(['coffee']);
  });
});

describe('market use cases', () => {
  it('confirms a purchase market retroactively, learns its position and remembers rejections', async () => {
    const { services, purchaseRepo, repos } = await setup();
    const market = await services.markets.createMarket.execute({ name: ' Minimercado  do prédio ', location: null });
    expect(market.name).toBe('Minimercado do prédio');
    await purchaseRepo.savePurchaseWithItems({
      id: 'pu', cycleId: 'c', purchaseDate: '2026-12-01', purchaseTime: '10:00:00', totalInCents: 100, createdAt: 'x',
      latitude: -23.5, longitude: -46.6,
      items: [{ id: 'it', purchaseId: 'pu', productId: 'coffee', quantity: 1, unitPriceInCents: 100, totalInCents: 100 }],
    });
    await repos.priceRecordRepo.save(shelf('coffee', 'x', '2026-12-01', 100, { id: 'it', purchaseId: 'pu', marketId: null, source: 'purchase' }));

    await services.markets.confirmPurchaseMarket.execute({ purchaseId: 'pu', marketId: market.id, rejectedMarketId: 'other' });

    expect((await purchaseRepo.getPurchaseById('pu'))?.marketId).toBe(market.id);
    expect((await repos.priceRecordRepo.getByPurchaseId('pu'))[0]?.marketId).toBe(market.id);
    expect(await repos.marketRepo.getById(market.id)).toMatchObject({ latitude: -23.5, longitude: -46.6 });
    expect(await repos.marketCorrectionRepo.getAll()).toEqual([expect.objectContaining({ rejectedMarketId: 'other', latitude: -23.5 })]);
    expect(await services.markets.getMarkets.execute()).toEqual([expect.objectContaining({ visitCount: 1, lastVisit: '2026-12-01' })]);

    // Re-creating from the same OSM element returns the existing market.
    const fromOsm = await services.markets.createMarket.execute({ name: 'X', osmId: 'node/9' });
    expect((await services.markets.createMarket.execute({ name: 'X again', osmId: 'node/9' })).id).toBe(fromOsm.id);

    await services.markets.deleteMarket.execute(market.id);
    expect((await purchaseRepo.getPurchaseById('pu'))?.marketId).toBeNull();
    expect((await repos.priceRecordRepo.getByPurchaseId('pu'))[0]?.marketId).toBeNull();
    expect(await repos.marketCorrectionRepo.getAll()).toEqual([expect.objectContaining({ rejectedMarketId: 'other' })]);
  });

  it('suggests a frequent nearby market in one tap only for a live purchase away from home', async () => {
    const { services, purchaseRepo } = await setup();
    const market = await services.markets.createMarket.execute({ name: 'Mercadinho', location: { latitude: -23.5, longitude: -46.6 } });
    for (const date of ['2026-10-01', '2026-11-01']) {
      await purchaseRepo.savePurchaseWithItems({ id: date, cycleId: 'c', purchaseDate: date, purchaseTime: '10:00:00', totalInCents: 0, createdAt: date, marketId: market.id, items: [] });
    }
    const position = { latitude: -23.5001, longitude: -46.6001, accuracyMeters: 15, capturedAt: 'now' };

    const live = await services.markets.suggestMarkets.execute({ position, purchaseDate: null, osmPlaces: [{ osmId: 'node/1', name: 'Padaria', latitude: -23.5003, longitude: -46.6003, kind: 'bakery' }] });
    expect(live.suggestion?.marketId).toBe(market.id);
    expect(live.candidates.map((candidate) => candidate.name)).toEqual(expect.arrayContaining(['Mercadinho', 'Padaria']));

    const past = await services.markets.suggestMarkets.execute({ position, purchaseDate: '2026-11-20' });
    expect(past.suggestion).toBeNull();
    expect(past.positionUsed).toBe(false);

    await services.markets.updateSettings.execute({ home: { center: { latitude: -23.5, longitude: -46.6 }, radiusMeters: 60 } });
    expect((await services.markets.getSettings.execute()).home?.radiusMeters).toBe(60);
    const atHome = await services.markets.suggestMarkets.execute({ position, purchaseDate: null });
    expect(atHome.atHome).toBe(true);
    expect(atHome.suggestion).toBeNull();
    expect(atHome.candidates[0]?.marketId).toBe(market.id);
  });
});

describe('price insight use cases', () => {
  async function withHistory() {
    const context = await setup();
    for (let index = 0; index < 6; index += 1) await context.productRepo.saveProduct(product(`p${index}`));
    for (const id of ['A', 'B']) await context.repos.marketRepo.save({ id, name: `Mercado ${id}`, latitude: null, longitude: null, osmId: null, createdAt: 'a', updatedAt: 'a' });
    await context.repos.priceRecordRepo.saveMany(twoMarketHistory());
    return context;
  }

  it('ranks market levels, the best market per product and list totals', async () => {
    const { services } = await withHistory();
    const overview = await services.markets.getMarketsOverview.execute('BRL', UNRESTRICTED_AREA);
    expect(overview.elsewhere).toEqual([]);
    const a = overview.nearby.find((entry) => entry.market.id === 'A')?.level;
    const b = overview.nearby.find((entry) => entry.market.id === 'B')?.level;
    expect(a).toMatchObject({ comparable: true, isCheapest: true, versusCheapest: null });
    expect(b?.versusCheapest?.verdict).toBe('more_expensive');
    expect(Math.exp(b?.versusCheapest?.deltaLog ?? 0)).toBeCloseTo(1.1, 1);

    const insights = await services.markets.getProductPriceInsights.execute({ productIds: ['p0'], marketId: 'B', currency: 'BRL', area: UNRESTRICTED_AREA });
    const insight = insights.get('p0');
    expect(insight?.best?.marketId).toBe('A');
    expect(insight?.best?.versusCurrent?.verdict).toBe('cheaper');
    expect(insight?.lastHere?.marketId).toBe('B');
    expect(insight?.otherMarketsCount).toBe(1);
    // Shelf prices come ready for display: the best market is cheaper than today's reference here.
    expect(Number.isInteger(insight?.referenceShelfPriceInMinorUnits)).toBe(true);
    expect(insight?.best?.shelfPriceInMinorUnits).toBeLessThan(insight?.referenceShelfPriceInMinorUnits ?? 0);

    const totals = await services.shoppingLists.compareListAcrossMarkets.execute([{ productId: 'p0', quantity: 2 }, { productId: 'p1', quantity: 1 }], 'BRL', UNRESTRICTED_AREA);
    expect(totals.nearby.map((total) => total.marketId)).toEqual(['A', 'B']);
    expect(totals.nearby[1]?.versusCheapest?.verdict).toBe('more_expensive');
    expect(totals.elsewhere).toEqual([]);

    const { prices } = await services.markets.getMarketPrices.execute('A', 'BRL', UNRESTRICTED_AREA);
    expect(prices).toHaveLength(6);
    expect(prices.every((price) => price.isBestPrice)).toBe(true);
    expect(prices.every((price) => Number.isInteger(price.shelfPriceInMinorUnits))).toBe(true);
  });

  it('flags a misplaced comma and asks about a probable promotion in the cart', async () => {
    const { services } = await withHistory();
    const items = [
      { productId: 'p0', unitPriceInMinorUnits: 10000, promotionFlag: null },
      { productId: 'p1', unitPriceInMinorUnits: 1400, promotionFlag: null },
      { productId: 'p2', unitPriceInMinorUnits: 500, promotionFlag: null },
      { productId: 'p3', unitPriceInMinorUnits: 800, promotionFlag: null },
      { productId: 'p4', unitPriceInMinorUnits: 1500, promotionFlag: null },
      { productId: 'p5', unitPriceInMinorUnits: 3000, promotionFlag: null },
    ];
    const checks = await services.markets.checkTripPrices.execute({ marketId: 'A', currency: 'BRL', items });
    expect(checks.get('p0')?.entryWarning).toBe('misplaced_comma');
    expect(checks.get('p1')).toMatchObject({ signal: 'probable_promotion', askPromotion: true });
    expect(checks.get('p2')?.signal).toBe('normal');
    expect(checks.get('p2')?.referenceInMinorUnits).toBeGreaterThan(450);
  });

  it('records shelf prices, applies promotion answers and the V filter', async () => {
    const { services, repos, clock } = await withHistory();
    const record = await services.markets.recordShelfPrice.execute({ productId: 'p0', marketId: 'A', unitPriceInMinorUnits: 800, currencyCode: 'BRL' });
    expect(record).toMatchObject({ source: 'shelf_check', recordedOn: TODAY, normalizedUnit: 'un' });
    await expect(services.markets.recordShelfPrice.execute({ productId: 'p0', marketId: 'A', unitPriceInMinorUnits: 0, currencyCode: 'BRL' })).rejects.toThrow('Invalid price');

    await services.markets.resolveProbablePromotions.remember([{
      recordId: record.id, productId: 'p0', marketId: 'A', recordedOn: TODAY, lowLogPrice: Math.log(800), referenceLogPrice: Math.log(1000),
    }]);
    clock.advanceDays(35);
    await repos.priceRecordRepo.save(shelf('p0', 'A', '2027-01-09', 1000));
    await services.markets.resolveProbablePromotions.execute();
    expect((await repos.priceRecordRepo.getByProductId('p0')).find((item) => item.id === record.id)?.promotionFlag).toBe(true);

    const other = await services.markets.recordShelfPrice.execute({ productId: 'p1', marketId: 'A', unitPriceInMinorUnits: 1500, currencyCode: 'BRL' });
    await services.markets.answerPromotionQuestion.execute({ wasPromotion: false, score: -3, centeredLogRelative: -0.2, priceRecordId: other.id });
    expect((await repos.priceRecordRepo.getByProductId('p1')).find((item) => item.id === other.id)?.promotionFlag).toBe(false);
  });

  it('suggests anchor items not yet priced at the market this month', async () => {
    const { services, purchaseRepo, productRepo } = await setup();
    await productRepo.saveProduct(product('coffee'));
    await productRepo.saveProduct(product('banana', { measureUnit: 'kg' }));
    for (const date of ['2026-10-10', '2026-11-10']) {
      await purchaseRepo.savePurchaseWithItems({
        id: date, cycleId: 'c', purchaseDate: date, purchaseTime: '10:00:00', totalInCents: 0, createdAt: date,
        items: [
          { id: `${date}a`, purchaseId: date, productId: 'banana', quantity: 1, unitPriceInCents: 100, totalInCents: 100 },
          { id: `${date}b`, purchaseId: date, productId: 'coffee', quantity: 1, unitPriceInCents: 100, totalInCents: 100 },
        ],
      });
    }
    expect(await services.markets.getAnchorItems.execute('A')).toEqual(['coffee', 'banana']);
    expect(await services.markets.getAnchorItems.execute('A', new Set(['coffee']))).toEqual(['banana']);
  });
});

describe('comparison area', () => {
  const HOME = { latitude: -30.0346, longitude: -51.2177 };
  /** A and B about 1 and 3 km from Home; C about 30 km away and 20% cheaper. */
  const LOCATIONS = {
    A: { latitude: HOME.latitude + 0.009, longitude: HOME.longitude },
    B: { latitude: HOME.latitude - 0.027, longitude: HOME.longitude },
    C: { latitude: HOME.latitude + 0.27, longitude: HOME.longitude },
  } as const;
  const FACTOR = { A: 1, B: 1.1, C: 0.8 } as const;

  async function withDistantCheaperMarket() {
    const context = await setup();
    for (let index = 0; index < 6; index += 1) await context.productRepo.saveProduct(product(`p${index}`));
    for (const id of ['A', 'B', 'C'] as const) {
      await context.repos.marketRepo.save({ id, name: `Mercado ${id}`, ...LOCATIONS[id], osmId: null, createdAt: 'a', updatedAt: 'a' });
    }
    const base = [1000, 2000, 500, 800, 1500, 3000];
    const records: PriceRecord[] = [];
    for (let offset = 12; offset >= 1; offset -= 1) {
      const month = monthFromIndex(monthIndex(TODAY) - offset);
      const marketId = (['A', 'B', 'C'] as const)[offset % 3] ?? 'A';
      base.forEach((price, index) => {
        const noise = 1 + 0.01 * (((index + offset) % 3) - 1);
        records.push(shelf(`p${index}`, marketId, `${month}-10`, Math.round(price * FACTOR[marketId] * noise)));
      });
    }
    await context.repos.priceRecordRepo.saveMany(records);
    await context.services.markets.updateSettings.execute({ home: { center: HOME, radiusMeters: 60 } });
    return context;
  }

  it('resolves the area from the session position, Home and the saved radius', async () => {
    const { services, clock } = await withDistantCheaperMarket();
    expect(await services.markets.getComparisonArea.execute({ sessionPosition: null })).toEqual({
      reference: { point: HOME, source: 'home' },
      radiusKm: 15,
    });
    const here = { ...LOCATIONS.C, accuracyMeters: 15, capturedAt: clock.now().toISOString() };
    expect((await services.markets.getComparisonArea.execute({ sessionPosition: here })).reference?.source).toBe('session');

    await services.markets.updateSettings.execute({ comparisonRadiusKm: null });
    expect((await services.markets.getComparisonArea.execute({ sessionPosition: null })).radiusKm).toBeNull();
    await services.markets.updateSettings.execute({ comparisonRadiusKm: 500 });
    expect((await services.markets.getSettings.execute()).comparisonRadiusKm).toBe(15);
  });

  it('never recommends a cheaper market outside the radius, which still feeds the model', async () => {
    const { services } = await withDistantCheaperMarket();
    const area = await services.markets.getComparisonArea.execute({ sessionPosition: null });

    // The model is fitted on every market: C is linked and the cheapest of all.
    const model = await services.priceModels.get('BRL');
    expect(model.fit.markets()).toEqual(expect.arrayContaining(['A', 'B', 'C']));
    const levelOf = (marketId: string) => model.fit.marketLevels.get(marketId) ?? 0;
    expect(levelOf('C')).toBeLessThan(levelOf('A'));

    const insight = (await services.markets.getProductPriceInsights.execute({ productIds: ['p0'], marketId: null, currency: 'BRL', area })).get('p0');
    expect(insight?.best?.marketId).toBe('A');
    expect(insight?.otherMarketsCount).toBe(2);

    const overview = await services.markets.getMarketsOverview.execute('BRL', area);
    expect(overview.nearby.map((entry) => entry.market.id).sort()).toEqual(['A', 'B']);
    expect(overview.nearby.find((entry) => entry.market.id === 'A')?.level?.isCheapest).toBe(true);
    expect(overview.elsewhere).toEqual([expect.objectContaining({ level: null, market: expect.objectContaining({ id: 'C' }) })]);
    expect((overview.elsewhere[0]?.distanceMeters ?? 0) / 1000).toBeCloseTo(30, 0);

    const totals = await services.shoppingLists.compareListAcrossMarkets.execute([{ productId: 'p0', quantity: 1 }, { productId: 'p1', quantity: 2 }], 'BRL', area);
    expect(totals.nearby.map((total) => total.marketId)).toEqual(['A', 'B']);
    expect(totals.elsewhere.map((total) => total.marketId)).toEqual(['C']);
    expect(totals.elsewhere[0]).not.toHaveProperty('versusCheapest');
    expect(totals.elsewhere[0]?.totalInMinorUnits).toBeLessThan(totals.nearby[0]?.totalInMinorUnits ?? 0);

    const atC = await services.markets.getMarketPrices.execute('C', 'BRL', area);
    expect(atC.nearby).toBe(false);
    expect(atC.prices.some((price) => price.isBestPrice)).toBe(false);
    expect((await services.markets.getMarketPrices.execute('A', 'BRL', area)).prices.every((price) => price.isBestPrice)).toBe(true);

    const history = await services.markets.getProductMarketPriceHistory.execute('p0', area);
    expect(history.nearby.map((group) => group.marketId).sort()).toEqual(['A', 'B']);
    expect(history.elsewhere.map((group) => group.marketId)).toEqual(['C']);
  });

  it('changes the recommendation at once with "No limit", without refitting the model', async () => {
    const { services } = await withDistantCheaperMarket();
    const model = await services.priceModels.get('BRL');
    await services.markets.updateSettings.execute({ comparisonRadiusKm: null });
    expect(await services.priceModels.get('BRL')).toBe(model);

    const area = await services.markets.getComparisonArea.execute({ sessionPosition: null });
    const insight = (await services.markets.getProductPriceInsights.execute({ productIds: ['p0'], marketId: null, currency: 'BRL', area })).get('p0');
    expect(insight?.best?.marketId).toBe('C');
    expect((await services.markets.getMarketsOverview.execute('BRL', area)).elsewhere).toEqual([]);
  });
});

describe('IPCA mapping use cases', () => {
  it('suggests, confirms and ignores mappings and reports coverage', async () => {
    const { services, repos, productRepo, categoryRepo } = await setup();
    await repos.inflationIndexRepo.replaceNodes(IPCA_NODES, '2026-12-01');
    await repos.inflationIndexRepo.saveRates([{ tableId: '7060', region: 'BR', categoryId: '7171', month: '2026-10', ratePercent: 0.3 }], 'x');
    await productRepo.saveProduct(product('tomato', { name: 'Tomate italiano' }));
    await productRepo.saveProduct(product('sauce', { name: 'Molho de tomate' }));
    await productRepo.saveProduct(product('mystery', { name: 'Coisa' }));
    await categoryRepo.saveCategory({ id: 'clean', name: 'Limpeza', createdAt: 'a', updatedAt: 'a' });

    const suggestions = await services.markets.suggestIpcaMappings.execute();
    expect(suggestions.products.map((suggestion) => [suggestion.target.id, suggestion.match.node.name])).toEqual([
      ['sauce', 'Molho de tomate'], ['tomato', 'Tomate'],
    ]);
    expect(suggestions.categories.map((suggestion) => suggestion.target.id)).toEqual(['clean']);

    await services.markets.setProductIpcaCategory.execute('tomato', '7193');
    await services.markets.ignoreIpcaSuggestion.execute('product', 'sauce');
    await services.markets.setCategoryIpcaCategory.execute('clean', '7611');
    await productRepo.saveProduct(product('soap', { categoryId: 'clean' }));

    const after = await services.markets.suggestIpcaMappings.execute();
    expect(after.products).toEqual([]);
    expect(after.categories).toEqual([]);
    expect(await services.markets.getIpcaCoverage.execute()).toEqual({
      byProduct: 1, byCategory: 1, byAggregate: 2, latestOfficialMonth: '2026-10', hasClassification: true,
    });
    expect((await services.markets.searchIpcaNodes.execute('banana')).map((node) => node.name)).toEqual(['Banana-prata', "Banana-d'água"]);
    expect((await services.markets.suggestProductIpcaNode.execute('Banana prata'))?.id).toBe('7201');
    expect((await services.markets.getIpcaNodes.execute()).length).toBeGreaterThan(0);
  });
});

describe('product measure and market settings', () => {
  it('saves how a product is sold and refits prices with it', async () => {
    const { services, productRepo, repos } = await setup();
    await productRepo.saveProduct(product('rice'));
    await repos.priceRecordRepo.save(shelf('rice', 'A', '2026-11-10', 2500));
    const before = await services.priceModels.get('BRL');

    const updated = await services.markets.setProductMeasure.execute('rice', { measureUnit: 'un', packageSize: 5, packageUnit: 'kg' });
    expect(updated).toMatchObject({ measureUnit: 'un', packageSize: 5, packageUnit: 'kg' });
    expect(await services.priceModels.get('BRL')).not.toBe(before);

    // Sold by weight: no package.
    expect(await services.markets.setProductMeasure.execute('rice', { measureUnit: 'kg', packageSize: 5, packageUnit: 'kg' }))
      .toMatchObject({ measureUnit: 'kg', packageSize: null, packageUnit: null });
    await expect(services.markets.setProductMeasure.execute('rice', { measureUnit: 'un', packageSize: 0, packageUnit: 'g' }))
      .rejects.toMatchObject({ code: 'INVALID_PACKAGE' });
  });

  it('refits prices when the IPCA region changes', async () => {
    const { services } = await setup();
    const before = await services.priceModels.get('BRL');
    await services.markets.updateSettings.execute({ nearbyRadiusMeters: 300 });
    expect(await services.priceModels.get('BRL')).toBe(before);
    await services.markets.updateSettings.execute({ ipcaRegion: 'N7:3501' });
    expect(await services.priceModels.get('BRL')).not.toBe(before);
    expect((await services.markets.getSettings.execute()).ipcaRegion).toBe('N7:3501');
  });
});
