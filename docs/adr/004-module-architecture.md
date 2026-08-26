# ADR 004: Feature-Based Clean Architecture

## Status
Accepted

## Date
2026-08-26

## Context
The codebase must be maintainable, understandable, testable, and follow SOLID principles (Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion).

## Problem
Preventing monolithic screen components ("God screens") or bloated utility managers where UI, SQL queries, financial calculations, and file imports are tangled together.

## Considered Options
1. **Flat / Layer-First Structure (`components/`, `services/`, `models/`)**: Becomes unmaintainable as features grow because related files are scattered across the project.
2. **Feature-Based Clean Architecture (`src/core/`, `src/modules/<feature>/`, `src/infrastructure/`, `src/shared/`)**: Strong boundaries, clear dependency direction (UI -> Application -> Domain <- Infrastructure).

## Decision
Adopt **Feature-Based Clean Architecture**:
- `src/core/`: Pure domain entities, value objects, math, date, and domain services.
- `src/modules/<feature>/`: Feature use cases, DTOs, and presentation components.
- `src/infrastructure/`: Concrete database drivers, repositories, spreadsheet, and backup services.
- `src/shared/`: Reusable design system, UI components, hooks, and formatting helpers.

## Rationale
- Pure domain logic has zero external dependencies (no React, no SQLite, no i18n).
- Features have clear ownership and high cohesion.
- Facilitates Test-Driven Development (TDD).

## Consequences
- Requires strict adherence to dependency flow rules.
