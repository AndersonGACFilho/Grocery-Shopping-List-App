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
  - Records the confirmed market, the list in use and the position, if any (`marketId`, `shoppingListId`, `latitude`, `longitude`), and marks items added outside the list (`isUnplanned`).
  - Writes one `price_record` per item with a positive price, carrying the promotion flag and price condition chosen in the cart.
  - Marks the list in use as `completed` and increments `timesUsed`.
  - Clears the persistent cart.
  - Executes inside a single ACID database transaction with automatic rollback on error.
- **After finalization** (`AfterPurchaseFinalizedUseCase`, outside the transaction, so it can never undo the purchase):
  - confirms or reclassifies earlier probable promotions (V filter);
  - stores the new probable promotions;
  - learns the market position;
  - invalidates the price model.
- **Persistent cart**:
  - Every change to the cart (item, quantity, price, promotion chip) and to its session (list, market, position, purchase date, currency) is written through a serial queue (`usePurchaseDraftStore`).
  - On start the cart is restored, with the snackbar "Purchase in progress restored".
  - Use cases that rewrite the session await `whenSaved()` first.
- **Removing an item** from the cart is a swipe (or the "Remove" accessibility action) with an Undo snackbar.
- **Deleting a purchase or a purchase item** also deletes its price records and invalidates the price model.

## 3. Public API & Use Cases
- `FinalizePurchaseUseCase`
- `RestoreCartUseCase`, `SaveCartItemUseCase`, `RemoveCartItemUseCase`,
  `UpdateCartSessionUseCase`, `ClearCartUseCase` (persistent cart,
  `CartUseCases.ts`).
- Shopping lists, market suggestion and price hints shown on the Purchase
  screen belong to [Shopping Lists](shopping-lists.md) and [Markets](markets.md).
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
unselecting it restores the Planned section. A successful finalization clears
all plans inside the same transaction as the purchase and product price updates.
Clearing the draft never deletes plans.

## 4. Persistence
Completed data is stored in `purchases` and `purchase_items` via
`SqlitePurchaseRepository`. Unfinished intentions are stored independently in
`planned_purchase_items` via `SqlitePlannedPurchaseRepository`, introduced by
non-destructive migration `006_planned_purchase_items`. The cart in progress
is stored in `cart_items` and `cart_session` (migration 007).

The original purchase currency is persisted immutably. When it differs from the cycle currency, Frankfurter is queried at finalization; the local cache is accepted only when it was fetched on the current calendar day. The app refreshes all supported currency pairs at startup and after closing a purchase. Failure to obtain a quote never prevents saving the purchase.

## 5. Testing
Covered by unit tests in `tests/unit/Calculators.test.ts`,
`tests/unit/PurchasePlanningUseCases.test.ts`, component tests in
`tests/components/PurchaseDraftReactivity.test.ts`, and migration integration
tests in `tests/integration/DatabaseMigrationsUpgrade.test.ts`. The persistent
cart and the market/list/price extensions of finalization are covered by
`tests/integration/CartPersistence.test.ts`,
`tests/integration/FinalizePurchaseWithMarkets.test.ts`,
`tests/integration/DeletePurchaseItem.test.ts` and
`tests/components/PurchaseDraftPromotions.test.ts`.

## 6. Checklist presentation

Collapsed checklist rows present **Product → Category → Price** on one
responsive line. The price retains its viewport space while name and category
may truncate/overflow according to ADR 021. Selected, Planned, Recently
purchased, and Other products are all split into category sections, so rows do
not repeat their category name. The four top-level headings remain fixed, and
each category can be collapsed without changing its products or their plans.
Selected, Planned, and Recently purchased categories start expanded; Other
categories start collapsed.
Product and category labels are trimmed for display, while stored values remain
unchanged.
The inline category area reserves approximately 30% of the item row; long
category names scroll within that fixed area instead of resizing the price or
product columns.
Primary section boundaries use a neutral line separator; selected cards retain
their green state independently.
Expansion is presentation state only: an item may
be expanded before it is selected for the checklist, and selecting it is never
required to edit its planned details. The product name and category remain in
the compact row/header; the expanded area contains only the controls and any
applicable last-price reference. When a row is opened, the
checklist scrolls that row into the focused visible area. If an edit converts
an unselected item into a plan and it moves to the Planned section, the list
follows that same product after the section is updated.

The sticky purchase footer keeps all financial information visible in a compact
two-column summary and uses the design system medium button target (48dp). The
scroll-list bottom inset reserves its space so the final rows remain reachable.

The header keeps the **Clear cart** action visible in every state. It is
disabled when no item is selected and enabled as soon as the draft contains an
item; opening product details alone does not change the cart.

Plans are temporary to the current shopping session. Finalizing any non-empty
cart clears all persisted planned items atomically with the saved purchase;
there is no per-item manual clear action.
