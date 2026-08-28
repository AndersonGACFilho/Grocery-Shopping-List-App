# ADR 007: Automated Billing Cycle Resolution & Boundary Clamping

## Status
Accepted

## Date
2026-08-26

## Context
A user goes grocery shopping multiple times in the same card billing cycle. Purchases must not be treated as isolated monthly buckets, but consolidated into their exact billing cycle based on the purchase date and configured turnover day.

## Problem
Computing exact cycle start and end boundaries while correctly handling calendar anomalies (28/29-day February, 30 vs 31-day months, leap years, and December -> January year rollover).

## Considered Options
1. **Manual User Assignment**: Prone to user error and tedious during fast checkout.
2. **Fixed 30-Day Windows**: Drifts over time and decouples from real credit card statements.
3. **Calendar-Aware Cycle Resolver with Month-End Clamping**: Clamps configured start days (e.g. Day 31) to the last valid day of the month (e.g. Feb 28 or 29) and dynamically computes the end date as the day before the next cycle start.

## Decision
Implement pure domain service `CycleResolver`:
- Validates start day between 1 and 31.
- Clamps start day to month length (`clampDayToMonth`).
- If purchase day >= clamped start day of month: cycle starts in current month and ends day before next month's start.
- If purchase day < clamped start day: cycle started in previous month.
- Its date-derived ID is used only when automatically resolving/creating a
  cycle for a purchase. It is not the identity mechanism for editing a
  persisted cycle; see ADR 019.

## Rationale
- 100% deterministic calculation verified by unit tests covering all calendar edge cases.
- Zero manual input required from the user during purchase registration.

## Consequences
- Requires pure `LocalDate` date arithmetic.
