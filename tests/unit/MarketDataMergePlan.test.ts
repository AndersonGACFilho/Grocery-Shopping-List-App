import { Market, PriceRecord, PurchaseWithItems, ShoppingList } from '../../src/core/domain/entities';
import { planMarketMerge, planPriceRecordMerge, planShoppingListMerge } from '../../src/core/domain/backup/MarketDataMergePlan';
import { validateBackupData } from '../../src/core/domain/backup/BackupValidator';
import { InvalidBackupFormatError } from '../../src/core/errors/DomainErrors';

const market = (id: string, overrides: Partial<Market> = {}): Market => ({
  id, name: id, latitude: null, longitude: null, osmId: null, createdAt: 'a', updatedAt: 'a', ...overrides,
});

const list = (id: string, overrides: Partial<ShoppingList> = {}): ShoppingList => ({
  id, name: id, status: 'draft', baseListId: null, timesUsed: 0, lastUsedAt: null, createdAt: 'a', updatedAt: 'a', items: [], ...overrides,
});

const record = (id: string, overrides: Partial<PriceRecord> = {}): PriceRecord => ({
  id, productId: 'p1', marketId: 'm1', purchaseId: null, source: 'shelf_check', unitPriceInMinorUnits: 500, currencyCode: 'BRL',
  quantity: 1, measureUnit: 'un', packageSize: null, packageUnit: null, normalizedPriceInMinorUnits: 500, normalizedUnit: 'un',
  promotionFlag: null, priceCondition: null, recordedOn: '2026-11-10', createdAt: 'a', ...overrides,
});

const purchase = (id: string, items: Array<{ id: string; productId: string; price: number }>): PurchaseWithItems => ({
  id, cycleId: 'c', purchaseDate: '2026-11-12', purchaseTime: '10:00:00', totalInCents: 0, currencyCode: 'BRL', marketId: 'local-m',
  createdAt: '2026-11-12T10:00:00Z',
  items: items.map((item) => ({ id: item.id, purchaseId: id, productId: item.productId, quantity: 2, unitPriceInCents: item.price, totalInCents: item.price * 2 })),
});

describe('planMarketMerge', () => {
  it('matches markets by id and by OpenStreetMap element, never by name', () => {
    const existing = [market('local-1', { name: 'Dia' }), market('local-2', { osmId: 'node/9' })];
    const result = planMarketMerge(
      [market('local-1'), market('backup-osm', { osmId: 'node/9' }), market('backup-dia', { name: 'Dia' }), market('backup-dup', { osmId: 'node/9' })],
      existing,
    );
    expect(result.marketsToInsert.map((m) => m.id)).toEqual(['backup-dia']);
    expect(Object.fromEntries(result.marketIdMapping)).toEqual({
      'local-1': 'local-1',
      'backup-osm': 'local-2',
      'backup-dia': 'backup-dia',
      'backup-dup': 'local-2',
    });
  });

  it('merges repeated OpenStreetMap elements inside the backup itself', () => {
    const result = planMarketMerge([market('a', { osmId: 'way/1' }), market('b', { osmId: 'way/1' })], []);
    expect(result.marketsToInsert.map((m) => m.id)).toEqual(['a']);
    expect(result.marketIdMapping.get('b')).toBe('a');
  });
});

describe('planShoppingListMerge', () => {
  const resolve = (productId: string) => ({ p1: 'local-p1', p2: 'local-p1', p3: 'p3' } as Record<string, string>)[productId] ?? null;

  it('keeps local lists, remaps products, drops unknown and repeated ones and never imports a list in use', () => {
    const incoming = [
      list('kept-local'),
      list('new', {
        status: 'shopping',
        items: [
          { id: 'i3', listId: 'new', productId: 'p3', quantity: 1, position: 2, createdAt: 'a' },
          { id: 'i1', listId: 'new', productId: 'p1', quantity: 2, position: 0, createdAt: 'a' },
          { id: 'i2', listId: 'new', productId: 'p2', quantity: 5, position: 1, createdAt: 'a' },
          { id: 'i4', listId: 'new', productId: 'gone', quantity: 1, position: 3, createdAt: 'a' },
        ],
      }),
    ];
    const lists = planShoppingListMerge(incoming, new Set(['kept-local']), resolve);
    expect(lists).toHaveLength(1);
    expect(lists[0]?.status).toBe('draft');
    expect(lists[0]?.items.map((item) => [item.productId, item.quantity, item.position])).toEqual([['local-p1', 2, 0], ['p3', 1, 1]]);
  });
});

