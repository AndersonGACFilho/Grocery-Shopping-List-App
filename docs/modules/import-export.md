# Module: Import / Export

## 1. Purpose & Responsibilities
Provides structured JSON backup generation, file inspection, schema version validation, duplicate detection, local cycle reassignment, and transactional database merging for inter-device sync.

## 2. Domain Rules
- **Schema Versioning**: Every backup contains `schemaVersion` (currently `4`). Versions 1–3 still import; future unsupported versions trigger an explicit `UnsupportedBackupVersionError`.
- **Purchase UUID Duplicate Detection**: Purchases matching existing UUIDs are safely ignored.
- **Local Cycle Reassignment**: Foreign cycle IDs are recalculated based on the importing device's local wallet `cycleStartDay`.
- **Entity Matching**: Categories and products match by ID first, then by normalized name.
- **Markets, lists and prices (v4)**:
  - Markets match by ID or OpenStreetMap element, never by name.
  - Lists match by ID.
  - Price records are idempotent by ID. Records missing for imported purchases (v1–v3) are derived from their items.
  - See [backup format](../import-export/backup-format.md).
- **Zero Data Loss & No Overwrite**: Merging never wipes local entities and never mutates user text.

## 3. Public API & Use Cases
- `ExportBackupJsonUseCase`
- `PreviewImportUseCase`
- `ExecuteImportUseCase`

All three take an optional `BackupMarketDataStore` (markets, shopping lists and price record repositories), wired in `createAppServices()`. `ExecuteImportUseCase` also takes the price model invalidator.

The merge is planned by pure functions:
- `buildImportMergePlan` (`core/domain/backup/ImportMergePlan.ts`);
- `planMarketMerge`, `planShoppingListMerge` and `planPriceRecordMerge` (`MarketDataMergePlan.ts`).

## 4. Testing
Covered by `tests/unit/ImportMerge.test.ts`, `tests/unit/MarketDataMergePlan.test.ts`, `tests/integration/BackupExportImport.test.ts` and `tests/integration/BackupV4MarketData.test.ts`.
