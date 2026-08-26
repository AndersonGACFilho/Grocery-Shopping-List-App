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