describe('planPriceRecordMerge', () => {
  const base = {
    resolveProductId: (productId: string) => (productId === 'unknown' ? null : productId),
    resolveMarketId: (marketId: string | null) => (marketId === 'm1' ? 'local-m' : null),
    productById: () => null,
  };

  it('is idempotent by id and remaps products and markets', () => {
    const records = planPriceRecordMerge({
      ...base,
      incoming: [record('r1'), record('r2'), record('r3', { productId: 'unknown' }), record('r4', { marketId: 'deleted' })],
      existingIds: new Set(['r2']),
      importedPurchases: [],
    });
    expect(records.map((r) => [r.id, r.marketId])).toEqual([['r1', 'local-m'], ['r4', null]]);
  });

  it('derives the records of imported purchases that the backup does not carry, keeping the carried ones', () => {
    const records = planPriceRecordMerge({
      ...base,
      incoming: [record('item-1', { purchaseId: 'pur', source: 'purchase', promotionFlag: true })],
      existingIds: new Set(['item-3']),
      importedPurchases: [purchase('pur', [
        { id: 'item-1', productId: 'p1', price: 400 },
        { id: 'item-2', productId: 'p2', price: 300 },
        { id: 'item-3', productId: 'p3', price: 200 },
        { id: 'item-4', productId: 'p4', price: 0 },
      ])],
    });
    expect(records.map((r) => r.id)).toEqual(['item-1', 'item-2']);
    expect(records[0]?.promotionFlag).toBe(true);
    expect(records[1]).toMatchObject({ purchaseId: 'pur', productId: 'p2', marketId: 'local-m', unitPriceInMinorUnits: 300, quantity: 2, recordedOn: '2026-11-12' });
  });
});

describe('backup v4 validation', () => {
  const v3 = { schemaVersion: 3, categories: [], products: [], purchases: [] };

  it('yields empty market sections for older backups', () => {
    const data = validateBackupData(v3);
    expect(data.markets).toEqual([]);
    expect(data.shoppingLists).toEqual([]);
    expect(data.priceRecords).toEqual([]);
  });

  it('normalizes optional fields of the v4 sections', () => {
    const data = validateBackupData({
      ...v3,
      schemaVersion: 4,
      markets: [{ id: 'm', name: 'Feira', createdAt: 'a' }],
      shoppingLists: [{ id: 'l', name: 'Mês', status: 'weird', items: [{ productId: 'p', quantity: 1.5 }] }],
      priceRecords: [{ ...record('r'), promotionFlag: 'yes', priceCondition: 'other', measureUnit: undefined }],
    });
    expect(data.markets?.[0]).toMatchObject({ latitude: null, longitude: null, osmId: null, updatedAt: 'a' });
    expect(data.shoppingLists?.[0]).toMatchObject({ status: 'draft', timesUsed: 0, baseListId: null });
    expect(data.shoppingLists?.[0]?.items[0]).toMatchObject({ id: 'l:0', listId: 'l', position: 0, quantity: 1.5 });
    expect(data.priceRecords?.[0]).toMatchObject({ promotionFlag: null, priceCondition: null, measureUnit: 'un' });
  });

  it('rejects malformed v4 sections', () => {
    expect(() => validateBackupData({ ...v3, markets: {} })).toThrow(InvalidBackupFormatError);
    expect(() => validateBackupData({ ...v3, markets: [{ id: 'm', name: ' ' }] })).toThrow(InvalidBackupFormatError);
    expect(() => validateBackupData({ ...v3, shoppingLists: [{ id: 'l', name: 'x', items: [{ productId: 'p', quantity: 0 }] }] })).toThrow(InvalidBackupFormatError);
    expect(() => validateBackupData({ ...v3, priceRecords: [record('r', { unitPriceInMinorUnits: 1.5 })] })).toThrow(InvalidBackupFormatError);
    expect(() => validateBackupData({ ...v3, priceRecords: [record('r', { recordedOn: '10/11/2026' })] })).toThrow(InvalidBackupFormatError);
  });
});
