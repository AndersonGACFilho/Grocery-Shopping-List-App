# ADR 011: Idempotent Backup Import & Merge Strategy

## Status
Accepted

## Date
2026-08-26

## Context
When importing a backup file from another device, the local database must merge new information without overwriting local custom configurations or duplicating existing shopping trips.

## Problem
Defining the entity matching, cycle reassignment, deduplication, and transactional guarantees during backup import.

## Considered Options
1. **Full Database Replacement**: Wipes local data and replaces with incoming file. High risk of data loss.
2. **Naive Append**: Appends everything, resulting in duplicate purchases if the same file is imported twice.
3. **Idempotent Merge Plan with Local Cycle Reassignment**: Resolves incoming entities deterministically, deduplicates via Purchase UUID, assigns purchases into local billing cycles, and commits in an atomic transaction.

## Decision
Adopt **Idempotent Merge Plan (`buildImportMergePlan`)**:
1. **Purchase Deduplication**: Uses Purchase UUID. Existing UUIDs are skipped.
2. **Category & Product Resolution**: Matches by UUID first, then normalized name (+ category). New entities are created.
3. **Cycle Reassignment**: Foreign cycle IDs are NOT trusted. Each imported purchase date is resolved into the local device's billing cycle based on the local wallet `cycleStartDay`.
4. **Product Price Updates**: If an imported purchase date is newer than the local product's `lastPurchaseDate`, the product's `lastPriceInCents` and `lastPurchaseDate` are updated.
5. **Atomic Transaction**: If any write fails, all changes are rolled back.

## Rationale
- Re-importing the same backup multiple times produces 0 duplicates.
- User-created content is never overwritten or destroyed.

## Consequences
- Requires intermediate merge planning and import preview computation.
