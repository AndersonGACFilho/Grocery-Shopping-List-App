import { DatabaseDriver } from '../driver/DatabaseDriver';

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
];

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
