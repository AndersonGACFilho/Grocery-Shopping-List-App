# Module: Products

Product prices are stored in integer cents with `lastPriceCurrencyCode`, so a
price from an older BRL or USD purchase is not relabeled when preferences change.

## 1. Purpose & Responsibilities
Maintains the recurring product catalog, last paid price suggestions, last purchase timestamps, and historical price progression across shopping trips.

## 2. Domain Rules
- **Product Entity**: `id`, `name`, `categoryId`, `lastPriceInCents`, `lastPurchaseDate`, `createdAt`, `updatedAt`.
- **Last Price Suggestion**: When a product is checked in a new shopping trip, its latest paid price is automatically suggested.
- **Price History**: Price history entries are derived from retained purchase records, ordered descending by purchase date and time.
- **Persistence Across Retention**: A product's `lastPriceInCents` and `lastPurchaseDate` belong to the product entity and remain intact even when old historical cycles leave the retention window.

## 3. Public API & Use Cases
- `GetProductsUseCase`
- `CreateProductUseCase`
- `UpdateProductUseCase`
- `DeleteProductUseCase`
- `GetProductPriceHistoryUseCase`

## 4. Persistence
Stored in `products` table in SQLite via `SqliteProductRepository`.

## 5. Testing
Covered by integration tests in `tests/integration/DatabaseRepositories.test.ts` and `tests/integration/ApplicationUseCases.test.ts`.
