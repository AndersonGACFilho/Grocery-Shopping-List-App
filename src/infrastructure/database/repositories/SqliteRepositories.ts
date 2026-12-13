import {
  WalletRepository,
  CycleRepository,
  CategoryRepository,
  ProductRepository,
  PurchaseRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import {
  Wallet,
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
  PurchaseItem,
  ProductOccurrence,
  MeasureUnit,
  PackageUnit,
} from '../../../core/domain/entities';
import { CurrencyCode } from '../../../core/money/Money';
import { ExchangeConversionStatus, ExchangeRateSnapshot, ExchangeUnavailableReason } from '../../../core/exchange/ExchangeRate';
import { DatabaseDriver } from '../driver/DatabaseDriver';

type PurchaseRow = {
  id: string; cycle_id: string; purchase_date: string; purchase_time: string;
  source_instance_id?: string | null; total_in_cents: number; currency_code?: string | null; created_at: string;
  cycle_currency_code?: string | null; original_total_in_minor_units?: number | null;
  converted_total_in_minor_units?: number | null; exchange_conversion_status?: string | null;
  exchange_unavailable_reason?: string | null; exchange_rate?: string | null;
  exchange_rate_source_currency?: string | null; exchange_rate_target_currency?: string | null;
  exchange_rate_reference_date?: string | null; exchange_rate_fetched_at?: string | null;
  exchange_rate_provider?: string | null; exchange_rate_source?: string | null;
  shopping_list_id?: string | null; market_id?: string | null; latitude?: number | null; longitude?: number | null;
};

type PurchaseItemRow = {
  id: string; purchase_id: string; product_id: string; quantity: number;
  unit_price_in_cents: number; total_in_cents: number; is_unplanned?: number | null;
};

function purchaseItemFromRow(row: PurchaseItemRow): PurchaseItem {
  return {
    id: row.id,
    purchaseId: row.purchase_id,
    productId: row.product_id,
    quantity: row.quantity,
    unitPriceInCents: row.unit_price_in_cents,
    totalInCents: row.total_in_cents,
    isUnplanned: row.is_unplanned === 1,
  };
}

function purchaseFromRow(p: PurchaseRow, items: PurchaseItem[]): PurchaseWithItems {
  return {
    id: p.id,
    cycleId: p.cycle_id,
    purchaseDate: p.purchase_date,
    purchaseTime: p.purchase_time,
    sourceInstanceId: p.source_instance_id ?? null,
    totalInCents: p.total_in_cents,
    currencyCode: (p.currency_code || 'BRL') as CurrencyCode,
    originalCurrency: (p.currency_code || 'BRL') as CurrencyCode,
    originalTotalInMinorUnits: p.original_total_in_minor_units ?? p.total_in_cents,
    cycleCurrency: (p.cycle_currency_code || 'BRL') as CurrencyCode,
    convertedTotalInMinorUnits: p.converted_total_in_minor_units ?? null,
    exchangeConversionStatus: (p.exchange_conversion_status || 'not_required') as ExchangeConversionStatus,
    exchangeUnavailableReason: (p.exchange_unavailable_reason as ExchangeUnavailableReason | null) ?? null,
    exchangeRateSnapshot: exchangeSnapshotFromRow(p),
    shoppingListId: p.shopping_list_id ?? null,
    marketId: p.market_id ?? null,
    latitude: p.latitude ?? null,
    longitude: p.longitude ?? null,
    createdAt: p.created_at,
    items,
  };
}

type CategoryRow = { id: string; name: string; ipca_category_id?: string | null; created_at: string; updated_at: string };

function categoryFromRow(r: CategoryRow): Category {
  return { id: r.id, name: r.name, ipcaCategoryId: r.ipca_category_id ?? null, createdAt: r.created_at, updatedAt: r.updated_at };
}

type ProductRow = {
  id: string; name: string; category_id: string;
  last_price_in_cents?: number | null; last_price_currency_code?: string | null; last_purchase_date?: string | null;
  measure_unit?: string | null; package_size?: number | null; package_unit?: string | null; ipca_category_id?: string | null;
  created_at: string; updated_at: string;
};

function productFromRow(r: ProductRow): Product {
  return {
    id: r.id,
    name: r.name,
    categoryId: r.category_id,
    lastPriceInCents: r.last_price_in_cents ?? null,
    lastPriceCurrencyCode: (r.last_price_currency_code as Product['lastPriceCurrencyCode']) ?? null,
    lastPurchaseDate: r.last_purchase_date ?? null,
    measureUnit: (r.measure_unit as MeasureUnit | null) ?? 'un',
    packageSize: r.package_size ?? null,
    packageUnit: (r.package_unit as PackageUnit | null) ?? null,
    ipcaCategoryId: r.ipca_category_id ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function exchangeSnapshotFromRow(row: PurchaseRow): ExchangeRateSnapshot | null {
  if (!row.exchange_rate || !row.exchange_rate_source_currency || !row.exchange_rate_target_currency || !row.exchange_rate_reference_date || !row.exchange_rate_fetched_at || !row.exchange_rate_provider) return null;
  return {
    sourceCurrency: row.exchange_rate_source_currency as CurrencyCode,
    targetCurrency: row.exchange_rate_target_currency as CurrencyCode,
    rate: row.exchange_rate,
    referenceDate: row.exchange_rate_reference_date,
    fetchedAt: row.exchange_rate_fetched_at,
    provider: row.exchange_rate_provider,
    source: row.exchange_rate_source === 'cache' ? 'cache' : 'remote',
  };
}

// ==================== Wallet Repository ====================
export class SqliteWalletRepository implements WalletRepository {
  constructor(private driver: DatabaseDriver) {}

  async getWallet(): Promise<Wallet | null> {
    const rows = await this.driver.query<{
      id: string;
      name: string;
      default_budget_in_cents: number;
      cycle_start_day: number;
      created_at: string;
      updated_at: string;
      currency_code?: string | null;
    }>('SELECT * FROM wallets');

    if (rows.length === 0 || !rows[0]) return null;

    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      defaultBudgetInCents: r.default_budget_in_cents,
      cycleStartDay: r.cycle_start_day,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      currencyCode: (r.currency_code as Wallet['currencyCode']) ?? 'BRL',
    };
  }

  async saveWallet(wallet: Wallet): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO wallets (id, name, default_budget_in_cents, cycle_start_day, currency_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        wallet.id,
        wallet.name,
        wallet.defaultBudgetInCents,
      wallet.cycleStartDay,
        wallet.currencyCode ?? 'BRL',
        wallet.createdAt,
        wallet.updatedAt,
      ]
    );
  }
}

