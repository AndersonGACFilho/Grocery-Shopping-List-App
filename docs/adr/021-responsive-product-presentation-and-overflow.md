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
- Expanded rows render the same domain values as normal multiline text, with no
  ellipsis or marquee. No display-specific copy of product/category data is
  stored.
- Single-line constrained text may use one shared overflow component. It
  measures available and content width and animates only when content overflows.
  It uses the project's existing React Native animation API, stops on unmount,
  exposes the complete accessibility label, and uses a static ellipsis when
  reduced motion is enabled.
- The purchase footer uses the design system's 48dp medium button target and a
  compact two-column summary. List bottom inset is kept in sync with that
  footer so content is never obscured.
- Products in the Other group are presented below a fixed Others heading in
  collapsible category sections. Collapsing a category affects only
  presentation state.

## Consequences

The presentation layer owns measurement, animation, expansion, and layout only;
domain data and financial calculations remain in existing use cases/stores.
Tests assert observable overflow state and complete expanded text, not animation
frames or pixel coordinates.
