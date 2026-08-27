import { usePurchaseDraftStore } from '../../src/modules/purchases/presentation/usePurchaseDraftStore';
import { Product } from '../../src/core/domain/entities';

describe('Purchase Draft Reactivity (Component / Store Test)', () => {
  const sampleRice: Product = {
    id: 'prod-rice',
    name: 'Rice',
    categoryId: 'cat-1',
    lastPriceInCents: 2490, // R$ 24,90
    lastPurchaseDate: '2026-08-10',
    createdAt: '',
    updatedAt: '',
  };

  const sampleBanana: Product = {
    id: 'prod-banana',
    name: 'Banana',
    categoryId: 'cat-2',
    lastPriceInCents: 600, // R$ 6,00
    lastPurchaseDate: '2026-08-10',
    createdAt: '',
    updatedAt: '',
  };

  beforeEach(() => {
    usePurchaseDraftStore.getState().clearDraft();
  });

  it('selects product and pre-populates last paid price and initial quantity', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(sampleRice);

    const items = usePurchaseDraftStore.getState().items;
    expect(items.size).toBe(1);
    expect(items.get('prod-rice')?.quantity).toBe(1);
    expect(items.get('prod-rice')?.unitPriceInCents).toBe(2490);
    expect(items.get('prod-rice')?.itemTotalInCents).toBe(2490);
  });

  it('reactively recalculates item total and purchase total when quantity changes to decimal', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(sampleBanana);

    // Enter 1.5 kg
    store.setQuantity('prod-banana', 1.5);

    const state = usePurchaseDraftStore.getState();
    // 1.5 * 600 cents = 900 cents (R$ 9,00)
    expect(state.items.get('prod-banana')?.itemTotalInCents).toBe(900);
    expect(state.getCurrentPurchaseTotal()).toBe(900);
  });

  it('reactively updates projected cycle total and remaining budget live', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(sampleRice); // 2490
    store.setQuantity('prod-rice', 2); // 2 * 2490 = 4980 (R$ 49,80)

    const cycleBudget = 120000; // R$ 1.200,00
    const alreadySpent = 50000; // R$ 500,00

    const projected = usePurchaseDraftStore
      .getState()
      .getProjectedMetrics(cycleBudget, alreadySpent);

    expect(projected.currentPurchaseTotalInCents).toBe(4980);
    expect(projected.projectedCycleTotalInCents).toBe(54980);
    expect(projected.projectedRemainingBudgetInCents).toBe(120000 - 54980);
    expect(projected.isProjectedExceeded).toBe(false);
  });

  it('handles projected budget exceeded scenario correctly', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(sampleRice);
    store.setUnitPrice('prod-rice', 80000); // R$ 800,00

    const cycleBudget = 100000; // R$ 1.000,00
    const alreadySpent = 50000; // R$ 500,00

    const projected = usePurchaseDraftStore
      .getState()
      .getProjectedMetrics(cycleBudget, alreadySpent);

    expect(projected.projectedCycleTotalInCents).toBe(130000); // R$ 1.300,00
    expect(projected.isProjectedExceeded).toBe(true);
    expect(projected.projectedExceededAmountInCents).toBe(30000); // Exceeded by R$ 300,00
  });

  it('supports predictable stepper increments and prevents negative quantities', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(sampleRice);
    store.setQuantity('prod-rice', 2);
    store.setQuantity('prod-rice', usePurchaseDraftStore.getState().items.get('prod-rice')!.quantity + 1);
    expect(usePurchaseDraftStore.getState().items.get('prod-rice')?.quantity).toBe(3);
    store.setQuantity('prod-rice', -1);
    expect(usePurchaseDraftStore.getState().items.get('prod-rice')?.quantity).toBe(0);
  });
});
