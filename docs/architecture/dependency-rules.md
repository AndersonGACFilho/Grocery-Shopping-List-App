# Dependency Rules

## 1. Direction of Dependencies
The codebase adheres strictly to the Clean Architecture Dependency Rule: **Dependencies point inward toward the domain layer.**

```text
Presentation Layer  ───►  Application Layer  ───►  Domain Layer
                                │                       ▲
                                ▼                       │
                      Repository Interfaces ◄───────────┘
                                ▲
                                │ (implements)
                      Infrastructure Layer
```

## 2. Invariants
1. **Domain Layer (`src/core/domain/`)**:
   - MUST NOT depend on React, React Native, UI controls, navigation, SQLite, or spreadsheet libraries.
   - MUST only contain pure business calculations, entities, value objects, and domain errors.
2. **Application Layer (`src/modules/*/application/`)**:
   - Coordinates domain logic and repository abstractions.
   - Depends only on Domain types and Repository interfaces.
   - MUST NOT depend on React or concrete SQLite database drivers.
3. **Infrastructure Layer (`src/infrastructure/`)**:
   - Implements repository interfaces defined by the domain/application layer.
   - Contains database drivers, migrations, file exporters, and importers.
4. **Presentation Layer (`src/modules/*/presentation/`, `src/shared/components/`)**:
   - Interacts exclusively with Application use cases and reactive stores.
   - MUST NOT execute SQL queries, parse JSON backups, or perform raw financial arithmetic directly.
