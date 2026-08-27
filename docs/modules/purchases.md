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

## 4. Persistence
Stored in `purchases` and `purchase_items` tables via `SqlitePurchaseRepository`.

The original purchase currency is persisted immutably. When it differs from the cycle currency, Frankfurter is queried only at finalization; a recent local cache may be used offline. Failure to obtain a quote never prevents saving the purchase.

## 5. Testing
Covered by unit tests in `tests/unit/Calculators.test.ts` and component tests in `tests/components/PurchaseDraftReactivity.test.ts`.
