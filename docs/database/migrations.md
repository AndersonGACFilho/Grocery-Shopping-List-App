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
