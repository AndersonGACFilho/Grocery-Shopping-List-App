# Module Architecture

The application is structured into cohesive, feature-based modules:

```text
src/
├── app/                  # Application bootstrap, navigation, i18n, providers
├── core/                 # Core domain entities, date, money, uuid, errors
├── infrastructure/       # SQLite drivers, repositories, backup, spreadsheet
├── modules/
│   ├── wallet/           # Wallet budget, billing cycle turnover, dashboard
│   ├── cycles/           # Billing cycle boundary logic and retention policy
│   ├── products/         # Product catalog and price history tracking
│   ├── categories/       # Category management and localized defaults
│   ├── purchases/        # Shopping trip checklist and atomic finalization
│   ├── history/          # Cycle aggregation hierarchy and Excel reports
│   ├── importExport/     # JSON backup export and merge importer
│   └── settings/         # Language switching and user configurations
└── shared/               # Reusable UI components, design tokens, formatters
```

### Module Responsibilities Matrix

| Module | Core Responsibility | Persistence Ownership | Public Use Cases |
| :--- | :--- | :--- | :--- |
| **Wallet** | Budget per cycle, turnover day | `wallets` table | `GetWalletSummaryUseCase`, `UpdateWalletConfigUseCase` |
| **Cycles** | Start/end date resolution, retention | `billing_cycles` table | `ApplyRetentionPolicyUseCase` |
| **Products** | Catalog, recurring prices, history | `products` table | `CreateProductUseCase`, `UpdateProductUseCase`, `GetProductPriceHistoryUseCase` |
| **Categories** | Product grouping, default creation | `categories` table | `GetCategoriesUseCase`, `CreateCategoryUseCase`, `InitializeDefaultCategoriesUseCase` |
| **Purchases** | Shopping checklist, cart reactivity | `purchases`, `purchase_items` | `FinalizePurchaseUseCase` |
| **History** | Cycle spending hierarchy, drill-down | Derived from cycles & purchases | `GetCycleHistoryUseCase`, `GetCycleDetailsUseCase`, `ExportCycleXlsxUseCase` |
| **ImportExport** | Idempotent sync & JSON backups | Cross-module transactional merge | `ExportBackupJsonUseCase`, `PreviewImportUseCase`, `ExecuteImportUseCase` |
| **Settings** | UI language, user settings | Local storage / wallet repo | Settings view coordination |
