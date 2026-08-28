# Module: Cycles

## 1. Purpose & Responsibilities
Encapsulates billing cycle boundary math, month-end clamping rules (handling February 28/29, 30-day months, 31-day months, leap years, and December -> January rollovers), automatic cycle creation, explicit cycle updates, and the historical retention policy.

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
- **Identity and updates**: an automatically resolved cycle can use a
  deterministic date-derived ID at creation time. Once persisted, its ID is
  stable; an explicit date edit updates that ID in place and preserves all
  purchase relationships. An overlapping range is rejected without side
  effects. Changing the wallet start day is prospective configuration, not a
  cycle edit (ADR 008 and ADR 019). `ChangeCycleClosingDayUseCase` is the
  rule-change path: it recalculates the active interval, reuses or creates
  affected intervals, and updates only `cycle_id` for purchases attached to
  the active/overlapping cycles. Boundaries are inclusive. Day 31 is clamped
  to the last valid day of each month, including leap-year February. Past
  finalized cycles outside that window are not rewritten.

## 3. Public API & Use Cases
- `resolveBillingCycleDates(purchaseDate, cycleStartDay)`
- `generateCycleId(startDate, endDate)`
- `ApplyRetentionPolicyUseCase`
- `UpdateBillingCycleUseCase`
- `ChangeCycleClosingDayUseCase`

## 4. Persistence
Stored in `billing_cycles` table via `SqliteCycleRepository`.

## 5. Testing
Covered by unit tests in `tests/unit/CycleResolver.test.ts` and `tests/unit/CycleRetentionPolicy.test.ts`, plus update regression tests that preserve identity, relationships, and historical aggregates.
