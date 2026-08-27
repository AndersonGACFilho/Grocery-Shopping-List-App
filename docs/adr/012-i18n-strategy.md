# ADR 012: Internationalization and User Domain Integrity

## Status
Accepted

## Date
2026-08-26

## Context
The application interface must support Portuguese (Brazil) (`pt-BR`) and English (`en`), with in-app language switching from Settings.

## Problem
Guaranteeing that interface strings are translated while strictly preventing user-created domain text (product names, category names, notes) from being automatically or erroneously translated.

## Considered Options
1. **Machine Translation on Display**: Dynamically translates all text including user data. Highly error-prone and violates domain integrity.
2. **Standard i18n Dictionary Separation (`i18next` / `react-i18next`) with Strict Domain Rule**:
   - System chrome, labels, headers, action buttons, and error messages use i18n keys (`t('common.save')`).
   - User domain entities (products, categories, notes) are rendered directly from stored state without translation.
   - Initial categories are created in the active initial locale as ordinary persisted user data and never mutated upon language change.

## Decision
Adopt **`i18next` with Strict Domain Separation**:
- Namespaces: `common`, `wallet`, `products`, `purchase`, `history`, `settings`, `errors`.
- Currency formatting is locale-aware and uses the selected supported currency; see ADR-016. Language changes do not rewrite historical purchase currencies.
- User data is never translated.

## Rationale
- Preserves the user's authentic product names (e.g. "Feijão Carioca" stays "Feijão Carioca" in English mode).
- Immediate, seamless interface language switching.

## Consequences
- Requires developers to ensure no user-generated variables are passed through translation functions.
