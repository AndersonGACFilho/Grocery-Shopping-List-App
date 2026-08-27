# ADR 005: Monetary Representation as Integer Cents

## Status
Accepted

## Date
2026-08-26

## Context
Financial calculations in personal budget applications require exact arithmetic without binary floating-point rounding errors (e.g. `0.1 + 0.2 = 0.30000000000000004`).

## Problem
Selecting a monetary representation that guarantees exact cent arithmetic for unit prices, quantities, purchase totals, and budget balances.

## Considered Options
1. **IEEE 754 Floating-Point Numbers (`number` with decimals)**: Susceptible to precision loss over repeated addition, subtraction, and multiplication.
2. **Third-Party BigNumber / Decimal Library (`decimal.js`)**: Adds runtime overhead and serialization complexity for simple cent arithmetic.
3. **Integer Cents (`type MoneyInCents = number;`)**: Native integer arithmetic where R$ 24,90 is strictly stored as `2490`.

## Decision
All financial quantities in domain and persistence are strictly represented as **Integer Cents (`MoneyInCents`)**. Multiplication with decimal quantities (e.g., `1.5 * 790`) uses deterministic rounding `Math.round(unitPriceInCents * quantity)`.

## Rationale
- Zero external dependency.
- Fast, exact integer additions and subtractions.
- Formatting is strictly isolated to the presentation layer through the generic `formatMoney` API. `formatMoneyBRL` remains only as a backwards-compatible wrapper for legacy callers.

## Consequences
- UI inputs must be parsed into integer cents before reaching domain use cases.
