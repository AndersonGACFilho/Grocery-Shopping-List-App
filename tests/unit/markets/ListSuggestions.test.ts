import { PurchaseWithItems, ShoppingList } from '../../../src/core/domain/entities';
import { frequentItems, lastPurchase, suggestLists } from '../../../src/core/domain/ListSuggestions';

const list = (id: string, lastUsedAt: string | null, timesUsed: number): ShoppingList => ({
  id, name: id, status: 'draft', baseListId: null, timesUsed, lastUsedAt,
  createdAt: '2026-01-01', updatedAt: '2026-01-01', items: [],
});

const purchase = (id: string, date: string, productIds: string[]): PurchaseWithItems => ({
  id, cycleId: 'c', purchaseDate: date, purchaseTime: '10:00:00', totalInCents: 0, createdAt: date,
  items: productIds.map((productId, index) => ({
    id: `${id}-${index}`, purchaseId: id, productId, quantity: index + 1, unitPriceInCents: 100, totalInCents: 100,
  })),
});

describe('suggestLists', () => {
  it('returns 3 recent lists and 3 most used, without repeating', () => {
    const lists = [
      list('a', '2026-11-01', 1), list('b', '2026-10-01', 9), list('c', '2026-09-01', 2),
      list('d', '2026-08-01', 8), list('e', null, 7), list('f', null, 0), list('g', '2026-07-01', 3),
    ];
    const suggestions = suggestLists(lists);
    expect(suggestions.map((item) => `${item.reason}:${item.list.id}`)).toEqual([
      'recent:a', 'recent:b', 'recent:c', 'most_used:d', 'most_used:e', 'most_used:g',
    ]);
  });
});

describe('purchase-based suggestions', () => {
  const purchases = [
    purchase('p1', '2026-09-01', ['rice', 'beans', 'milk']),
    purchase('p2', '2026-10-01', ['rice', 'coffee']),
    purchase('p3', '2026-11-01', ['rice', 'beans', 'coffee']),
    purchase('p0', '2026-12-01', []),
  ];

  it('offers the latest purchase with items for "repeat purchase"', () => {
    expect(lastPurchase(purchases)?.id).toBe('p3');
    expect(lastPurchase([])).toBeNull();
  });

  it('suggests items bought in at least 2 of the last 6 purchases, excluding cart and plan', () => {
    const items = frequentItems(purchases, new Set(['coffee']));
    expect(items.map((item) => [item.productId, item.appearances])).toEqual([['rice', 3], ['beans', 2]]);
    expect(items[0]?.lastQuantity).toBe(1);
  });

  it('only looks at the last 6 purchases', () => {
    const old = Array.from({ length: 6 }, (_, index) => purchase(`n${index}`, `2026-0${index + 1}-15`, ['tea']));
    const recent = Array.from({ length: 6 }, (_, index) => purchase(`r${index}`, `2026-1${index % 3}-2${index}`, ['soap']));
    expect(frequentItems([...old, ...recent], new Set()).map((item) => item.productId)).toEqual(['soap']);
  });
});
