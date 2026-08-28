# ADR 021: Responsive product presentation and controlled overflow

## Status

Accepted

## Date

2026-08-28

## Context

Catalogue and checklist rows must show product, category, and price on compact
mobile screens without pushing financial values outside the viewport. Long user
data must remain accessible without permanently enlarging every row.

## Decision

- Collapsed rows use the visual and semantic order **Product → Category →
  Price**. The name/category region may shrink; the price remains a separate,
  right-aligned non-shrinking region.
- Expanded rows keep product and category labels out of the editing panel;
  those labels remain in the compact row/category header. The editing panel
  contains controls and any applicable last-price reference. No
  display-specific copy of product/category data is stored.
- Single-line constrained text may use one shared overflow component. It
  measures available width and the intrinsic content width through a hidden
  horizontal measurement viewport, then animates only when content overflows.
  It uses the project's existing React Native animation API, stops on unmount,
  exposes the complete accessibility label, and uses a static ellipsis when
  reduced motion is enabled. This includes application-header titles and
  subtitles as well as user-created product and category names.
- Item monetary values keep a fixed presentation width and use the same
  overflow marquee, so unusually large formatted amounts remain readable
  without pushing product content outside the row. The current amount column
  width is 90dp.
- History category subtotals use the same fixed-width monetary marquee in their
  category headers.
- The inline category column reserves approximately 30% of the row and uses
  the marquee inside that bound; it cannot resize the product or amount columns.
- Display-only labels are trimmed at list boundaries; persisted product and
  category values are not rewritten by this presentation normalization.
- The purchase footer uses the design system's 48dp medium button target and a
  compact two-column summary. List bottom inset is kept in sync with that
  footer so content is never obscured.
- Every purchase section is split into collapsible category sections below a
  fixed top-level heading. Selected, Planned, and Recently purchased categories
  start expanded; Other categories start collapsed. Collapsing a category
  affects only presentation state.
- Section separators use a neutral one-pixel rule rather than a colored fill,
  keeping the hierarchy visible without competing with selected-item state.

## Consequences

The presentation layer owns measurement, animation, expansion, and layout only;
domain data and financial calculations remain in existing use cases/stores.
Tests assert observable overflow state and complete expanded text, not animation
frames or pixel coordinates.
