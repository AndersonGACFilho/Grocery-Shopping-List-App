# ADR 002: Local Offline Database Architecture

## Status
Accepted

## Date
2026-08-26

## Context
The application must work 100% offline without any remote backend, user authentication, or cloud service. Multi-step operations (such as purchase finalization and JSON backup import) modify multiple related entities (wallets, cycles, purchases, purchase items, product last prices) and must remain atomic.

## Problem
Selecting a persistence layer that provides ACID transactions, relational querying, indexed lookups, and schema migration support.

## Considered Options
1. **AsyncStorage / MMKV Key-Value Store**: Fast for flat keys, but lacks relational integrity, joins, indexing, and multi-table transactions.
2. **WatermelonDB**: Complex setup and boilerplate for an offline personal tool.
3. **SQLite Driver via Adapter Pattern (`DatabaseDriver`)**: Standard relational database supporting SQL transactions, foreign keys, compound indexes, and versioned migrations.

## Decision
Use an **Adapter-based SQLite architecture** behind a clean `DatabaseDriver` interface, backed by concrete SQLite repositories and versioned migrations (`schema_migrations`).

## Rationale
- Pure Dependency Inversion: Use cases and domain code only interact with repository interfaces.
- Atomic ACID transactions guarantee no corrupted partial purchase states.
- High testability: In-memory driver runs in fast automated unit/integration test suites without native binaries.

## Consequences
- Requires writing explicit migration scripts for schema changes.
- All persistence logic remains in the infrastructure layer.

## Rejected Alternatives
- Raw AsyncStorage: Rejected due to inability to perform atomic cross-table transactions.
