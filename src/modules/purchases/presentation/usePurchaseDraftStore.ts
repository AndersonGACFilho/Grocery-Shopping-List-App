import { create } from 'zustand';
import { Product, PurchaseWithItems } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { calculateItemTotal, calculatePurchaseTotal } from '../../../core/domain/Calculators';
import { CurrencyCode, DEFAULT_CURRENCY, MoneyInCents, subtractMoney } from '../../../core/money/Money';

export interface DraftItemState {
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly itemTotalInCents: MoneyInCents;
}

interface PurchaseDraftState {
  items: Map<string, DraftItemState>;
  purchaseDate: string | null; // null means today
  isFinalizing: boolean;
  error: string | null;
  currentCurrency: CurrencyCode;

  toggleProduct: (product: Product, initialValues?: { readonly quantity: number; readonly unitPriceInCents: MoneyInCents }) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setUnitPrice: (productId: string, unitPriceInCents: MoneyInCents) => void;
  setPurchaseDate: (date: string | null) => void;
  setCurrentCurrency: (currency: CurrencyCode) => void;
  clearDraft: () => void;
  getCurrentPurchaseTotal: () => MoneyInCents;
  getProjectedMetrics: (
    cycleBudgetInCents: MoneyInCents,
    alreadySpentInCycleInCents: MoneyInCents
  ) => {
    currentPurchaseTotalInCents: MoneyInCents;
    projectedCycleTotalInCents: MoneyInCents;
    projectedRemainingBudgetInCents: MoneyInCents;
    isProjectedExceeded: boolean;
    projectedExceededAmountInCents: MoneyInCents;
  };
  finalize: (services: AppServices, currencyCode?: CurrencyCode) => Promise<PurchaseWithItems>;
}

export const usePurchaseDraftStore = create<PurchaseDraftState>((set, get) => ({
  items: new Map(),
  purchaseDate: null,
  isFinalizing: false,
  error: null,
  currentCurrency: DEFAULT_CURRENCY,

  toggleProduct: (product: Product, initialValues) => {
    const currentMap = new Map(get().items);
    if (currentMap.has(product.id)) {
      currentMap.delete(product.id);
    } else {
      // A price from another currency is not silently relabelled as the active one.
      const initialPrice = initialValues?.unitPriceInCents ?? (product.lastPriceCurrencyCode && product.lastPriceCurrencyCode !== get().currentCurrency ? 0 : product.lastPriceInCents ?? 0);
      const initialQty = initialValues?.quantity ?? 1;
      const total = calculateItemTotal(initialQty, initialPrice);
      currentMap.set(product.id, {
        productId: product.id,
        productName: product.name,
        categoryId: product.categoryId,
        quantity: initialQty,
        unitPriceInCents: initialPrice,
        itemTotalInCents: total,
      });
    }
    set({ items: currentMap });
  },

  setQuantity: (productId: string, quantity: number) => {
    const currentMap = new Map(get().items);
    const existing = currentMap.get(productId);
    if (!existing) return;

    const safeQty = Math.max(0, quantity);
    const total = calculateItemTotal(safeQty, existing.unitPriceInCents);

    currentMap.set(productId, {
      ...existing,
      quantity: safeQty,
      itemTotalInCents: total,
    });
    set({ items: currentMap });
  },

  setUnitPrice: (productId: string, unitPriceInCents: MoneyInCents) => {
    const currentMap = new Map(get().items);
    const existing = currentMap.get(productId);
    if (!existing) return;

    const safePrice = Math.max(0, unitPriceInCents);
    const total = calculateItemTotal(existing.quantity, safePrice);

    currentMap.set(productId, {
      ...existing,
      unitPriceInCents: safePrice,
      itemTotalInCents: total,
    });
    set({ items: currentMap });
  },

  setPurchaseDate: (date: string | null) => set({ purchaseDate: date }),
  setCurrentCurrency: (currency: CurrencyCode) => set({ currentCurrency: currency }),

  clearDraft: () => set({ items: new Map(), purchaseDate: null, error: null }),

  getCurrentPurchaseTotal: (): MoneyInCents => {
    const itemsList = Array.from(get().items.values()).map((i) => ({
      totalInCents: i.itemTotalInCents,
    }));
    return calculatePurchaseTotal(itemsList);
  },

  getProjectedMetrics: (
    cycleBudgetInCents: MoneyInCents,
    alreadySpentInCycleInCents: MoneyInCents
  ) => {
    const currentPurchaseTotalInCents = get().getCurrentPurchaseTotal();
    const projectedCycleTotalInCents = alreadySpentInCycleInCents + currentPurchaseTotalInCents;
    const projectedRemainingBudgetInCents = subtractMoney(
      cycleBudgetInCents,
      projectedCycleTotalInCents
    );
    const isProjectedExceeded = projectedCycleTotalInCents > cycleBudgetInCents;
    const projectedExceededAmountInCents = isProjectedExceeded
      ? projectedCycleTotalInCents - cycleBudgetInCents
      : 0;

    return {
      currentPurchaseTotalInCents,
      projectedCycleTotalInCents,
      projectedRemainingBudgetInCents,
      isProjectedExceeded,
      projectedExceededAmountInCents,
    };
  },

  finalize: async (services: AppServices, currencyCode?: CurrencyCode): Promise<PurchaseWithItems> => {
    set({ isFinalizing: true, error: null });
    try {
      const itemsList = Array.from(get().items.values()).map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPriceInCents: i.unitPriceInCents,
      }));

      const purchase = await services.finalizePurchaseUseCase.execute({
        purchaseDate: get().purchaseDate ?? undefined,
        items: itemsList,
        currencyCode,
      });

      // Clear draft on successful finalization
      set({ items: new Map(), purchaseDate: null, isFinalizing: false });
      return purchase;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to finalize purchase';
      set({ error: msg, isFinalizing: false });
      throw err;
    }
  },
}));