// ==================== Cycle Repository ====================
export class SqliteCycleRepository implements CycleRepository {
  constructor(private driver: DatabaseDriver) {}

  async getCycleById(id: string): Promise<BillingCycle | null> {
    const rows = await this.driver.query<{
      id: string;
      wallet_id: string;
      start_date: string;
      end_date: string;
      budget_in_cents: number;
      created_at: string;
      currency_code?: string | null;
    }>('SELECT * FROM billing_cycles WHERE id = ?', [id]);

    if (rows.length === 0 || !rows[0]) return null;
    const r = rows[0];
    return {
      id: r.id,
      walletId: r.wallet_id,
      startDate: r.start_date,
      endDate: r.end_date,
      budgetInCents: r.budget_in_cents,
      createdAt: r.created_at,
      currencyCode: (r.currency_code as BillingCycle['currencyCode']) ?? 'BRL',
    };
  }

  async getAllCycles(): Promise<BillingCycle[]> {
    const rows = await this.driver.query<{
      id: string;
      wallet_id: string;
      start_date: string;
      end_date: string;
      budget_in_cents: number;
      created_at: string;
      currency_code?: string | null;
    }>('SELECT * FROM billing_cycles ORDER BY start_date DESC');

    return rows.map((r) => ({
      id: r.id,
      walletId: r.wallet_id,
      startDate: r.start_date,
      endDate: r.end_date,
      budgetInCents: r.budget_in_cents,
      createdAt: r.created_at,
      currencyCode: (r.currency_code as BillingCycle['currencyCode']) ?? 'BRL',
    }));
  }

