import { DatabaseDriver } from '../driver/DatabaseDriver';
import { priceRecordFromPurchaseItem } from '../../../core/domain/PriceRecordFactory';
import { insertPriceRecord } from '../repositories/priceRecordRows';
import { DEFAULT_CURRENCY, isCurrencyCode } from '../../../core/money/Money';

export interface Migration {
  readonly version: number;
  readonly name: string;
  up(driver: DatabaseDriver): Promise<void>;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    async up(driver: DatabaseDriver): Promise<void> {
      // Wallets
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS wallets (
          id TEXT PRIMARY KEY,
          name TEXT,
          default_budget_in_cents INTEGER NOT NULL,
          cycle_start_day INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // Billing Cycles
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS billing_cycles (
          id TEXT PRIMARY KEY,
          wallet_id TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          budget_in_cents INTEGER NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_cycles_wallet_id ON billing_cycles(wallet_id)`);

      // Categories
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // Products
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category_id TEXT NOT NULL,
          last_price_in_cents INTEGER,
          last_purchase_date TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id)`);

      // Purchases
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS purchases (
          id TEXT PRIMARY KEY,
          cycle_id TEXT NOT NULL,
          purchase_date TEXT NOT NULL,
          purchase_time TEXT NOT NULL,
          source_instance_id TEXT,
          total_in_cents INTEGER NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_purchases_cycle_id ON purchases(cycle_id)`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date)`);

      // Purchase Items
      await driver.execute(`
        CREATE TABLE IF NOT EXISTS purchase_items (
          id TEXT PRIMARY KEY,
          purchase_id TEXT NOT NULL,
          product_id TEXT NOT NULL,
          quantity REAL NOT NULL,
          unit_price_in_cents INTEGER NOT NULL,
          total_in_cents INTEGER NOT NULL
        )
      `);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id ON purchase_items(purchase_id)`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_purchase_items_product_id ON purchase_items(product_id)`);
    },
  },
  {
    version: 2,
    name: '002_purchase_currency',
    async up(driver: DatabaseDriver): Promise<void> {
      // Legacy rows are BRL because the original schema only supported BRL.
      await driver.execute(`ALTER TABLE purchases ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'BRL'`);
    },
  },
  {
    version: 3,
    name: '003_product_price_currency',
    async up(driver: DatabaseDriver): Promise<void> {
      await driver.execute(`ALTER TABLE products ADD COLUMN last_price_currency_code TEXT`);
    },
  },
  {
    version: 4,
    name: '004_wallet_cycle_currency',
    async up(driver: DatabaseDriver): Promise<void> {
      await driver.execute(`ALTER TABLE wallets ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'BRL'`);
      await driver.execute(`ALTER TABLE billing_cycles ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'BRL'`);
    },
  },
  {
    version: 5,
    name: '005_purchase_exchange_snapshots',
    async up(driver: DatabaseDriver): Promise<void> {
      // Existing currency_code is the original currency on legacy purchases.
      await driver.execute(`ALTER TABLE purchases ADD COLUMN cycle_currency_code TEXT NOT NULL DEFAULT 'BRL'`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN original_total_in_minor_units INTEGER`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN converted_total_in_minor_units INTEGER`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_conversion_status TEXT NOT NULL DEFAULT 'not_required'`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_unavailable_reason TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_source_currency TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_target_currency TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_reference_date TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_fetched_at TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_provider TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN exchange_rate_source TEXT`);
      await driver.execute(`UPDATE purchases SET original_total_in_minor_units = total_in_cents WHERE original_total_in_minor_units IS NULL`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS exchange_rates (
        source_currency TEXT NOT NULL,
        target_currency TEXT NOT NULL,
        rate TEXT NOT NULL,
        reference_date TEXT NOT NULL,
        fetched_at TEXT NOT NULL,
        provider TEXT NOT NULL,
        PRIMARY KEY (source_currency, target_currency)
      )`);
    },
  },
  {
    version: 6,
    name: '006_planned_purchase_items',
    async up(driver: DatabaseDriver): Promise<void> {
      await driver.execute(`CREATE TABLE IF NOT EXISTS planned_purchase_items (
        product_id TEXT PRIMARY KEY,
        quantity REAL NOT NULL,
        unit_price_in_cents INTEGER,
        currency_code TEXT,
        quantity_explicitly_edited INTEGER NOT NULL,
        price_explicitly_edited INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
      )`);
    },
  },
  {
    version: 7,
    name: '007_shopping_lists_markets_prices',
    async up(driver: DatabaseDriver): Promise<void> {
      await driver.execute(`CREATE TABLE IF NOT EXISTS markets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        osm_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS market_corrections (
        id TEXT PRIMARY KEY,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        rejected_market_id TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS shopping_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        base_list_id TEXT,
        times_used INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS shopping_list_items (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        position INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_shopping_list_items_list_id ON shopping_list_items(list_id)`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS price_records (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        market_id TEXT,
        purchase_id TEXT,
        source TEXT NOT NULL,
        unit_price_in_minor_units INTEGER NOT NULL,
        currency_code TEXT NOT NULL,
        quantity REAL NOT NULL,
        measure_unit TEXT NOT NULL,
        package_size REAL,
        package_unit TEXT,
        normalized_price_in_minor_units INTEGER NOT NULL,
        normalized_unit TEXT NOT NULL,
        promotion_flag INTEGER,
        price_condition TEXT,
        recorded_on TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_price_records_product_id ON price_records(product_id)`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_price_records_market_id ON price_records(market_id)`);
      await driver.execute(`CREATE INDEX IF NOT EXISTS idx_price_records_purchase_id ON price_records(purchase_id)`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS inflation_index (
        id TEXT PRIMARY KEY,
        table_id TEXT NOT NULL,
        region TEXT NOT NULL,
        category_id TEXT NOT NULL,
        month TEXT NOT NULL,
        monthly_rate TEXT NOT NULL,
        fetched_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS ipca_categories (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        level TEXT NOT NULL,
        parent_code TEXT,
        fetched_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS market_lookup_queue (
        id TEXT PRIMARY KEY,
        purchase_id TEXT,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        accuracy REAL NOT NULL,
        status TEXT NOT NULL,
        candidates_json TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS cart_items (
        id TEXT PRIMARY KEY,
        quantity REAL NOT NULL,
        unit_price_in_minor_units INTEGER NOT NULL,
        promotion_flag INTEGER,
        price_condition TEXT,
        updated_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS cart_session (
        id TEXT PRIMARY KEY,
        shopping_list_id TEXT,
        market_id TEXT,
        latitude REAL,
        longitude REAL,
        accuracy REAL,
        position_captured_at TEXT,
        purchase_date TEXT,
        currency_code TEXT,
        lookup_id TEXT,
        started_at TEXT NOT NULL
      )`);
      await driver.execute(`CREATE TABLE IF NOT EXISTS app_settings (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN shopping_list_id TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN market_id TEXT`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN latitude REAL`);
      await driver.execute(`ALTER TABLE purchases ADD COLUMN longitude REAL`);
      await driver.execute(`ALTER TABLE purchase_items ADD COLUMN is_unplanned INTEGER NOT NULL DEFAULT 0`);
      await driver.execute(`ALTER TABLE products ADD COLUMN measure_unit TEXT NOT NULL DEFAULT 'un'`);
      await driver.execute(`ALTER TABLE products ADD COLUMN package_size REAL`);
      await driver.execute(`ALTER TABLE products ADD COLUMN package_unit TEXT`);
      await driver.execute(`ALTER TABLE products ADD COLUMN ipca_category_id TEXT`);
      await driver.execute(`ALTER TABLE categories ADD COLUMN ipca_category_id TEXT`);
      await backfillPriceRecords(driver);
    },
  },
];

/**
 * Seeds price history from existing purchases. Legacy products have no unit
 * data, so prices are per unit, and the market is unknown (null).
 */
async function backfillPriceRecords(driver: DatabaseDriver): Promise<void> {
  const purchases = await driver.query<{ id: string; purchase_date: string; currency_code: string | null; created_at: string }>(
    'SELECT id, purchase_date, currency_code, created_at FROM purchases',
  );
  const byId = new Map(purchases.map((purchase) => [purchase.id, purchase]));
  const items = await driver.query<{ id: string; purchase_id: string; product_id: string; quantity: number; unit_price_in_cents: number; total_in_cents: number }>(
    'SELECT * FROM purchase_items',
  );
  for (const item of items) {
    const purchase = byId.get(item.purchase_id);
    if (!purchase || !(item.unit_price_in_cents > 0)) continue;
    await insertPriceRecord(driver, priceRecordFromPurchaseItem(
      {
        purchaseDate: purchase.purchase_date,
        marketId: null,
        currencyCode: isCurrencyCode(purchase.currency_code) ? purchase.currency_code : DEFAULT_CURRENCY,
        createdAt: purchase.created_at,
      },
      {
        id: item.id,
        purchaseId: item.purchase_id,
        productId: item.product_id,
        quantity: item.quantity,
        unitPriceInCents: item.unit_price_in_cents,
        totalInCents: item.total_in_cents,
      },
      null,
    ));
  }
}

/**
 * Executes all pending database migrations in a transaction.
 */
export async function runMigrations(driver: DatabaseDriver): Promise<void> {
  await driver.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `);

  const appliedRows = await driver.query<{ version: number }>(`
    SELECT version FROM schema_migrations ORDER BY version ASC
  `);
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  for (const migration of migrations) {
    if (!appliedVersions.has(migration.version)) {
      await driver.transaction(async (tx) => {
        await migration.up(tx);
        await tx.execute(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
          [migration.version, migration.name, new Date().toISOString()]
        );
      });
    }
  }
}
