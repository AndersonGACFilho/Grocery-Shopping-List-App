import {
  Wallet,
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
  ProductOccurrence,
  PlannedPurchaseItem,
} from '../entities';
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
}

export type { ExchangeRateRepository };
