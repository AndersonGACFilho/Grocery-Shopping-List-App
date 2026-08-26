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

## Invariant
Database schema updates must NEVER drop tables or delete user data. Migrations must be additive, backward-compatible, and covered by automated tests.