  async createCycle(cycle: BillingCycle): Promise<void> {
    await this.driver.execute(
      `INSERT INTO billing_cycles (id, wallet_id, start_date, end_date, budget_in_cents, currency_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        cycle.id,
        cycle.walletId,
        cycle.startDate,
        cycle.endDate,
        cycle.budgetInCents,
        cycle.currencyCode ?? 'BRL',
        cycle.createdAt,
      ]
    );
  }

  async updateCycle(cycle: BillingCycle): Promise<void> {
    await this.driver.execute(
      `UPDATE billing_cycles
       SET start_date = ?, end_date = ?, budget_in_cents = ?, currency_code = ?
       WHERE id = ?`,
      [
        cycle.startDate,
        cycle.endDate,
        cycle.budgetInCents,
        cycle.currencyCode ?? 'BRL',
        cycle.id,
      ]
    );
  }

  async deleteCycles(cycleIds: ReadonlyArray<string>): Promise<void> {
    for (const id of cycleIds) {
      await this.driver.execute('DELETE FROM billing_cycles WHERE id = ?', [id]);
    }
  }
}

// ==================== Category Repository ====================
export class SqliteCategoryRepository implements CategoryRepository {
  constructor(private driver: DatabaseDriver) {}

  async getAllCategories(): Promise<Category[]> {
    const rows = await this.driver.query<CategoryRow>('SELECT * FROM categories ORDER BY name ASC');
    return rows.map(categoryFromRow);
  }

  async getCategoryById(id: string): Promise<Category | null> {
    const rows = await this.driver.query<CategoryRow>('SELECT * FROM categories WHERE id = ?', [id]);
    return rows[0] ? categoryFromRow(rows[0]) : null;
  }

  async saveCategory(category: Category): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO categories (id, name, ipca_category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [category.id, category.name, category.ipcaCategoryId ?? null, category.createdAt, category.updatedAt]
    );
  }

  async saveCategories(categories: ReadonlyArray<Category>): Promise<void> {
    for (const c of categories) {
      await this.saveCategory(c);
    }
  }

  async deleteCategory(id: string): Promise<void> {
    await this.driver.execute('DELETE FROM categories WHERE id = ?', [id]);
  }
}

// ==================== Product Repository ====================
export class SqliteProductRepository implements ProductRepository {
  constructor(private driver: DatabaseDriver) {}

  async getAllProducts(): Promise<Product[]> {
    const rows = await this.driver.query<ProductRow>('SELECT * FROM products ORDER BY name ASC');
    return rows.map(productFromRow);
  }

  async getProductById(id: string): Promise<Product | null> {
    const rows = await this.driver.query<ProductRow>('SELECT * FROM products WHERE id = ?', [id]);
    return rows[0] ? productFromRow(rows[0]) : null;
  }

  async saveProduct(product: Product): Promise<void> {
    await this.driver.execute(
      `INSERT OR REPLACE INTO products (id, name, category_id, last_price_in_cents, last_price_currency_code, last_purchase_date, measure_unit, package_size, package_unit, ipca_category_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        product.id,
        product.name,
        product.categoryId,
        product.lastPriceInCents ?? null,
        product.lastPriceCurrencyCode ?? null,
        product.lastPurchaseDate ?? null,
        product.measureUnit ?? 'un',
        product.packageSize ?? null,
        product.packageUnit ?? null,
        product.ipcaCategoryId ?? null,
        product.createdAt,
        product.updatedAt,
      ]
    );
  }

  async saveProducts(products: ReadonlyArray<Product>): Promise<void> {
    for (const p of products) {
      await this.saveProduct(p);
    }
  }

  async deleteProduct(id: string): Promise<void> {
    await this.driver.execute('DELETE FROM products WHERE id = ?', [id]);
  }

  async updateLastPrice(
    productId: string,
    lastPriceInCents: number,
    lastPurchaseDate: string,
    currencyCode?: import('../../../core/money/Money').CurrencyCode
  ): Promise<void> {
    await this.driver.execute(
      `UPDATE products SET last_price_in_cents = ?, last_price_currency_code = ?, last_purchase_date = ?, updated_at = ? WHERE id = ?`,
      [lastPriceInCents, currencyCode ?? 'BRL', lastPurchaseDate, new Date().toISOString(), productId]
    );
  }
}

// ==================== Purchase Repository ====================
export class SqlitePurchaseRepository implements PurchaseRepository {
  constructor(private driver: DatabaseDriver) {}

  private async itemsOf(purchaseId: string): Promise<PurchaseItem[]> {
    const rows = await this.driver.query<PurchaseItemRow>('SELECT * FROM purchase_items WHERE purchase_id = ?', [purchaseId]);
    return rows.map(purchaseItemFromRow);
  }

