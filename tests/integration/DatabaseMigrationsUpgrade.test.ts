import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { migrations, runMigrations } from '../../src/infrastructure/database/migrations/migrations';

const LEGACY_IDS = {
  wallet: 'wallet-v1',
  cycle: 'cycle-v1',
  category: 'category-v1',
  product: 'product-v1',
  purchase: 'purchase-v1',
  item: 'item-v1',
} as const;

async function createLegacyDatabase(version: number): Promise<MemoryDatabaseDriver> {
  const driver = new MemoryDatabaseDriver();
  await driver.execute('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  const initialMigration = migrations[0]!;
  await initialMigration.up(driver);
  await driver.execute(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
    [initialMigration.version, initialMigration.name, '2026-01-01T00:00:00.000Z']
  );

  await driver.execute(
    'INSERT INTO wallets (id, name, default_budget_in_cents, cycle_start_day, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [LEGACY_IDS.wallet, 'Mercado', 120000, 10, '2026-01-01', '2026-01-01']
  );
  await driver.execute(
    'INSERT INTO billing_cycles (id, wallet_id, start_date, end_date, budget_in_cents, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [LEGACY_IDS.cycle, LEGACY_IDS.wallet, '2026-01-10', '2026-02-09', 120000, '2026-01-10']
  );
  await driver.execute(
    'INSERT INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    [LEGACY_IDS.category, 'Mercearia', '2026-01-01', '2026-01-01']
  );
  await driver.execute(
    'INSERT INTO products (id, name, category_id, last_price_in_cents, last_purchase_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [LEGACY_IDS.product, 'Arroz', LEGACY_IDS.category, 2490, '2026-01-11', '2026-01-01', '2026-01-01']
  );
  await driver.execute(
    'INSERT INTO purchases (id, cycle_id, purchase_date, purchase_time, source_instance_id, total_in_cents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [LEGACY_IDS.purchase, LEGACY_IDS.cycle, '2026-01-11', '12:00:00', 'device-v1', 5000, '2026-01-11']
  );
  await driver.execute(
    'INSERT INTO purchase_items (id, purchase_id, product_id, quantity, unit_price_in_cents, total_in_cents) VALUES (?, ?, ?, ?, ?, ?)',
    [LEGACY_IDS.item, LEGACY_IDS.purchase, LEGACY_IDS.product, 2, 2500, 5000]
  );

  for (const migration of migrations.filter((candidate) => candidate.version > 1 && candidate.version <= version)) {
    await migration.up(driver);
    await driver.execute(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      [migration.version, migration.name, '2026-01-01T00:00:00.000Z']
    );
  }
  return driver;
}

describe('incremental SQLite schema upgrades', () => {
  it.each([1, 2, 3, 6])('preserves historical records when upgrading v%s directly to the current schema', async (legacyVersion) => {
    const driver = await createLegacyDatabase(legacyVersion);

    await runMigrations(driver);

    const [wallet] = await driver.query<Record<string, unknown>>('SELECT * FROM wallets WHERE id = ?', [LEGACY_IDS.wallet]);
    const [cycle] = await driver.query<Record<string, unknown>>('SELECT * FROM billing_cycles WHERE id = ?', [LEGACY_IDS.cycle]);
    const [product] = await driver.query<Record<string, unknown>>('SELECT * FROM products WHERE id = ?', [LEGACY_IDS.product]);
    const [purchase] = await driver.query<Record<string, unknown>>('SELECT * FROM purchases WHERE id = ?', [LEGACY_IDS.purchase]);
    const [item] = await driver.query<Record<string, unknown>>('SELECT * FROM purchase_items WHERE id = ?', [LEGACY_IDS.item]);
    const applied = await driver.query<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version ASC');

    expect(applied.map((migration) => migration.version)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(wallet).toMatchObject({ id: LEGACY_IDS.wallet, default_budget_in_cents: 120000, currency_code: 'BRL' });
    expect(cycle).toMatchObject({ id: LEGACY_IDS.cycle, budget_in_cents: 120000, currency_code: 'BRL' });
    expect(product).toMatchObject({ id: LEGACY_IDS.product, last_price_in_cents: 2490 });
    expect(await driver.query('SELECT * FROM planned_purchase_items')).toEqual([]);
    expect(purchase).toMatchObject({ id: LEGACY_IDS.purchase, total_in_cents: 5000, currency_code: 'BRL' });
    expect(item).toMatchObject({ id: LEGACY_IDS.item, quantity: 2, unit_price_in_cents: 2500, total_in_cents: 5000 });
    expect(product).toMatchObject({ measure_unit: 'un', package_size: null, ipca_category_id: null });
    expect(purchase).toMatchObject({ market_id: null, shopping_list_id: null });
  });

  it('backfills one price record per legacy purchase item, without a market', async () => {
    const driver = await createLegacyDatabase(6);

    await runMigrations(driver);

    const records = await driver.query<Record<string, unknown>>('SELECT * FROM price_records');
    expect(records).toEqual([expect.objectContaining({
      id: LEGACY_IDS.item,
      product_id: LEGACY_IDS.product,
      purchase_id: LEGACY_IDS.purchase,
      market_id: null,
      source: 'purchase',
      unit_price_in_minor_units: 2500,
      normalized_price_in_minor_units: 2500,
      normalized_unit: 'un',
      currency_code: 'BRL',
      recorded_on: '2026-01-11',
    })]);
    for (const table of ['markets', 'shopping_lists', 'shopping_list_items', 'cart_items', 'cart_session', 'market_lookup_queue', 'inflation_index', 'ipca_categories', 'market_corrections', 'app_settings']) {
      expect(await driver.query(`SELECT * FROM ${table}`)).toEqual([]);
    }
  });

  it('initializes an empty database at the current schema', async () => {
    const driver = new MemoryDatabaseDriver();

    await runMigrations(driver);

    const applied = await driver.query<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version ASC');
    expect(applied.map((migration) => migration.version)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
