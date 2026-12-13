import { Market, PriceRecord, Product, PurchaseWithItems, ShoppingList, ShoppingListItem } from '../entities';
import { priceRecordFromPurchaseItem } from '../PriceRecordFactory';

/** What the device already holds of the schema v4 sections. */
export interface ExistingMarketData {
  readonly markets: ReadonlyArray<Market>;
  readonly shoppingListIds: ReadonlySet<string>;
  readonly priceRecordIds: ReadonlySet<string>;
}

export const NO_MARKET_DATA: ExistingMarketData = {
  markets: [],
  shoppingListIds: new Set(),
  priceRecordIds: new Set(),
};

export interface MarketMergeResult {
  readonly marketsToInsert: ReadonlyArray<Market>;
  /** backup market id → local market id. */
  readonly marketIdMapping: ReadonlyMap<string, string>;
}

/**
 * Markets match by id, then by OpenStreetMap element. They never match by
 * name: two branches of the same chain are different markets with different
 * prices, and merging them would corrupt the price comparison.
 */
export function planMarketMerge(incoming: ReadonlyArray<Market>, existing: ReadonlyArray<Market>): MarketMergeResult {
  const localIds = new Set(existing.map((market) => market.id));
  const byOsmId = new Map(existing.filter((market) => market.osmId).map((market) => [market.osmId as string, market.id]));
  const marketIdMapping = new Map<string, string>();
  const marketsToInsert: Market[] = [];

  for (const market of incoming) {
    const matchedId = localIds.has(market.id) ? market.id : market.osmId ? byOsmId.get(market.osmId) : undefined;
    if (matchedId) {
      marketIdMapping.set(market.id, matchedId);
      continue;
    }
    marketsToInsert.push(market);
    marketIdMapping.set(market.id, market.id);
    localIds.add(market.id);
    if (market.osmId) byOsmId.set(market.osmId, market.id);
  }
  return { marketsToInsert, marketIdMapping };
}

/**
 * Lists match by id only; a list the device already has keeps its local
 * version. An imported list is never "in use": that state belongs to the cart
 * of the device it came from.
 */
export function planShoppingListMerge(
  incoming: ReadonlyArray<ShoppingList>,
  existingIds: ReadonlySet<string>,
  resolveProductId: (productId: string) => string | null,
): ShoppingList[] {
  const seen = new Set(existingIds);
  const listsToInsert: ShoppingList[] = [];
  for (const list of incoming) {
    if (seen.has(list.id)) continue;
    seen.add(list.id);
    const productIds = new Set<string>();
    const items: ShoppingListItem[] = [];
    for (const item of [...list.items].sort((a, b) => a.position - b.position)) {
      const productId = resolveProductId(item.productId);
      // Two backup products can resolve to the same local product: keep the first.
      if (!productId || productIds.has(productId)) continue;
      productIds.add(productId);
      items.push({ ...item, listId: list.id, productId, position: items.length });
    }
    listsToInsert.push({ ...list, status: list.status === 'shopping' ? 'draft' : list.status, items });
  }
  return listsToInsert;
}

interface PriceRecordMergeInput {
  readonly incoming: ReadonlyArray<PriceRecord>;
  readonly existingIds: ReadonlySet<string>;
  /** Purchases being imported, already remapped to local products and markets. */
  readonly importedPurchases: ReadonlyArray<PurchaseWithItems>;
  readonly resolveProductId: (productId: string) => string | null;
  readonly resolveMarketId: (marketId: string | null) => string | null;
  readonly productById: (productId: string) => Product | null;
}

/**
 * Price records are idempotent by id. A purchase item's record reuses the
 * item id, so the records of imported purchases that the backup does not
 * carry (schema v1–v3) are derived here exactly as the migration backfill
 * does, and importing the same data again inserts nothing.
 */
export function planPriceRecordMerge(input: PriceRecordMergeInput): PriceRecord[] {
  const taken = new Set(input.existingIds);
  const records: PriceRecord[] = [];
  const add = (record: PriceRecord) => {
    if (taken.has(record.id)) return;
    taken.add(record.id);
    records.push(record);
  };

  for (const record of input.incoming) {
    const productId = input.resolveProductId(record.productId);
    if (productId) add({ ...record, productId, marketId: input.resolveMarketId(record.marketId) });
  }
  for (const purchase of input.importedPurchases) {
    for (const item of purchase.items) {
      if (item.unitPriceInCents > 0) add(priceRecordFromPurchaseItem(purchase, item, input.productById(item.productId)));
    }
  }
  return records;
}