  async getPurchasesByCycleId(cycleId: string): Promise<PurchaseWithItems[]> {
    const purchaseRows = await this.driver.query<PurchaseRow>('SELECT * FROM purchases WHERE cycle_id = ? ORDER BY purchase_date DESC, purchase_time DESC', [cycleId]);
    const result: PurchaseWithItems[] = [];
    for (const p of purchaseRows) {
      result.push(purchaseFromRow(p, await this.itemsOf(p.id)));
    }
    return result;
  }

  async getAllPurchases(): Promise<PurchaseWithItems[]> {
    const purchaseRows = await this.driver.query<PurchaseRow>('SELECT * FROM purchases ORDER BY purchase_date DESC, purchase_time DESC');
    const itemRows = await this.driver.query<PurchaseItemRow>('SELECT * FROM purchase_items');
    const itemsByPurchaseId = new Map<string, PurchaseItem[]>();
    for (const row of itemRows) {
      const items = itemsByPurchaseId.get(row.purchase_id) ?? [];
      items.push(purchaseItemFromRow(row));
      itemsByPurchaseId.set(row.purchase_id, items);
    }
    return purchaseRows.map((p) => purchaseFromRow(p, itemsByPurchaseId.get(p.id) ?? []));
  }

  async getPurchaseById(id: string): Promise<PurchaseWithItems | null> {
    const purchaseRows = await this.driver.query<PurchaseRow>('SELECT * FROM purchases WHERE id = ?', [id]);
    const p = purchaseRows[0];
    return p ? purchaseFromRow(p, await this.itemsOf(p.id)) : null;
  }

  async getExistingPurchaseUuids(): Promise<Set<string>> {
    const rows = await this.driver.query<{ id: string }>('SELECT id FROM purchases');
    return new Set(rows.map((r) => r.id));
  }

