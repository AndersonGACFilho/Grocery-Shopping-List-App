# ADR 018: Purchase planning and section precedence

## Status

Accepted.

## Context

The catalogue describes available products, while a shopping trip contains only
selected products. An explicit edit before selection is a separate user intent
that must survive navigation and application restarts.

## Decision

Persist that intent in `planned_purchase_items`, independently of products and
completed purchase items. The purchase presentation obtains plans and recent
purchases through application use cases, then delegates the exclusive section
classification to `BuildPurchaseProductSectionsUseCase`.

The precedence is immutable: Selected, Planned, Recently purchased, Other.
Recent products are distinct products from the four newest completed purchases,
ordered by their latest occurrence. Plans are temporary to the shopping session:
a successful purchase-finalization transaction clears every persisted plan,
including plans whose products were not selected.

## Consequences

SQLite can be replaced by another `PlannedPurchaseRepository` implementation
without changing presentation code. The screen does not own historical queries,
section rules, monetary arithmetic, or persistence. Existing databases upgrade
non-destructively through migration 006.
