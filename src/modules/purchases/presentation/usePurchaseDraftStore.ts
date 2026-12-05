import { create } from 'zustand';
import { CartSession, GeoFix, PriceCondition, Product, PurchaseWithItems } from '../../../core/domain/entities';
import { CartSessionPatch } from '../../../core/domain/Cart';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { calculateItemTotal, calculatePurchaseTotal } from '../../../core/domain/Calculators';
import { CurrencyCode, DEFAULT_CURRENCY, MoneyInCents, subtractMoney } from '../../../core/money/Money';
import { createSerialQueue } from '../../../shared/utils/serialQueue';
import { CartServices } from '../application/CartUseCases';

export interface DraftItemState {
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly itemTotalInCents: MoneyInCents;
  /** Manual promotion flag: null = not informed. */
  readonly promotionFlag: boolean | null;
  readonly priceCondition: PriceCondition | null;
}

/** Context of the purchase in progress besides its items, date and currency. */
export interface DraftSessionState {
  readonly shoppingListId: string | null;
  readonly marketId: string | null;
  readonly position: GeoFix | null;
  readonly lookupId: string | null;
}

const EMPTY_SESSION: DraftSessionState = { shoppingListId: null, marketId: null, position: null, lookupId: null };

interface PurchaseDraftState {
  items: Map<string, DraftItemState>;
  purchaseDate: string | null; // null means today
  isFinalizing: boolean;
  error: string | null;
  currentCurrency: CurrencyCode;
  session: DraftSessionState;
  /** Items brought back from the previous app session, until acknowledged. */
  restoredItemCount: number;

  /** Loads the saved cart and keeps every later change saved. */
  restore: (cart: CartServices) => Promise<void>;
  acknowledgeRestore: () => void;
  /** Resolves once every change made so far is saved (before reading the saved cart). */
  whenSaved: () => Promise<void>;
  toggleProduct: (product: Product, initialValues?: { readonly quantity: number; readonly unitPriceInCents: MoneyInCents }) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setUnitPrice: (productId: string, unitPriceInCents: MoneyInCents) => void;
  /** Manual promotion answer for an item: null = not informed. */
  setPromotionFlag: (productId: string, promotionFlag: boolean | null) => void;
  setPurchaseDate: (date: string | null) => void;
  setCurrentCurrency: (currency: CurrencyCode) => void;
  setSession: (patch: Partial<DraftSessionState>) => void;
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
  /**
   * @param probablePromotions product id → normalized log reference of prices
   * flagged as probable promotions and left unanswered (checked later).
   */
  finalize: (
    services: AppServices,
    currencyCode?: CurrencyCode,
    probablePromotions?: ReadonlyMap<string, number>,
  ) => Promise<PurchaseWithItems>;
}

function sessionStateOf(session: CartSession | null): DraftSessionState {
  if (!session) return EMPTY_SESSION;
  return {
    shoppingListId: session.shoppingListId,
    marketId: session.marketId,
    position: session.position,
    lookupId: session.lookupId,
  };
}

