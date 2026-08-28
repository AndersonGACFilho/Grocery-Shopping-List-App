import { aggregateCycleHistory } from '../../src/core/domain/HistoryAggregator';
import {
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
} from '../../src/core/domain/entities';

describe('HistoryAggregator (Domain Service)', () => {
  const cycle: BillingCycle = {
    id: 'cycle_2026-08-10_2026-09-09',
    walletId: 'wallet_1',
    startDate: '2026-08-10',
    endDate: '2026-09-09',
    budgetInCents: 120000, // R$ 1.200,00
    currencyCode: 'BRL',
    createdAt: '2026-08-10T00:00:00Z',
  };

  const categories: Category[] = [
    { id: 'cat_merc', name: 'Mercearia', createdAt: '', updatedAt: '' },
    { id: 'cat_hort', name: 'Hortifruti', createdAt: '', updatedAt: '' },
  ];

  const products: Product[] = [
    { id: 'prod_rice', name: 'Rice', categoryId: 'cat_merc', createdAt: '', updatedAt: '' },
    { id: 'prod_beans', name: 'Beans', categoryId: 'cat_merc', createdAt: '', updatedAt: '' },
    { id: 'prod_banana', name: 'Banana', categoryId: 'cat_hort', createdAt: '', updatedAt: '' },
  ];

  it('aggregates multiple purchases into categories and products while preserving occurrences', () => {
    // Purchase 1: 12/08
    // Rice 2 x 23.90 = 47.80
    // Banana 1.5 x 6.00 = 9.00
    const p1: PurchaseWithItems = {
      id: 'uuid-1',
      cycleId: cycle.id,
      purchaseDate: '2026-08-12',
      purchaseTime: '18:10:00',
      totalInCents: 5680,
      createdAt: '2026-08-12T18:10:00Z',
      items: [
        { id: 'i1', purchaseId: 'uuid-1', productId: 'prod_rice', quantity: 2, unitPriceInCents: 2390, totalInCents: 4780 },
        { id: 'i2', purchaseId: 'uuid-1', productId: 'prod_banana', quantity: 1.5, unitPriceInCents: 600, totalInCents: 900 },
      ],
    };

    // Purchase 2: 26/08
    // Rice 1 x 24.90 = 24.90
    // Beans 2 x 8.00 = 16.00
    const p2: PurchaseWithItems = {
      id: 'uuid-2',
      cycleId: cycle.id,
      purchaseDate: '2026-08-26',
      purchaseTime: '19:02:00',
      totalInCents: 4090,
      createdAt: '2026-08-26T19:02:00Z',
      items: [
        { id: 'i3', purchaseId: 'uuid-2', productId: 'prod_rice', quantity: 1, unitPriceInCents: 2490, totalInCents: 2490 },
        { id: 'i4', purchaseId: 'uuid-2', productId: 'prod_beans', quantity: 2, unitPriceInCents: 800, totalInCents: 1600 },
      ],
    };

    // Purchase 3: 03/09
    // Rice 1 x 26.90 = 26.90
    const p3: PurchaseWithItems = {
      id: 'uuid-3',
      cycleId: cycle.id,
      purchaseDate: '2026-09-03',
      purchaseTime: '16:40:00',
      totalInCents: 2690,
      createdAt: '2026-09-03T16:40:00Z',
      items: [
        { id: 'i5', purchaseId: 'uuid-3', productId: 'prod_rice', quantity: 1, unitPriceInCents: 2690, totalInCents: 2690 },
      ],
    };

    const summary = aggregateCycleHistory(cycle, [p1, p2, p3], products, categories);

    // Total spent: 56.80 + 40.90 + 26.90 = 124.60 (12460 cents)
    expect(summary.totalSpentInCents).toBe(12460);
    expect(summary.remainingBudgetInCents).toBe(120000 - 12460);
    expect(summary.purchaseCount).toBe(3);

    // Categories: Hortifruti (900 cents) and Mercearia (11560 cents)
    expect(summary.categories.length).toBe(2);

    const hortifruti = summary.categories.find((c) => c.categoryName === 'Hortifruti');
    expect(hortifruti).toBeDefined();
    expect(hortifruti!.totalSpentInCents).toBe(900);
    expect(hortifruti!.products[0]!.productName).toBe('Banana');
    expect(hortifruti!.products[0]!.totalQuantity).toBe(1.5);
    expect(hortifruti!.products[0]!.totalSpentInCents).toBe(900);

    const mercearia = summary.categories.find((c) => c.categoryName === 'Mercearia');
    expect(mercearia).toBeDefined();
    // Rice total: 47.80 + 24.90 + 26.90 = 99.60 (9960 cents). Beans: 16.00 (1600 cents). Total = 11560 cents
    expect(mercearia!.totalSpentInCents).toBe(11560);

    const rice = mercearia!.products.find((p) => p.productName === 'Rice');
    expect(rice).toBeDefined();
    expect(rice!.totalQuantity).toBe(4); // 2 + 1 + 1
    expect(rice!.totalSpentInCents).toBe(9960);
    expect(rice!.occurrences.length).toBe(3);

    // Individual occurrences preserved with individual prices
    expect(rice!.occurrences[0]!.quantity).toBe(2);
    expect(rice!.occurrences[0]!.unitPriceInCents).toBe(2390);
    expect(rice!.occurrences[1]!.quantity).toBe(1);
    expect(rice!.occurrences[1]!.unitPriceInCents).toBe(2490);
    expect(rice!.occurrences[2]!.quantity).toBe(1);
    expect(rice!.occurrences[2]!.unitPriceInCents).toBe(2690);
  });

  it('keeps totals separated when purchases use different currencies', () => {
    const usdPurchase: PurchaseWithItems = {
      id: 'usd-1',
      cycleId: cycle.id,
      purchaseDate: '2026-08-20',
      purchaseTime: '12:00:00',
      totalInCents: 1000,
      currencyCode: 'USD',
      createdAt: '2026-08-20T12:00:00Z',
      items: [{ id: 'usd-item', purchaseId: 'usd-1', productId: 'prod_rice', quantity: 1, unitPriceInCents: 1000, totalInCents: 1000 }],
    };

    const summary = aggregateCycleHistory(cycle, [usdPurchase], products, categories);

    expect(summary.totalSpentInCents).toBe(0);
    expect(summary.currencyTotals).toEqual([{ currencyCode: 'USD', totalSpentInCents: 1000 }]);
    expect(summary.categories[0]?.currencyCode).toBe('USD');
  });

  it('places the cycle currency before foreign currency category sections', () => {
    const brlPurchase: PurchaseWithItems = {
      id: 'brl-1', cycleId: cycle.id, purchaseDate: '2026-08-21', purchaseTime: '12:00:00',
      totalInCents: 2000, currencyCode: 'BRL', createdAt: '2026-08-21T12:00:00Z',
      items: [{ id: 'brl-item', purchaseId: 'brl-1', productId: 'prod_rice', quantity: 1, unitPriceInCents: 2000, totalInCents: 2000 }],
    };
    const usdPurchase: PurchaseWithItems = {
      id: 'usd-2', cycleId: cycle.id, purchaseDate: '2026-08-22', purchaseTime: '12:00:00',
      totalInCents: 1000, currencyCode: 'USD', createdAt: '2026-08-22T12:00:00Z',
      items: [{ id: 'usd-item-2', purchaseId: 'usd-2', productId: 'prod_rice', quantity: 1, unitPriceInCents: 1000, totalInCents: 1000 }],
    };

    const summary = aggregateCycleHistory(cycle, [usdPurchase, brlPurchase], products, categories);

    expect(summary.categories.map((category) => category.currencyCode)).toEqual(['BRL', 'USD']);
  });
});
