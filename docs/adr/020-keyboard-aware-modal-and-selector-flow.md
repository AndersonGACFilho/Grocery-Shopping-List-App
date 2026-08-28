# ADR 020: Keyboard-aware modal and in-modal selector flow

## Status

Accepted

## Date

2026-08-28

## Context

Product forms must remain usable on small screens when the software keyboard is
open. The category selector is launched from that form, so opening a native
modal over another native modal can create platform-specific dismissal and focus
behaviour.

## Decision

- `AppModal` is the single reusable keyboard-aware container: its header stays
  outside a scrollable body and its body shrinks and scrolls inside
  `KeyboardAvoidingView`.
- Use native keyboard resizing (`adjustResize` on Android) and React Native
  layout constraints (`flexShrink` and available height), not device-specific
  heights or arbitrary vertical offsets.
- The product category picker is an in-modal form state rather than a second
  native `Modal`. Opening it preserves the draft; it closes only by choosing an
  option or an explicit close action.
- Interface labels use i18n; selected category text is persisted user data and
  is rendered unchanged.

## Consequences

Forms have one native modal lifecycle, remain scrollable with the keyboard, and
do not depend on timing workarounds. Focused UI tests cover opening, selecting,
and intentionally closing the selector.
