import { CurrencyCode, MoneyInCents } from '../money/Money';
import { ExchangeConversionStatus, ExchangeRateSnapshot, ExchangeUnavailableReason } from '../exchange/ExchangeRate';

export interface Wallet {
  readonly id: string;
  readonly name: string;
  readonly defaultBudgetInCents: MoneyInCents;
  readonly cycleStartDay: number; // 1 to 31
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly currencyCode?: CurrencyCode;
}

export interface BillingCycle {
  readonly id: string;
  readonly walletId: string;
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string; // YYYY-MM-DD
  readonly budgetInCents: MoneyInCents;
  /** Currency used for the cycle budget and its primary summary. */
  readonly currencyCode?: CurrencyCode;
  readonly createdAt: string;
}

export interface Category {
  readonly id: string;
  readonly name: string;
  /** IPCA classification node used to deflate this category's prices. */
  readonly ipcaCategoryId?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** How a product is sold: by unit, or by weight/volume at the shelf. */
export type MeasureUnit = 'un' | 'kg' | 'l';
/** Declared package content unit for products sold by unit. */
export type PackageUnit = 'g' | 'kg' | 'ml' | 'l';
/** Unit every price is normalized to before it is compared. */
export type NormalizedUnit = 'kg' | 'l' | 'un';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly categoryId: string;
  readonly lastPriceInCents?: MoneyInCents | null;
  readonly lastPriceCurrencyCode?: CurrencyCode | null;
  readonly lastPurchaseDate?: string | null; // YYYY-MM-DD
  /** Absent on legacy rows and backups: treated as 'un'. */
  readonly measureUnit?: MeasureUnit;
  readonly packageSize?: number | null;
  readonly packageUnit?: PackageUnit | null;
  /** IPCA classification node chosen for this product (usually a subitem). */
  readonly ipcaCategoryId?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * A persisted, explicit shopping intention. It is deliberately separate from
 * Product (catalogue) and PurchaseItem (immutable history).
 */
export interface PlannedPurchaseItem {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents | null;
  readonly currencyCode: CurrencyCode | null;
  readonly quantityWasExplicitlyEdited: boolean;
  readonly priceWasExplicitlyEdited: boolean;
  readonly updatedAt: string;
}

export interface Purchase {
  readonly id: string; // UUID
  readonly cycleId: string;
  readonly purchaseDate: string; // YYYY-MM-DD
  readonly purchaseTime: string; // HH:MM:SS
  readonly sourceInstanceId?: string | null;
  readonly totalInCents: MoneyInCents;
  /** Currency captured at finalization; absent on legacy backups means BRL. */
  readonly currencyCode?: CurrencyCode;
  /** Immutable original purchase currency; `currencyCode` is retained for legacy data. */
  readonly originalCurrency?: CurrencyCode;
  readonly originalTotalInMinorUnits?: MoneyInCents;
  /** Immutable cycle currency captured at finalization. */
  readonly cycleCurrency?: CurrencyCode;
  readonly convertedTotalInMinorUnits?: MoneyInCents | null;
  readonly exchangeConversionStatus?: ExchangeConversionStatus;
  readonly exchangeUnavailableReason?: ExchangeUnavailableReason | null;
  readonly exchangeRateSnapshot?: ExchangeRateSnapshot | null;
  /** Shopping list in use when the purchase was made, if any. */
  readonly shoppingListId?: string | null;
  /** Market confirmed by the user; never assigned automatically. */
  readonly marketId?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly createdAt: string;
}

export interface PurchaseItem {
  readonly id: string;
  readonly purchaseId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly totalInCents: MoneyInCents;
  /** True when the item was added outside the shopping list in use. */
  readonly isUnplanned?: boolean;
}

export interface PurchaseWithItems extends Purchase {
  readonly items: ReadonlyArray<PurchaseItem>;
}

export interface ProductOccurrence {
  readonly purchaseId: string;
  readonly productId?: string;
  readonly purchaseDate: string;
  readonly purchaseTime: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  readonly itemTotalInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
}

export interface AggregatedProductSummary {
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly totalQuantity: number;
  readonly totalSpentInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
  readonly occurrences: ReadonlyArray<ProductOccurrence>;
}

export interface AggregatedCategorySummary {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly totalSpentInCents: MoneyInCents;
  readonly currencyCode?: CurrencyCode;
  readonly products: ReadonlyArray<AggregatedProductSummary>;
}

export interface CycleSummary {
  readonly cycle: BillingCycle;
  readonly purchases?: ReadonlyArray<PurchaseWithItems>;
  readonly totalSpentInCents: MoneyInCents;
  readonly remainingBudgetInCents: MoneyInCents; // can be negative when exceeded
  readonly percentageUsed: number;
  readonly isExceeded: boolean;
  readonly exceededAmountInCents: MoneyInCents;
  readonly purchaseCount: number;
  readonly categories: ReadonlyArray<AggregatedCategorySummary>;
  /** Totals kept separate per currency; no FX conversion is performed. */
  readonly currencyTotals?: ReadonlyArray<{
    readonly currencyCode: CurrencyCode;
    readonly totalSpentInCents: MoneyInCents;
  }>;
  readonly hasPartialConversion?: boolean;
  readonly unconvertedTotals?: ReadonlyArray<{
    readonly currencyCode: CurrencyCode;
    readonly totalInCents: MoneyInCents;
  }>;
}

export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

export interface GeoFix extends GeoPoint {
  /** Horizontal accuracy radius in meters reported by the device. */
  readonly accuracyMeters: number;
  readonly capturedAt: string;
}

/** A place where the user buys groceries: supermarket, mini market, fair... */
export interface Market {
  readonly id: string;
  readonly name: string;
  /** Learned as the median of confirmed purchase positions. */
  readonly latitude: number | null;
  readonly longitude: number | null;
  /** OpenStreetMap element (e.g. `node/123`) the market was created from. */
  readonly osmId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A position where the user rejected a suggested market. */
export interface MarketCorrection {
  readonly id: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly rejectedMarketId: string;
  readonly createdAt: string;
}

export type ShoppingListStatus = 'draft' | 'shopping' | 'completed';

export interface ShoppingListItem {
  readonly id: string;
  readonly listId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly position: number;
  readonly createdAt: string;
}

export interface ShoppingList {
  readonly id: string;
  readonly name: string;
  readonly status: ShoppingListStatus;
  readonly baseListId: string | null;
  readonly timesUsed: number;
  readonly lastUsedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items: ReadonlyArray<ShoppingListItem>;
}

export type PriceSource = 'purchase' | 'shelf_check';
/** Prices that only apply under a condition and never become a reference. */
export type PriceCondition = 'loyalty' | 'multibuy' | 'wholesale';

/** One observed shelf price, normalized for comparison across markets. */
export interface PriceRecord {
  readonly id: string;
  readonly productId: string;
  readonly marketId: string | null;
  readonly purchaseId: string | null;
  readonly source: PriceSource;
  readonly unitPriceInMinorUnits: MoneyInCents;
  readonly currencyCode: CurrencyCode;
  readonly quantity: number;
  readonly measureUnit: MeasureUnit;
  readonly packageSize: number | null;
  readonly packageUnit: PackageUnit | null;
  readonly normalizedPriceInMinorUnits: MoneyInCents;
  readonly normalizedUnit: NormalizedUnit;
  /** null = not informed, true = promotion, false = confirmed regular price. */
  readonly promotionFlag: boolean | null;
  readonly priceCondition: PriceCondition | null;
  readonly recordedOn: string; // YYYY-MM-DD
  readonly createdAt: string;
}

/** A product in the cart of the purchase in progress (persisted across restarts). */
export interface CartItem {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInMinorUnits: MoneyInCents;
  readonly promotionFlag: boolean | null;
  readonly priceCondition: PriceCondition | null;
  readonly updatedAt: string;
}

/** Context of the purchase in progress: list, market and where it happens. */
export interface CartSession {
  readonly shoppingListId: string | null;
  readonly marketId: string | null;
  readonly position: GeoFix | null;
  /** Explicit purchase date; null means today. */
  readonly purchaseDate: string | null;
  readonly currencyCode: CurrencyCode | null;
  /** Pending OpenStreetMap lookup for this session, if any. */
  readonly lookupId: string | null;
  readonly startedAt: string;
}

/** A shop found on OpenStreetMap near a position. */
export interface OsmPlace {
  /** OSM element, e.g. `node/123` or `way/456`. */
  readonly osmId: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  /** The OSM shop/amenity tag value, e.g. `supermarket`, `convenience`. */
  readonly kind: string;
}

export type MarketLookupStatus = 'pending' | 'candidates' | 'resolved' | 'expired';

/** A deferred OpenStreetMap name lookup for a position captured offline. */
export interface MarketLookup {
  readonly id: string;
  readonly purchaseId: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly accuracy: number;
  readonly status: MarketLookupStatus;
  readonly candidates: ReadonlyArray<OsmPlace> | null;
  readonly attempts: number;
  readonly nextAttemptAt: string;
  readonly createdAt: string;
}
