# Module: Products

Product prices are stored in integer cents with `lastPriceCurrencyCode`, so a
price from an older BRL or USD purchase is not relabeled when preferences change.

## 1. Purpose & Responsibilities
Maintains the recurring product catalog, last paid price suggestions, last purchase timestamps, and historical price progression across shopping trips.

## 2. Domain Rules
- **Product Entity**: `id`, `name`, `categoryId`, `lastPriceInCents`, `lastPurchaseDate`, `createdAt`, `updatedAt`.
- **Last Price Suggestion**: When a product is checked in a new shopping trip, its latest paid price is automatically suggested.
- **Price History**: Price history entries are derived from retained purchase records, ordered descending by purchase date and time.
- **Unit and package (migration 007)**:
  - `measureUnit` is how the product is sold: `un`, `kg` or `l`, default `un`.
  - `packageSize` + `packageUnit` (`g`, `kg`, `ml`, `l`) is the optional content of a unit. It must be greater than zero (`InvalidPackageError`).
  - They let prices be compared per kg or L (see [Markets](markets.md)).
- **IPCA node**: `ipcaCategoryId` chooses the official price index used to deflate the product's prices. A suggestion from the name appears at the top of the picker, and "Use the category's" is the default.
- **Persistence Across Retention**: A product's `lastPriceInCents` and `lastPurchaseDate` belong to the product entity and remain intact even when old historical cycles leave the retention window.

## 3. Public API & Use Cases
- `GetProductsUseCase`
- `CreateProductUseCase`
- `UpdateProductUseCase`
- `DeleteProductUseCase`
- `GetProductPriceHistoryUseCase`
- `SetProductMeasureUseCase`, `SetProductIpcaCategoryUseCase` (markets module)

## 4. Persistence
Stored in `products` table in SQLite via `SqliteProductRepository`.

## 5. Product form and compact presentation

- Product forms use the shared keyboard-aware `AppModal`: the header remains
  available and the body scrolls when the keyboard reduces visible space.
- Category selection is a state within the product form, not a nested native
  modal. The product draft remains intact while users search and choose a
  category.
- Compact rows keep product name, category, and price in that order. Long
  single-line values use the shared overflow policy when appropriate; expanded
  details always show complete wrapping text. User-created names are never
  translated.
- The Products tab has a "Products | Markets" switch. The product form adds
  "Sold by", package content and the IPCA picker (`ProductPricingFields`).
  Expanded products offer "Prices by market" (`ProductPriceHistoryScreen`).

## 6. Testing
Covered by integration tests in `tests/integration/DatabaseRepositories.test.ts` and `tests/integration/ApplicationUseCases.test.ts`.
