# ADR 014: Testing Strategy & Test-Driven Development (TDD)

## Status
Accepted

## Date
2026-08-26

## Context
A financial grocery budgeting tool demands absolute reliability in arithmetic, date boundaries, idempotent merges, data persistence, and retention logic.

## Problem
Structuring the test pyramid to guarantee complete test coverage without slow or flaky end-to-end tests.

## Considered Options
1. **Manual Testing Only**: High risk of regression during code refactors.
2. **UI End-to-End Tests Only (Appium / Detox)**: Slow execution and heavy emulator dependencies.
3. **Multi-Tier Automated Test Pyramid (Unit + Integration + Component Tests via Jest & React Native Testing Library)**:
   - Tier 1: Unit tests for pure domain math, cycle resolvers, aggregators, deduplication, retention.
   - Tier 2: Integration tests for SQLite repositories, transactions, migrations, XLSX generation, backup import/export.
   - Tier 3: Component & reactivity tests for UI state, decimal quantities, and language switching.

## Decision
Adopt a **Multi-Tier Test Pyramid using Jest and `ts-jest`**:
- Pure business behavior developed using strict Red-Green-Refactor TDD.
- All domain rules isolated from React and SQLite.
- Fully automated regression suite running in < 5 seconds.

## Rationale
- Fast developer feedback loop.
- Guarantees 0 floating-point cent errors, accurate date boundaries, and transactional safety.

## Consequences
- Requires continuous test maintenance alongside feature evolution.
