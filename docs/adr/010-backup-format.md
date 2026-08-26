# ADR 010: JSON Backup Specification & Schema Versioning

## Status
Accepted

## Date
2026-08-26

## Context
The application is local-first and requires a standard interchange format for exporting complete data, importing backups, and transferring records between devices manually.

## Problem
Defining the backup format, versioning mechanism, and error handling for future schema migrations.

## Considered Options
1. **Raw SQLite Database Dump (.sqlite / .db)**: Hard to inspect, platform-dependent binary format, prone to table lock issues during import.
2. **CSV / XLSX Interchange**: Loss of nested relationships (purchases -> items -> products).
3. **Structured JSON with `schemaVersion`**: Human-readable, structured relational payload containing categories, products, purchases, and items with version control.

## Decision
Adopt a **Structured JSON Backup Format** with mandatory `schemaVersion: 1`:
```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-08-26T18:00:00Z",
  "sourceInstanceId": "device-uuid",
  "applicationVersion": "1.0.0",
  "categories": [...],
  "products": [...],
  "purchases": [...]
}
```

## Rationale
- High portability: JSON can be shared via message, email, drive, or pasted directly.
- Strict schema validation (`BackupValidator`) prevents importing corrupted files or unsupported future versions.

## Consequences
- File size is slightly larger than binary, but negligible for years of personal grocery data.
