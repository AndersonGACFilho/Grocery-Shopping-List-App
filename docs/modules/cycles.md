# Module: Cycles

## 1. Purpose & Responsibilities
Encapsulates billing cycle boundary math, month-end clamping rules (handling February 28/29, 30-day months, 31-day months, leap years, and December -> January rollovers), deterministic cycle IDs, and the historical retention policy.

## 2. Domain Rules
- **Cycle Resolution (`resolveBillingCycleDates`)**:
  - Validates start day (1 to 31).
  - Clamps start day to month length (`clampDayToMonth`).
  - Automatically determines whether a purchase belongs to the active cycle based strictly on the purchase date.
- **Retention Policy (`evaluateCycleRetention`)**:
  - Retains Current cycle + 6 previous cycles (up to 7 cycles total).
  - Older cycles become eligible for pruning.
  - Current active cycle is protected from deletion.
  - Product last prices and last purchase dates survive cycle retention.

## 3. Public API & Use Cases
- `resolveBillingCycleDates(purchaseDate, cycleStartDay)`
- `generateCycleId(startDate, endDate)`
- `ApplyRetentionPolicyUseCase`

## 4. Persistence
Stored in `billing_cycles` table via `SqliteCycleRepository`.

## 5. Testing
Covered by unit tests in `tests/unit/CycleResolver.test.ts` and `tests/unit/CycleRetentionPolicy.test.ts`.
