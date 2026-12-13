# ADR 022 — Pending exchange reconversion

## Status

Accepted

## Context

ADR 017 converts a foreign-currency purchase right after it is saved. When the quote is unavailable (typically no connection inside the store), the purchase keeps its original currency and total with an `unavailable` conversion status. Nothing ever tried again, so the cycle's converted total stayed partial for good, even after the phone was back online.

## Decision

Purchases with an `unavailable` conversion, no exchange snapshot and a retryable reason form a queue derived from the purchases themselves. Every reason is retryable except `unsupported_pair`.

- They are converted later with the quote of the **purchase date**, from Frankfurter's historical endpoint (`/<YYYY-MM-DD>`). The provider answers with the last business day on or before that date, which is stored as the snapshot's `referenceDate`.
- A run makes one request per (purchase date, original currency, cycle currency), oldest first. It stops at the first `offline` failure.
- An `unsupported_pair` answer is recorded and takes the purchase out of the queue. Any other failure leaves the purchase untouched for the next run.
- Runs happen in the background after the startup quote refresh, when the History tab gains focus and after a purchase is closed. Concurrent calls share the run in progress.
- History shows queued purchases as *pending* instead of *unavailable at the time of purchase*.

The purchase date quote was chosen over the quote of the day the connection came back. That way the converted value reflects what the purchase cost when it happened, whatever day the retry succeeds.

## Consequences

- No new table, migration or backup field: the queue is the set of `unavailable` purchases without a snapshot, so imported backups are picked up too.
- ADR 017's rule that history never recalculates a saved exchange snapshot still holds. Only a snapshot that never existed is filled.
- The original currency, original total and every item stay immutable; only the converted total, status, reason and snapshot change.
- Converted cycle totals stop being partial once every pending purchase is converted.
- A quote for a weekend or holiday purchase is the previous business day's, visible as the quote date in History.

## Responsibilities

| Responsibility | Owner |
|---|---|
| Historical quote | `FrankfurterExchangeRateProvider.getHistoricalRate` (`HistoricalExchangeRateProvider`) |
| Which failures are retried | `isRetryableExchangeFailure` (`core/exchange/ExchangeRate`) |
| Queue, grouping and persistence | `ReconvertPendingPurchasesUseCase` |
| Integer conversion | `CurrencyConverter` |
| Pending messages | `presentExchangeStatus` |
| Triggers | `AppServicesProvider`, `HistoryScreen`, `PurchaseScreen` |
