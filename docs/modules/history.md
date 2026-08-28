# Module: History

## 1. Purpose & Responsibilities
Provides billing cycle historical navigation, hierarchical category/product aggregation, occurrence inspection, and two-sheet Excel report generation.

## 2. Domain Rules
- **Cycle-First Historical Navigation**:
  - `Billing Cycle` -> `Category` -> `Aggregated Product` -> `Individual Purchase Occurrences`.
- **Product Aggregation**: Multiple shopping trips purchasing the same product in the same billing cycle are consolidated into `totalQuantity` and `totalSpentInCents` without generating artificial average unit prices.
- Category subtotal values use a fixed-width overflow marquee in the history
  description so large formatted totals remain readable without overflowing the
  category header.
- **Currency safety**: Original values remain visible forever. Only purchases with an immutable conversion snapshot participate in the cycle-currency consolidated total; the UI marks that total as partial when a foreign purchase had no quote.
- **Excel Report Structure**:
  - Filename: `grocery-cycle_{startDate}_{endDate}.xlsx`
  - Sheet 1: Summary with category subtotals and cycle budget breakdown.
  - Sheet 2: Details with individual occurrence records including UUID, date, time, quantity, currency, and unit price.

## 3. Public API & Use Cases
- `GetCycleHistoryUseCase`
- `GetCycleDetailsUseCase`
- `ExportCycleXlsxUseCase`
- `DeletePurchaseUseCase` removes a complete purchase.
- `DeletePurchaseItemUseCase` removes one item and removes the parent purchase only when no items remain.

## 4. Testing
Covered by `tests/unit/HistoryAggregator.test.ts` and `tests/integration/XlsxCycleExporter.test.ts`.
