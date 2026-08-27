# Database Schema Documentation

The database is built on SQLite with ACID transaction support.

## Tables Definition

### `wallets`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Unique wallet identifier |
| `name` | TEXT | | Wallet title (e.g. "Groceries") |
| `default_budget_in_cents` | INTEGER | NOT NULL | Default cycle budget in integer cents |
| `cycle_start_day` | INTEGER | NOT NULL | Cycle turnover day between 1 and 31 |
| `created_at` | TEXT | NOT NULL | ISO 8601 creation timestamp |
| `updated_at` | TEXT | NOT NULL | ISO 8601 update timestamp |

### `billing_cycles`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Deterministic cycle ID (`cycle_YYYY-MM-DD_YYYY-MM-DD`) |
| `wallet_id` | TEXT | NOT NULL | Reference to wallet |
| `start_date` | TEXT | NOT NULL | Inclusive start date (YYYY-MM-DD) |
| `end_date` | TEXT | NOT NULL | Inclusive end date (YYYY-MM-DD) |
| `budget_in_cents` | INTEGER | NOT NULL | Budget snapshot for this cycle |
| `created_at` | TEXT | NOT NULL | ISO 8601 creation timestamp |

### `categories`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Unique category UUID |
| `name` | TEXT | NOT NULL | User-created category name |
| `created_at` | TEXT | NOT NULL | ISO 8601 timestamp |
| `updated_at` | TEXT | NOT NULL | ISO 8601 timestamp |

### `products`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Unique product UUID |
| `name` | TEXT | NOT NULL | Product name |
| `category_id` | TEXT | NOT NULL | Reference to category |
| `last_price_in_cents` | INTEGER | NULLABLE | Most recent unit price in cents |
| `last_purchase_date` | TEXT | NULLABLE | Date of most recent purchase |
| `created_at` | TEXT | NOT NULL | ISO 8601 timestamp |
| `updated_at` | TEXT | NOT NULL | ISO 8601 timestamp |

### `purchases`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | RFC4122 UUID v4 |
| `cycle_id` | TEXT | NOT NULL | Assigned billing cycle ID |
| `purchase_date` | TEXT | NOT NULL | Date of purchase (YYYY-MM-DD) |
| `purchase_time` | TEXT | NOT NULL | Time of purchase (HH:MM:SS) |
| `source_instance_id` | TEXT | NULLABLE | Source device ID |
| `total_in_cents` | INTEGER | NOT NULL | Total purchase amount in cents |
| `created_at` | TEXT | NOT NULL | ISO 8601 timestamp |

### `purchase_items`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Unique item UUID |
| `purchase_id` | TEXT | NOT NULL | Reference to purchase |
| `product_id` | TEXT | NOT NULL | Reference to product |
| `quantity` | REAL | NOT NULL | Purchased quantity (decimal supported) |
| `unit_price_in_cents` | INTEGER | NOT NULL | Unit price paid in cents |
| `total_in_cents` | INTEGER | NOT NULL | Item total in cents |

### Currency and exchange additions

`wallets.currency_code` is the persisted default currency and
`billing_cycles.currency_code` is the immutable cycle snapshot. Purchases keep
their original currency in the existing `currency_code` column plus migration
005 conversion fields: `cycle_currency_code`, `original_total_in_minor_units`,
`converted_total_in_minor_units`, status/reason and immutable quote metadata.

### `exchange_rates`
| Column                               | Type  | Description                           |
|:-------------------------------------|:------|:--------------------------------------|
| `source_currency`, `target_currency` | TEXT  | Cached conversion pair                |
| `rate`                               | TEXT  | Exact decimal rate string             |
| `reference_date`, `fetched_at`       | TEXT  | Quote provenance and cache freshness  |
| `provider`                           | TEXT  | Source adapter, currently Frankfurter |
