# Module: Wallet

## 1. Purpose & Responsibilities
Manages the user's spending wallet, planned budget per billing cycle, cycle turnover day configuration, and dashboard metric calculations (total spent, remaining budget, percentage used, exceeded state).

## 2. Non-Responsibilities
- Does not directly execute shopping trip purchases (handled by `purchases` module).
- Does not export spreadsheets (handled by `history` module).

## 3. Domain Concepts
- **Wallet**: The primary budget entity holding `name`, `defaultBudgetInCents`, and `cycleStartDay`.
- **Budget Snapshot**: When a new billing cycle begins, it takes an immutable snapshot of `wallet.defaultBudgetInCents`. Subsequent modifications to the wallet's default budget apply to future cycles and do not alter past cycle snapshots.
- **Turnover rule changes**: Updating `cycleStartDay` recalculates the current
  interval and immediately affected purchases in one transaction. Purchases
  keep their IDs and immutable data; finalized cycles outside that affected
  window remain unchanged (ADR 008).

## 4. Public API & Use Cases
- `GetWalletSummaryUseCase`: Resolves the active billing cycle and computes real-time spending progress.
- `UpdateWalletConfigUseCase`: Modifies budget and cycle start day prospectively.

## 5. Persistence
Stored in `wallets` table in SQLite via `SqliteWalletRepository`.

## 6. Testing
Covered by unit tests in `tests/unit/Calculators.test.ts` and integration tests in `tests/integration/ApplicationUseCases.test.ts`.
