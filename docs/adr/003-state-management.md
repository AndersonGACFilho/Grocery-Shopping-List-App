# ADR 003: Reactive State Management with Zustand

## Status
Accepted

## Date
2026-08-26

## Context
The application UI must reactively update when purchase items are checked, quantities change, purchases are finalized, or wallet budgets are modified, without requiring manual screen refreshes or full page reloads.

## Problem
Selecting a state management solution that provides predictable, reactive updates while maintaining clean separation from domain rules.

## Considered Options
1. **Redux Toolkit**: Highly structured but introduces heavy boilerplate, action types, and reducers for a local personal application.
2. **React Context Only**: Prone to unnecessary component rerenders on unrelated state updates.
3. **Zustand**: Lightweight, hook-based, minimal boilerplate, excellent TypeScript support, and isolated slice stores.

## Decision
Use **Zustand** for presentation and application reactive state (`useWalletStore`, `useProductsStore`, `useCategoriesStore`, `usePurchaseDraftStore`, `useHistoryStore`).

## Rationale
- Single Source of Truth: Stores hold transient and cached projection state; authoritative domain state lives in SQLite.
- Domain rules remain pure functions/use cases and are not mixed into the store implementation.
- Zero boilerplate: Direct hooks allow UI components to subscribe only to relevant state slices.

## Consequences
- Developers must avoid putting raw database operations inside stores; stores must delegate to application use cases.

## Rejected Alternatives
- Redux / MobX: Rejected for unnecessary enterprise complexity.
