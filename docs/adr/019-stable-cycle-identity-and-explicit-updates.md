# ADR 019: Stable billing-cycle identity and explicit updates

## Status

Accepted

## Date

2026-08-28

## Context

Cycles created while finalizing a purchase are resolved from calendar boundaries.
That deterministic resolution is useful for automatic creation, but a cycle date
is an editable attribute, not the identity of an existing financial aggregate.
Purchases, purchase items, history and budget snapshots reference the cycle ID.

## Decision

- Keep deterministic, date-derived IDs only in the automatic cycle-resolution
  flow used when finalizing a purchase.
- Edit an existing cycle through an explicit update use case addressed by its
  stable `id`; it never calls the automatic creation flow.
- Persist edits with an `UPDATE ... WHERE id = ?` operation. An absent ID is an
  error, never an implicit insert or upsert.
- Preserve the ID, wallet association, budget/currency snapshots, creation
  timestamp, and purchase items when an explicit cycle date is edited.
- Reject an edited range that overlaps another cycle of the same wallet. The
  operation must not merge, delete, create, or reassign related records.
- A change to the wallet's `cycleStartDay` remains the recalculation rule
  described in ADR 008; it is not an edit of an existing cycle. It may update
  only the `cycle_id` of purchases in the affected active/adjacent interval.

## Consequences

The application has two intentionally separate paths: automatic cycle creation
from purchase dates and explicit cycle updates by identity. This prevents a UI
date edit from silently creating a second aggregate and makes validation errors
safe to show to the user. Repository contracts expose the distinction rather
than relying on an ambiguous save/upsert method.
