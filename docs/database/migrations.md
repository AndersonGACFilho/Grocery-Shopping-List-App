# Database Migrations

Schema updates are managed via versioned migration objects and executed inside a database transaction upon application bootstrap.

## Migration Tracking
The `schema_migrations` table records applied versions:
```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
```

## Migration Index
- `001_initial_schema`:
  - Creates `wallets`, `billing_cycles`, `categories`, `products`, `purchases`, `purchase_items`.
  - Creates all 6 performance indexes.
- `002_purchase_currency`: Adds immutable currency to purchases.
- `003_product_price_currency`: Adds currency to the latest catalog price.
- `004_wallet_cycle_currency`: Snapshots currency on wallets and cycles.
- `005_purchase_exchange_snapshots`: Adds immutable conversion fields and the exchange-rate cache. Existing purchases are backfilled as BRL originals and remain valid without a conversion.
- `006_planned_purchase_items`: Adds explicit planned purchase items.
- `007_shopping_lists_markets_prices`: Adds markets, price records, shopping lists, the persistent cart, the IPCA cache and the market lookup queue, and backfills price records from existing purchase items.

## Invariant
Database schema updates must NEVER drop tables or delete user data. Migrations
run sequentially inside transactions, must be additive and backward-compatible,
and are covered by v1/v2/v3-to-current upgrade tests. A migration failure is
propagated to the application; it is never recovered by deleting the database.
# Migration 002 — Purchase currency

Adds `purchases.currency_code` with default `BRL`. Existing records are
therefore interpreted safely as Brazilian Real, preserving their original
semantics.

# Migration 003 — Product last-price currency

Adds `products.last_price_currency_code`, preserving the currency associated
with the catalog's most recent paid price.

# Migration 004 — Wallet and cycle currency

Adds a currency snapshot to wallets and billing cycles so a later preference
change cannot relabel historical budgets.
# 006 - Planned purchase items

Creates `planned_purchase_items` without altering or recreating existing tables.
Each row records explicit quantity/price edits before an item is selected. The
table is intentionally separate from `products` (catalogue) and `purchase_items`
(immutable history), and starts empty for every upgrade.

# 007 - Shopping lists, markets and prices

- **New tables:** `markets`, `market_corrections`, `shopping_lists`, `shopping_list_items`, `price_records`, `inflation_index`, `ipca_categories`, `market_lookup_queue`, `cart_items`, `cart_session`, `app_settings`.
- **New columns:** nullable columns are added to `purchases`, `purchase_items`, `products` and `categories` (see [schema](schema.md)). No table is recreated.
- **Backfill:** each existing purchase item with a positive price becomes a `price_record` with the same id, an unknown market and per-unit prices (legacy products have no unit data). Because the id is the item id, deriving it again (a legacy backup import) is idempotent.
