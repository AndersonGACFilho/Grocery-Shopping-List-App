import { PurchaseWithItems, ShoppingList } from './entities';

export const LIST_SUGGESTION_CONFIG = {
  recentLists: 3,
  mostUsedLists: 3,
  /** Purchases inspected for frequently bought items. */
  frequentWindow: 6,
  /** Minimum appearances in that window to suggest an item. */
  frequentMinAppearances: 2,
  frequentLimit: 8,
} as const;

export interface SuggestedList {
  readonly list: ShoppingList;
  readonly reason: 'recent' | 'most_used';
}

/** Recently used lists first, then the most used ones, without repetition. */
export function suggestLists(lists: ReadonlyArray<ShoppingList>): SuggestedList[] {
  const usable = lists.filter((list) => list.status !== 'shopping' || list.items.length > 0);
  const recent = usable
    .filter((list) => list.lastUsedAt !== null)
    .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
    .slice(0, LIST_SUGGESTION_CONFIG.recentLists);
  const recentIds = new Set(recent.map((list) => list.id));
  const mostUsed = usable
    .filter((list) => !recentIds.has(list.id) && list.timesUsed > 0)
    .sort((a, b) => b.timesUsed - a.timesUsed || a.name.localeCompare(b.name))
    .slice(0, LIST_SUGGESTION_CONFIG.mostUsedLists);
  return [
    ...recent.map((list) => ({ list, reason: 'recent' as const })),
    ...mostUsed.map((list) => ({ list, reason: 'most_used' as const })),
  ];
}

function newestFirst(purchases: ReadonlyArray<PurchaseWithItems>): PurchaseWithItems[] {
  return [...purchases].sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.purchaseTime.localeCompare(a.purchaseTime));
}

/** The purchase offered by "Repeat purchase". */
export function lastPurchase(purchases: ReadonlyArray<PurchaseWithItems>): PurchaseWithItems | null {
  return newestFirst(purchases).find((purchase) => purchase.items.length > 0) ?? null;
}

export interface FrequentItem {
  readonly productId: string;
  readonly appearances: number;
  readonly lastQuantity: number;
}

/**
 * Products bought in at least 2 of the last 6 purchases that are neither in
 * the cart nor already planned.
 */
export function frequentItems(
  purchases: ReadonlyArray<PurchaseWithItems>,
  excludedProductIds: ReadonlySet<string>,
): FrequentItem[] {
  const window = newestFirst(purchases).slice(0, LIST_SUGGESTION_CONFIG.frequentWindow);
  const stats = new Map<string, { appearances: number; lastQuantity: number; lastIndex: number }>();
  window.forEach((purchase, index) => {
    const seen = new Set<string>();
    for (const item of purchase.items) {
      if (seen.has(item.productId)) continue;
      seen.add(item.productId);
      const current = stats.get(item.productId);
      stats.set(item.productId, current
        ? { ...current, appearances: current.appearances + 1 }
        : { appearances: 1, lastQuantity: item.quantity, lastIndex: index });
    }
  });
  return [...stats.entries()]
    .filter(([productId, stat]) => !excludedProductIds.has(productId) && stat.appearances >= LIST_SUGGESTION_CONFIG.frequentMinAppearances)
    .sort(([, a], [, b]) => b.appearances - a.appearances || a.lastIndex - b.lastIndex)
    .slice(0, LIST_SUGGESTION_CONFIG.frequentLimit)
    .map(([productId, stat]) => ({ productId, appearances: stat.appearances, lastQuantity: stat.lastQuantity }));
}
