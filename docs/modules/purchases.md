# Module: Purchases

## 1. Purpose & Responsibilities
Provides the shopping trip checklist interface, decimal quantity support (e.g. 1.5 kg, 0.25 kg), real-time cart calculations, and atomic multi-table finalization transactions.

## 2. Domain Rules
- **Decimal Quantities**: Quantities strictly support decimal inputs for products sold by weight or fraction.
- **Real-Time Total Calculation**:
  - `itemTotalInCents = Math.round(quantity * unitPriceInCents)`
  - `purchaseTotalInCents = sum(itemTotals)`
- **Atomic Finalization Transaction**:
  - Validates purchase items (`quantity > 0`, `unitPrice >= 0`).
  - Resolves active billing cycle from purchase date.
  - Inserts `Purchase` with RFC4122 UUID v4.
  - Inserts all `PurchaseItem` records.
  - Updates each product's `lastPriceInCents` and `lastPurchaseDate`.
  - Executes inside a single ACID database transaction with automatic rollback on error.

## 3. Public API & Use Cases
- `FinalizePurchaseUseCase`

## 4. Persistence
Stored in `purchases` and `purchase_items` tables via `SqlitePurchaseRepository`.

## 5. Testing
Covered by unit tests in `tests/unit/Calculators.test.ts` and component tests in `tests/components/PurchaseDraftReactivity.test.ts`.
