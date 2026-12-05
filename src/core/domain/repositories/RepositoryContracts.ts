import {
  Wallet,
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
  ProductOccurrence,
  PlannedPurchaseItem,
  Market,
  MarketCorrection,
  ShoppingList,
  PriceRecord,
  CartItem,
  CartSession,
  MarketLookup,
} from '../entities';
import { MonthlyRate } from '../../pricing/Deflator';
import { IpcaNode } from '../../pricing/IpcaTree';
import { CurrencyCode } from '../../money/Money';
import { ExchangeRateRepository } from '../../exchange/ExchangeRate';

export interface WalletRepository {
  getWallet(): Promise<Wallet | null>;
  saveWallet(wallet: Wallet): Promise<void>;
}

export interface CycleRepository {
  getCycleById(id: string): Promise<BillingCycle | null>;
  getAllCycles(): Promise<BillingCycle[]>;
  createCycle(cycle: BillingCycle): Promise<void>;
  updateCycle(cycle: BillingCycle): Promise<void>;
  deleteCycles(cycleIds: ReadonlyArray<string>): Promise<void>;
}

export interface CategoryRepository {
  getAllCategories(): Promise<Category[]>;
  getCategoryById(id: string): Promise<Category | null>;
  saveCategory(category: Category): Promise<void>;
  saveCategories(categories: ReadonlyArray<Category>): Promise<void>;
  deleteCategory(id: string): Promise<void>;
}

export interface ProductRepository {
  getAllProducts(): Promise<Product[]>;
  getProductById(id: string): Promise<Product | null>;
  saveProduct(product: Product): Promise<void>;
  saveProducts(products: ReadonlyArray<Product>): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  updateLastPrice(productId: string, lastPriceInCents: number, lastPurchaseDate: string, currencyCode?: CurrencyCode): Promise<void>;
}

/** Persistence boundary for a user's unfinished purchase intentions. */
export interface PlannedPurchaseRepository {
  getAll(): Promise<PlannedPurchaseItem[]>;
  getByProductId(productId: string): Promise<PlannedPurchaseItem | null>;
  save(item: PlannedPurchaseItem): Promise<void>;
  deleteByProductId(productId: string): Promise<void>;
  deleteByProductIds(productIds: ReadonlyArray<string>): Promise<void>;
  deleteAll(): Promise<void>;
}

export interface PurchaseRepository {
  getPurchasesByCycleId(cycleId: string): Promise<PurchaseWithItems[]>;
  getAllPurchases(): Promise<PurchaseWithItems[]>;
  getPurchaseById(id: string): Promise<PurchaseWithItems | null>;
  getExistingPurchaseUuids(): Promise<Set<string>>;
  savePurchaseWithItems(purchase: PurchaseWithItems): Promise<void>;
  updatePurchaseCycleId(purchaseId: string, cycleId: string): Promise<void>;
  savePurchasesWithItems(purchases: ReadonlyArray<PurchaseWithItems>): Promise<void>;
  deletePurchase(id: string): Promise<void>;
  deletePurchaseItem(purchaseId: string, productId: string): Promise<void>;
  getProductPriceHistory(productId: string): Promise<ProductOccurrence[]>;
  updateExchangeConversion(purchaseId: string, purchase: PurchaseWithItems): Promise<void>;
  updatePurchaseMarket(purchaseId: string, marketId: string | null): Promise<void>;
}

export interface MarketRepository {
  getAll(): Promise<Market[]>;
  getById(id: string): Promise<Market | null>;
  save(market: Market): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface MarketCorrectionRepository {
  getAll(): Promise<MarketCorrection[]>;
  save(correction: MarketCorrection): Promise<void>;
  deleteByMarketId(marketId: string): Promise<void>;
}

export interface ShoppingListRepository {
  getAll(): Promise<ShoppingList[]>;
  getById(id: string): Promise<ShoppingList | null>;
  /** Saves the list and replaces its items. */
  save(list: ShoppingList): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface PriceRecordRepository {
  getAll(): Promise<PriceRecord[]>;
  getByProductId(productId: string): Promise<PriceRecord[]>;
  getByMarketId(marketId: string): Promise<PriceRecord[]>;
  getByPurchaseId(purchaseId: string): Promise<PriceRecord[]>;
  save(record: PriceRecord): Promise<void>;
  saveMany(records: ReadonlyArray<PriceRecord>): Promise<void>;
  updatePromotionFlag(id: string, promotionFlag: boolean | null): Promise<void>;
  /** Retroactively attributes a purchase's prices to a market. */
  assignMarketToPurchase(purchaseId: string, marketId: string | null): Promise<void>;
  reassignMarket(fromMarketId: string, toMarketId: string | null): Promise<void>;
  delete(id: string): Promise<void>;
  deleteByPurchaseId(purchaseId: string): Promise<void>;
  deleteByPurchaseAndProduct(purchaseId: string, productId: string): Promise<void>;
  deleteByProductId(productId: string): Promise<void>;
}

/** The purchase in progress, persisted so it survives app restarts. */
export interface CartRepository {
  getItems(): Promise<CartItem[]>;
  saveItem(item: CartItem): Promise<void>;
  removeItem(productId: string): Promise<void>;
  getSession(): Promise<CartSession | null>;
  saveSession(session: CartSession): Promise<void>;
  /** Empties the cart and its session. */
  clear(): Promise<void>;
}

export interface InflationIndexRepository {
  getRates(): Promise<MonthlyRate[]>;
  saveRates(rates: ReadonlyArray<MonthlyRate>, fetchedAt: string): Promise<void>;
  getNodes(): Promise<IpcaNode[]>;
  /** Replaces the cached IPCA classification. */
  replaceNodes(nodes: ReadonlyArray<IpcaNode>, fetchedAt: string): Promise<void>;
  getNodesFetchedAt(): Promise<string | null>;
}

export interface MarketLookupQueueRepository {
  getAll(): Promise<MarketLookup[]>;
  getById(id: string): Promise<MarketLookup | null>;
  save(lookup: MarketLookup): Promise<void>;
  delete(id: string): Promise<void>;
}

/** Small key-value store for feature settings that live in the database. */
export interface SettingsRepository {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type { ExchangeRateRepository };
