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

### Migration 007 additions (markets, prices, lists, cart)

New nullable columns on existing tables:

| Table | Column | Description |
|:--|:--|:--|
| `categories` | `ipca_category_id` TEXT | IPCA node used to deflate the category's prices |
| `products` | `measure_unit` TEXT NOT NULL DEFAULT `'un'` | `un`, `kg` or `l` |
| `products` | `package_size` REAL, `package_unit` TEXT | Optional package content (`g`, `kg`, `ml`, `l`) |
| `products` | `ipca_category_id` TEXT | IPCA node chosen for the product (usually a subitem) |
| `purchases` | `shopping_list_id` TEXT | List in use when the purchase was made |
| `purchases` | `market_id` TEXT | Market confirmed by the user |
| `purchases` | `latitude`, `longitude` REAL | Position read during the purchase, if any |
| `purchase_items` | `is_unplanned` INTEGER NOT NULL DEFAULT 0 | 1 when added outside the list in use |

### `markets`
| Column | Type | Description |
|:--|:--|:--|
| `id` | TEXT PK | UUID |
| `name` | TEXT NOT NULL | User content, never translated |
| `latitude`, `longitude` | REAL | Median of confirmed purchase positions |
| `osm_id` | TEXT | OpenStreetMap element, e.g. `node/123` |
| `created_at`, `updated_at` | TEXT | ISO 8601 |

### `market_corrections`
`id`, `latitude`, `longitude`, `rejected_market_id`, `created_at`: a place where the user rejected a suggested market.

### `shopping_lists` / `shopping_list_items`
| Column | Description |
|:--|:--|
| `shopping_lists.status` | `draft`, `shopping` (in use) or `completed` |
| `shopping_lists.base_list_id` | List it was duplicated from |
| `shopping_lists.times_used`, `last_used_at` | Usage, for recommendations |
| `shopping_list_items.list_id`, `product_id`, `quantity` (REAL), `position` | Items in order |

### `price_records`
| Column | Type | Description |
|:--|:--|:--|
| `id` | TEXT PK | Purchase item id for purchase prices; UUID for shelf checks |
| `product_id`, `market_id`, `purchase_id` | TEXT | Market and purchase are nullable |
| `source` | TEXT | `purchase` or `shelf_check` |
| `unit_price_in_minor_units` | INTEGER | Shelf price as paid |
| `currency_code` | TEXT | Original currency; never converted |
| `quantity` | REAL | Quantity bought |
| `measure_unit`, `package_size`, `package_unit` | | Snapshot of the product's unit data at the time |
| `normalized_price_in_minor_units`, `normalized_unit` | INTEGER, TEXT | Price per `kg`, `l` or `un` |
| `promotion_flag` | INTEGER | NULL = not informed, 1 = promotion, 0 = confirmed regular price |
| `price_condition` | TEXT | `loyalty`, `multibuy`, `wholesale` or NULL |
| `recorded_on`, `created_at` | TEXT | Price date (YYYY-MM-DD) and timestamp |

Price records are not removed by cycle retention.

### `inflation_index` / `ipca_categories`
- **`inflation_index`** caches monthly variations. Its id is `<table>:<region>:<category>:<YYYY-MM>`; `table_id` is `7060` (IPCA) or `7062` (IPCA-15), and the variation is kept as a decimal string (`monthly_rate`).
- **`ipca_categories`** caches the IPCA classification tree (`id`, hierarchical `code`, `name`, `level`, `parent_code`) built from IBGE metadata.

### `market_lookup_queue`
Positions waiting for OpenStreetMap candidates.
- Columns: `purchase_id`, `latitude`, `longitude`, `accuracy`, `status` (`pending`, `candidates`, `resolved`, `expired`), `candidates_json`, `attempts`, `next_attempt_at`.

### `cart_items` / `cart_session`
The purchase in progress, restored after a restart.
- **`cart_items`**: `id` = product id, `quantity`, `unit_price_in_minor_units`, `promotion_flag`, `price_condition`.
- **`cart_session`**: a single row `id = 'current'` with the list, market, position and accuracy, `purchase_date`, `currency_code` and the pending `lookup_id`.

### `app_settings`
Key/value settings of the markets module: GPS recognition radius, comparison radius (`markets.comparisonRadiusKm`: kilometers or `unlimited`), OSM consent, Home, IPCA region, ignored IPCA suggestions, promotion answers.
