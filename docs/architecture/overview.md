# Architecture Overview

## 1. System Vision & Purpose
The **Offline Grocery Shopping, Budget, and Billing Cycle Manager** is an offline-first mobile application designed to manage grocery purchases, product catalogs, recurring prices, budget tracking, credit card billing cycles, Excel workbooks, and manual inter-device synchronization without a central server or mandatory internet connection.

## 2. Core Architectural Pillars
- **Zero-Backend / Local-First**: All application state resides exclusively in local persistent storage.
- **Billing Cycle as the First-Class Domain Aggregate**: Shopping trips are consolidated per credit card billing cycle (e.g., `10/08/2026 -> 09/09/2026`) instead of isolated calendar months or disconnected receipts.
- **Exact Cent Arithmetic**: Monetary amounts are strictly integer cents (`type MoneyInCents = number;`), preventing floating-point rounding errors.
- **Clean Architecture & SOLID**: Clean separation between Presentation, Application, Domain, and Infrastructure layers.
- **Strict Internationalization & Domain Integrity**: System UI translates between `pt-BR` and `en`, while user-created domain text is never automatically translated.

## 3. Layer Breakdown

```text
┌─────────────────────────────────────────────────────────────┐
│                 Presentation Layer (React Native)           │
│  Screens, Components, Zustand Stores, Theme, i18n Views     │
└──────────────────────────────┬──────────────────────────────┘
                               │ (calls use cases)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                  Application Layer (Use Cases)              │
│  GetWalletSummary, FinalizePurchase, ImportBackup, etc.    │
└──────────────────┬───────────────────────────┬──────────────┘
                   │ (uses domain entities)    │ (uses repo interfaces)
                   ▼                           ▼
┌──────────────────────────────────────┐ ┌────────────────────┐
│             Domain Layer             │ │Repository Contracts│
│  CycleResolver, Calculators, Money,  │ │WalletRepo,         │
│  HistoryAggregator, RetentionPolicy, │ │PurchaseRepo,       │
│  ImportMergePlan, DomainErrors       │ │ProductRepo, etc.   │
└──────────────────────────────────────┘ └─────────▲──────────┘
                                                   │ (implements)
┌──────────────────────────────────────────────────┴──────────┐
│                 Infrastructure Layer                        │
│  SQLite Driver, Database Repositories, Migrations,          │
│  XlsxCycleExporter, JsonBackupExporter, JsonBackupImporter  │
└─────────────────────────────────────────────────────────────┘
```

## 4. Key Design Patterns
- **Repository Pattern**: All database operations are behind typed TypeScript interfaces.
- **Factory Pattern**: `createAppServices` assembles dependencies for production or testing.
- **Value Object Pattern**: `LocalDate` and `MoneyInCents` encapsulate invariants and business operations.
- **Strategy & Plan Pattern**: `buildImportMergePlan` plans merge operations before transactional execution.
