# Testing Strategy & Test Suites

## 1. Test Pyramid

| Level | Scope | Tools | Focus |
| :--- | :--- | :--- | :--- |
| **Unit Tests** | Pure domain rules | Jest, `ts-jest` | Date boundary math, Money arithmetic, History aggregator, Retention policy, Duplicate detector, Backup validator |
| **Integration Tests** | Infrastructure & use cases | Jest, Memory DB driver | SQLite repositories, atomic transactions, Excel generator, JSON backup export/import round-trips |
| **Component / UI Tests** | Presentation & reactivity | Jest, React Native Testing Library | Reactive store updates, decimal quantity inputs, live cycle projection, internationalization |

## 2. Test Suites Summary
- `tests/unit/CycleResolver.test.ts`: 14 tests covering all 28/29/30/31-day month boundaries, leap years, and month clamping.
- `tests/unit/Money.test.ts`: Integer arithmetic, decimal multiplication, locale-aware multi-currency formatting (including zero, cents, thousands and negatives), and input parsing.
- `tests/unit/Calculators.test.ts`: Item totals, purchase totals, cycle metrics, and exceeded budget logic.
- `tests/unit/HistoryAggregator.test.ts`: Category grouping, product aggregation, and occurrence listings.
- `tests/unit/CycleRetentionPolicy.test.ts`: Active cycle + 6 previous cycle window enforcement.
- `tests/unit/ChangeCycleClosingDayUseCase.test.ts`: Rule-change reassignment,
  stable purchase IDs, interval reuse/creation, and idempotency.
- `tests/unit/DuplicatePurchaseDetector.test.ts`: RFC4122 UUID duplicate detection.
- `tests/unit/ImportMerge.test.ts`: Backup schema version checks and merge plan calculations.
- `tests/integration/DatabaseRepositories.test.ts`: SQLite repository CRUD, relationships, and transaction rollbacks.
- `tests/integration/CycleRecalculation.test.ts`: SQLite persistence of cycle
  reassignment without changing purchase history.
- `tests/integration/XlsxCycleExporter.test.ts`: Two-sheet Excel workbook structure validation.
- `tests/integration/BackupExportImport.test.ts`: JSON backup export, parsing, and data integrity.
- `tests/integration/ApplicationUseCases.test.ts`: Full end-to-end grocery shopping lifecycle.
- `tests/components/PurchaseDraftReactivity.test.ts`: Reactive checklist, decimal math, and live projections.
- `tests/components/Internationalization.test.ts`: Interface translation and strict user domain text preservation.

## 3. Running Tests
```bash
# Run all test suites
npm test

# Run tests with code coverage
npm run test:coverage
```
