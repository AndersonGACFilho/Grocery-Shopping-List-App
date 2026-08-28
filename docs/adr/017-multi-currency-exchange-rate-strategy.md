# ADR 017 — Multi-currency and exchange-rate strategy

## Status

Accepted

## Decision

The wallet currency is the persisted `defaultCurrency`; a purchase draft has an independent `currentCurrency`; a billing cycle snapshots `cycleCurrency`; and a finalized purchase stores its immutable `originalCurrency` and original total.

When currencies differ, finalization persists the original purchase first and then resolves a Frankfurter quote. The resolver writes successful remote quotes to SQLite and may use a cache only when it was fetched on the current calendar day. The app also refreshes all supported currency pairs when it starts and after a purchase is closed. A missing, stale or failed quote results in an `unavailable` conversion status, never a failed purchase.

Money is stored as integer ISO minor units. Currency metadata owns fraction precision (JPY has no fractional unit). Exchange rates are decimal strings and conversion uses integer arithmetic with deterministic half-up rounding.

## Consequences

- History never recalculates a saved exchange snapshot.
- Converted cycle totals are explicitly partial when an original foreign purchase has no conversion.
- JSON/XLSX retain original currency, converted value and snapshot metadata.
- UI delegates formatting to `formatMoney`; it does not calculate exchange values.

## Responsibilities

| Responsibility                         | Owner                             |
|----------------------------------------|-----------------------------------|
| Currency metadata, parsing, formatting | `core/money/Money`                |
| Remote quote                           | `FrankfurterExchangeRateProvider` |
| SQLite cache                           | `SqliteExchangeRateRepository`    |
| Remote/cache policy                    | `ResolveExchangeRateUseCase`      |
| Integer conversion                     | `CurrencyConverter`               |
| Purchase orchestration                 | `FinalizePurchaseUseCase`         |
