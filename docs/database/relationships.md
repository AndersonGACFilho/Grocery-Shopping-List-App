# Database Relationships & Indexes

## 1. Relational Model

```mermaid
erDiagram
    WALLETS ||--o{ BILLING_CYCLES : contains
    BILLING_CYCLES ||--o{ PURCHASES : consolidates
    PURCHASES ||--|{ PURCHASE_ITEMS : contains
    PRODUCTS ||--o{ PURCHASE_ITEMS : referenced_by
    CATEGORIES ||--o{ PRODUCTS : groups

    WALLETS {
        string id PK
        string name
        int default_budget_in_cents
        int cycle_start_day
    }

    BILLING_CYCLES {
        string id PK
        string wallet_id FK
        string start_date
        string end_date
        int budget_in_cents
    }

    CATEGORIES {
        string id PK
        string name
    }

    PRODUCTS {
        string id PK
        string name
        string category_id FK
        int last_price_in_cents
        string last_purchase_date
    }

    PURCHASES {
        string id PK
        string cycle_id FK
        string purchase_date
        string purchase_time
        int total_in_cents
    }

    PURCHASE_ITEMS {
        string id PK
        string purchase_id FK
        string product_id FK
        real quantity
        int unit_price_in_cents
        int total_in_cents
    }
```

## 2. Database Indexes
To maintain responsive queries over long periods of offline use:
1. `idx_cycles_wallet_id`: Lookups of cycles by wallet (`billing_cycles.wallet_id`).
2. `idx_products_category_id`: Fast category filtering in product catalog (`products.category_id`).
3. `idx_purchases_cycle_id`: Rapid cycle history aggregation (`purchases.cycle_id`).
4. `idx_purchases_date`: Chronological ordering of purchases (`purchases.purchase_date`).
5. `idx_purchase_items_purchase_id`: Retrieval of items for a purchase (`purchase_items.purchase_id`).
6. `idx_purchase_items_product_id`: Product historical price lookup (`purchase_items.product_id`).
7. `idx_shopping_list_items_list_id`: Items of a list (`shopping_list_items.list_id`).
8. `idx_price_records_product_id`: Price history of a product (`price_records.product_id`).
9. `idx_price_records_market_id`: Prices at a market (`price_records.market_id`).
10. `idx_price_records_purchase_id`: Records of a purchase, for deletion and market assignment (`price_records.purchase_id`).

## 3. Migration 007 relationships

The new references are logical, not enforced foreign keys, so deleting a market or a list never cascades into history:

- `purchases.market_id` → `markets.id` and `price_records.market_id` → `markets.id`. Deleting a market sets both to NULL; purchases and prices are kept.
- `purchases.shopping_list_id` → `shopping_lists.id`. Kept as history when the list is deleted.
- `shopping_list_items.list_id` → `shopping_lists.id`, replaced as a whole when a list is saved.
- `price_records.purchase_id` → `purchases.id`. Deleting a purchase or one of its items deletes the matching records. Cycle retention does not.
- `price_records.product_id` → `products.id`. Deleting a product deletes its records.
- `cart_session.shopping_list_id` / `market_id` and `market_lookup_queue.purchase_id` point to the purchase in progress or to a finalized purchase.