  async savePurchaseWithItems(purchase: PurchaseWithItems): Promise<void> {
    const snapshot = purchase.exchangeRateSnapshot;
    await this.driver.execute(
      `INSERT OR REPLACE INTO purchases (id, cycle_id, purchase_date, purchase_time, source_instance_id, total_in_cents, currency_code, cycle_currency_code, original_total_in_minor_units, converted_total_in_minor_units, exchange_conversion_status, exchange_unavailable_reason, exchange_rate, exchange_rate_source_currency, exchange_rate_target_currency, exchange_rate_reference_date, exchange_rate_fetched_at, exchange_rate_provider, exchange_rate_source, shopping_list_id, market_id, latitude, longitude, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        purchase.id,
        purchase.cycleId,
        purchase.purchaseDate,
        purchase.purchaseTime,
        purchase.sourceInstanceId ?? null,
        purchase.totalInCents,
        purchase.originalCurrency ?? purchase.currencyCode ?? 'BRL',
        purchase.cycleCurrency ?? 'BRL',
        purchase.originalTotalInMinorUnits ?? purchase.totalInCents,
        purchase.convertedTotalInMinorUnits ?? null,
        purchase.exchangeConversionStatus ?? 'not_required',
        purchase.exchangeUnavailableReason ?? null,
        snapshot?.rate ?? null,
        snapshot?.sourceCurrency ?? null,
        snapshot?.targetCurrency ?? null,
        snapshot?.referenceDate ?? null,
        snapshot?.fetchedAt ?? null,
        snapshot?.provider ?? null,
        snapshot?.source ?? null,
        purchase.shoppingListId ?? null,
        purchase.marketId ?? null,
        purchase.latitude ?? null,
        purchase.longitude ?? null,
        purchase.createdAt,
      ]
    );

    for (const item of purchase.items) {
      await this.driver.execute(
        `INSERT OR REPLACE INTO purchase_items (id, purchase_id, product_id, quantity, unit_price_in_cents, total_in_cents, is_unplanned)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.purchaseId,
          item.productId,
          item.quantity,
          item.unitPriceInCents,
          item.totalInCents,
          Number(item.isUnplanned ?? false),
        ]
      );
    }
  }

  async updatePurchaseMarket(purchaseId: string, marketId: string | null): Promise<void> {
    await this.driver.execute('UPDATE purchases SET market_id = ? WHERE id = ?', [marketId, purchaseId]);
  }

  async updatePurchaseCycleId(purchaseId: string, cycleId: string): Promise<void> {
    await this.driver.execute(
      'UPDATE purchases SET cycle_id = ? WHERE id = ?',
      [cycleId, purchaseId],
    );
  }

  async savePurchasesWithItems(purchases: ReadonlyArray<PurchaseWithItems>): Promise<void> {
    for (const p of purchases) {
      await this.savePurchaseWithItems(p);
    }
  }

  async deletePurchase(id: string): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute('DELETE FROM purchase_items WHERE purchase_id = ?', [id]);
      await transaction.execute('DELETE FROM purchases WHERE id = ?', [id]);
    });
  }

  async deletePurchaseItem(purchaseId: string, productId: string): Promise<void> {
    await this.driver.transaction(async (transaction) => {
      await transaction.execute(
        'DELETE FROM purchase_items WHERE purchase_id = ? AND product_id = ?',
        [purchaseId, productId]
      );
      const remaining = await transaction.query<{ id: string; total_in_cents: number }>(
        'SELECT id, total_in_cents FROM purchase_items WHERE purchase_id = ?',
        [purchaseId]
      );
      if (remaining.length === 0) {
        await transaction.execute('DELETE FROM purchases WHERE id = ?', [purchaseId]);
        return;
      }

      // The purchase total is denormalized for fast history queries; keep it
      // consistent with its remaining items before committing the deletion.
      const updatedTotalInCents = remaining.reduce(
        (total, item) => total + item.total_in_cents,
        0,
      );
      await transaction.execute(
        'UPDATE purchases SET total_in_cents = ? WHERE id = ?',
        [updatedTotalInCents, purchaseId],
      );
    });
  }

  async getProductPriceHistory(productId: string): Promise<ProductOccurrence[]> {
    const itemRows = await this.driver.query<{
      id: string;
      purchase_id: string;
      product_id: string;
      quantity: number;
      unit_price_in_cents: number;
      total_in_cents: number;
    }>('SELECT * FROM purchase_items WHERE product_id = ?', [productId]);

    if (itemRows.length === 0) return [];

    const occurrences: ProductOccurrence[] = [];

    for (const item of itemRows) {
      const purchase = await this.getPurchaseById(item.purchase_id);
      if (purchase) {
        occurrences.push({
          purchaseId: purchase.id,
          productId: productId,
          purchaseDate: purchase.purchaseDate,
          purchaseTime: purchase.purchaseTime,
          quantity: item.quantity,
          unitPriceInCents: item.unit_price_in_cents,
          itemTotalInCents: item.total_in_cents,
          currencyCode: purchase.currencyCode,
        });
      }
    }

    // Sort descending (most recent first)
    return occurrences.sort((a, b) => {
      const cmp = b.purchaseDate.localeCompare(a.purchaseDate);
      if (cmp !== 0) return cmp;
      return b.purchaseTime.localeCompare(a.purchaseTime);
    });
  }

  async updateExchangeConversion(purchaseId: string, purchase: PurchaseWithItems): Promise<void> {
    const snapshot = purchase.exchangeRateSnapshot;
    await this.driver.execute(
      `UPDATE purchases SET cycle_currency_code = ?, original_total_in_minor_units = ?, converted_total_in_minor_units = ?, exchange_conversion_status = ?, exchange_unavailable_reason = ?, exchange_rate = ?, exchange_rate_source_currency = ?, exchange_rate_target_currency = ?, exchange_rate_reference_date = ?, exchange_rate_fetched_at = ?, exchange_rate_provider = ?, exchange_rate_source = ? WHERE id = ?`,
      [purchase.cycleCurrency ?? 'BRL', purchase.originalTotalInMinorUnits ?? purchase.totalInCents, purchase.convertedTotalInMinorUnits ?? null, purchase.exchangeConversionStatus ?? 'not_required', purchase.exchangeUnavailableReason ?? null, snapshot?.rate ?? null, snapshot?.sourceCurrency ?? null, snapshot?.targetCurrency ?? null, snapshot?.referenceDate ?? null, snapshot?.fetchedAt ?? null, snapshot?.provider ?? null, snapshot?.source ?? null, purchaseId],
    );
  }
}
