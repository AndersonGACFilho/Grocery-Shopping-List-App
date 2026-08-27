# Module: Purchases

## 1. Purpose & Responsibilities
Provides the shopping trip checklist interface, decimal quantity support (e.g. 1.5 kg, 0.25 kg), real-time cart calculations, currency-aware inputs, and atomic multi-table finalization transactions.

## 2. Domain Rules
- **Decimal Quantities**: Quantities strictly support decimal inputs for products sold by weight or fraction.
- **Real-Time Total Calculation**:
  - `itemTotalInCents = Math.round(quantity * unitPriceInCents)`
  - `purchaseTotalInCents = sum(itemTotals)`
- **Atomic Finalization Transaction**:
  - Validates purchase items (`quantity > 0`, `unitPrice >= 0`).
  - Resolves active billing cycle from purchase date.
  - Inserts `Purchase` with RFC4122 UUID v4.
  - Captures the selected `CurrencyCode` immutably on the purchase.
  - Inserts all `PurchaseItem` records.
  - Updates each product's `lastPriceInCents` and `lastPurchaseDate`.
  - Executes inside a single ACID database transaction with automatic rollback on error.

## 3. Public API & Use Cases
- `FinalizePurchaseUseCase`
- `GetPlannedPurchaseItemsUseCase`, `SavePlannedPurchaseItemUseCase`, and
  `RemovePlannedPurchaseItemUseCase` own durable unfinished intentions.
- `GetRecentlyPurchasedProductsUseCase` derives distinct products from the four
  latest purchases, retaining the latest occurrence order and suggested price.
- `BuildPurchaseProductSectionsUseCase` is the sole owner of the section
  precedence: **Selected > Planned > Recently purchased > Other products**.

## 3.1 Planning semantics

A plan is created only by an explicit quantity or price edit while a product is
not selected. Suggested quantity `1` and the last paid price are never plans.
Selecting a planned product retains its values and leaves the plan persisted;
unselecting it restores the Planned section. A successful finalization consumes
only plans for products actually purchased, inside the same transaction as the
purchase and product price updates. Clearing the draft never deletes plans.

## 4. Persistence
Completed data is stored in `purchases` and `purchase_items` via
`SqlitePurchaseRepository`. Unfinished intentions are stored independently in
`planned_purchase_items` via `SqlitePlannedPurchaseRepository`, introduced by
non-destructive migration `006_planned_purchase_items`.

The original purchase currency is persisted immutably. When it differs from the cycle currency, Frankfurter is queried only at finalization; a recent local cache may be used offline. Failure to obtain a quote never prevents saving the purchase.

## 5. Testing
Covered by unit tests in `tests/unit/Calculators.test.ts`,
`tests/unit/PurchasePlanningUseCases.test.ts`, component tests in
`tests/components/PurchaseDraftReactivity.test.ts`, and migration integration
tests in `tests/integration/DatabaseMigrationsUpgrade.test.ts`.
