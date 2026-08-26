# ADR 009: Billing Cycle Retention Policy (Current + 6 Previous Cycles)

## Status
Accepted

## Date
2026-08-26

## Context
Mobile storage and UI readability benefit from a bounded active historical window, while ensuring ongoing product price suggestions and recent spending trends remain readily accessible.

## Problem
Defining the cycle retention policy, cleanup rules, and safety guarantees for product catalog price history.

## Considered Options
1. **Unlimited Retention**: Keeps all cycles forever, potentially cluttering the history view over years.
2. **Fixed Time Limit (e.g. 180 days)**: Does not align cleanly with variable calendar billing cycles.
3. **Current Cycle + 6 Previous Cycles Window (Up to 7 Cycles)**: Retains exactly the active cycle and half a year of billing cycles.

## Decision
Retain **Current Cycle + 6 Previous Billing Cycles (up to 7 cycles total)**:
- `CycleRetentionPolicy` sorts cycles by start date descending.
- The active/current cycle is ALWAYS retained and can never be pruned.
- The 6 most recent previous cycles are kept.
- Any older cycles (7th previous and older) become eligible for pruning.
- **Critical Invariant**: Product catalog items store their `lastPriceInCents` and `lastPurchaseDate` as first-class entity properties on the product record. Pruning an old billing cycle NEVER erases or degrades the product catalog's last known price.

## Rationale
- Provides a clean 6-month historical view.
- User can export older data to Excel or JSON backup prior to cleanup.
- Product catalog and suggested prices remain fully preserved indefinitely.

## Consequences
- Requires explicit use case execution and unit tests verifying that product properties survive cycle pruning.
