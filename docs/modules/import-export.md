# Module: Import / Export

## 1. Purpose & Responsibilities
Provides structured JSON backup generation, file inspection, schema version validation, duplicate detection, local cycle reassignment, and transactional database merging for inter-device sync.

## 2. Domain Rules
- **Schema Versioning**: Every backup contains `schemaVersion: 1`. Future unsupported versions trigger an explicit `UnsupportedBackupVersionError`.
- **Purchase UUID Duplicate Detection**: Purchases matching existing UUIDs are safely ignored.
- **Local Cycle Reassignment**: Foreign cycle IDs are recalculated based on the importing device's local wallet `cycleStartDay`.
- **Entity Matching**: Categories and products match by ID first, then by normalized name.
- **Zero Data Loss & No Overwrite**: Merging never wipes local entities and never mutates user text.

## 3. Public API & Use Cases
- `ExportBackupJsonUseCase`
- `PreviewImportUseCase`
- `ExecuteImportUseCase`

## 4. Testing
Covered by `tests/unit/ImportMerge.test.ts` and `tests/integration/BackupExportImport.test.ts`.
