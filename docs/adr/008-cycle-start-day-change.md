# ADR 008: Prospective Application of Billing Cycle Start Day Changes

## Status
Accepted

## Date
2026-08-26

## Context
A user may change their credit card closing date (e.g. from day 10 to day 15) in Settings.

## Problem
Deciding how historical completed billing cycles and their budget snapshots behave when the wallet configuration is updated.

## Considered Options
1. **Retroactive Recalculation**: Rewrites all historical cycles and recalculates past date ranges.
2. **Prospective Rule**: Preserves all completed historical cycles with their original boundaries and budget snapshots; applies the new start day only to the current and future billing cycles.

## Decision
Adopt the **Prospective Rule**:
- Changing `cycleStartDay` updates the wallet configuration and resolves the current/active billing cycle prospectively.
- Historical completed cycles retain their immutable start date, end date, and budget snapshot.
- This wallet configuration change is distinct from editing an existing cycle;
  it may resolve a future/current automatic cycle but never rewrites an
  existing cycle's identity or relationships.

## Rationale
- Prevents silent alteration of historical financial reports and previous spending records.
- Matches real-world banking behavior where changing card due dates applies only to subsequent statements.

## Consequences
- Historical reports accurately reflect the user's spending context at that time.