export const usePurchaseDraftStore = create<PurchaseDraftState>((set, get) => {
  // Writes go to SQLite in order, without blocking the UI. Until restore()
  // attaches the cart services (e.g. in store tests) the draft is memory-only.
  let cart: CartServices | null = null;
  const writes = createSerialQueue((error) => console.warn('Failed to save the purchase in progress', error));

  const persistItem = (item: DraftItemState) => {
    const target = cart;
    if (!target) return;
    writes.run(() => target.saveItem.execute({
      productId: item.productId,
      quantity: item.quantity,
      unitPriceInMinorUnits: item.unitPriceInCents,
      promotionFlag: item.promotionFlag,
      priceCondition: item.priceCondition,
    }));
  };

  const persistRemoval = (productId: string) => {
    const target = cart;
    if (target) writes.run(() => target.removeItem.execute(productId));
  };

  const persistSession = (patch: CartSessionPatch) => {
    const target = cart;
    if (target) writes.run(() => target.updateSession.execute(patch));
  };

  const updateItem = (productId: string, change: (existing: DraftItemState) => DraftItemState) => {
    const existing = get().items.get(productId);
    if (!existing) return;
    const next = change(existing);
    const currentMap = new Map(get().items);
    currentMap.set(productId, next);
    set({ items: currentMap });
    persistItem(next);
  };

  return {
    items: new Map(),
    purchaseDate: null,
    isFinalizing: false,
    error: null,
    currentCurrency: DEFAULT_CURRENCY,
    session: EMPTY_SESSION,
    restoredItemCount: 0,

    restore: async (services: CartServices) => {
      cart = services;
      const saved = await services.restore.execute();
      // Something added while the saved cart was loading wins over it.
      if (get().items.size > 0) return;
      const items = new Map<string, DraftItemState>();
      for (const item of saved.items) {
        items.set(item.productId, {
          productId: item.productId,
          productName: item.product.name,
          categoryId: item.product.categoryId,
          quantity: item.quantity,
          unitPriceInCents: item.unitPriceInMinorUnits,
          itemTotalInCents: calculateItemTotal(item.quantity, item.unitPriceInMinorUnits),
          promotionFlag: item.promotionFlag,
          priceCondition: item.priceCondition,
        });
      }
      const hasItems = items.size > 0;
      set({
        items,
        session: sessionStateOf(saved.session),
        restoredItemCount: items.size,
        // Date and currency belong to the items; without them the defaults apply.
        ...(hasItems && saved.session ? { purchaseDate: saved.session.purchaseDate } : {}),
        ...(hasItems && saved.session?.currencyCode ? { currentCurrency: saved.session.currencyCode } : {}),
      });
    },

    acknowledgeRestore: () => set({ restoredItemCount: 0 }),

    whenSaved: () => writes.idle(),

    toggleProduct: (product: Product, initialValues) => {
      const currentMap = new Map(get().items);
      if (currentMap.has(product.id)) {
        currentMap.delete(product.id);
        set({ items: currentMap });
        persistRemoval(product.id);
        return;
      }
      // A price from another currency is not silently relabelled as the active one.
      const initialPrice = initialValues?.unitPriceInCents ?? (product.lastPriceCurrencyCode && product.lastPriceCurrencyCode !== get().currentCurrency ? 0 : product.lastPriceInCents ?? 0);
      const initialQty = initialValues?.quantity ?? 1;
      const item: DraftItemState = {
        productId: product.id,
        productName: product.name,
        categoryId: product.categoryId,
        quantity: initialQty,
        unitPriceInCents: initialPrice,
        itemTotalInCents: calculateItemTotal(initialQty, initialPrice),
        promotionFlag: null,
        priceCondition: null,
      };
      currentMap.set(product.id, item);
      set({ items: currentMap });
      persistItem(item);
    },

    setQuantity: (productId: string, quantity: number) => {
      updateItem(productId, (existing) => {
        const safeQty = Math.max(0, quantity);
        return { ...existing, quantity: safeQty, itemTotalInCents: calculateItemTotal(safeQty, existing.unitPriceInCents) };
      });
    },

    setUnitPrice: (productId: string, unitPriceInCents: MoneyInCents) => {
      updateItem(productId, (existing) => {
        const safePrice = Math.max(0, unitPriceInCents);
        return { ...existing, unitPriceInCents: safePrice, itemTotalInCents: calculateItemTotal(existing.quantity, safePrice) };
      });
    },

    setPromotionFlag: (productId: string, promotionFlag: boolean | null) => {
      updateItem(productId, (existing) => ({ ...existing, promotionFlag }));
    },

    setPurchaseDate: (date: string | null) => {
      set({ purchaseDate: date });
      persistSession({ purchaseDate: date });
    },

    setCurrentCurrency: (currency: CurrencyCode) => {
      if (get().currentCurrency === currency) return;
      set({ currentCurrency: currency });
      persistSession({ currencyCode: currency });
    },

    setSession: (patch: Partial<DraftSessionState>) => {
      set({ session: { ...get().session, ...patch } });
      persistSession(patch);
    },

    clearDraft: () => {
      set({ items: new Map(), purchaseDate: null, error: null, session: EMPTY_SESSION, restoredItemCount: 0 });
      const target = cart;
      if (target) writes.run(() => target.clear.execute());
    },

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

    finalize: async (services: AppServices, currencyCode?: CurrencyCode, probablePromotions?: ReadonlyMap<string, number>): Promise<PurchaseWithItems> => {
      set({ isFinalizing: true, error: null });
      try {
        // A pending cart write must not land after the purchase clears the cart.
        await writes.idle();
        const { items, purchaseDate, session } = get();
        const purchase = await services.finalizePurchaseUseCase.execute({
          purchaseDate: purchaseDate ?? undefined,
          items: Array.from(items.values()).map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPriceInCents: i.unitPriceInCents,
            promotionFlag: i.promotionFlag,
            priceCondition: i.priceCondition,
            probablePromotionReferenceLog: i.promotionFlag === null ? probablePromotions?.get(i.productId) ?? null : null,
          })),
          currencyCode,
          shoppingListId: session.shoppingListId,
          marketId: session.marketId,
          position: session.position,
          lookupId: session.lookupId,
        });

        // The finalize use case already emptied the saved cart.
        set({ items: new Map(), purchaseDate: null, isFinalizing: false, session: EMPTY_SESSION, restoredItemCount: 0 });
        return purchase;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to finalize purchase';
        set({ error: msg, isFinalizing: false });
        throw err;
      }
    },
  };
});
