# ADR 016 — Locale and Currency Strategy

## Status

Accepted

## Decision

Money remains persisted as integer minor units (`MoneyInCents`). Presentation uses
the generic `formatMoney(cents, locale, currency)` API backed by
`Intl.NumberFormat`. The app detects the device locale on first launch and
infers a safe ISO 4217 currency, while `CurrencyProvider` persists a manual
override locally.

Purchases capture `currencyCode` when finalized. Legacy purchases and backups
without that field are normalized to BRL, the currency used by the original
schema. Historical currency is never rewritten by a later preference change;
exchange-rate conversion is intentionally out of scope.

Schema migrations 002–004 add purchase, product-price, wallet and cycle currency
snapshots with BRL defaults. Backup
schema version 2 includes the field and accepts version 1 by applying the same
fallback at import time.
