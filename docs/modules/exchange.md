# Module: Exchange

## 1. Purpose & Responsibilities
Resolves exchange rates between supported currencies and converts monetary values when a purchase currency differs from the billing cycle currency. It is the only module that talks to a remote service, and it is designed so that exchange failures **never** block the offline-first flows (finalizing a purchase, browsing history).

- Fetches quotes from the Frankfurter API (`api.frankfurter.app`) and caches them in SQLite.
- Applies the remote-first / same-day-cache resolution policy.
- Converts `Money` values using exact integer arithmetic.
- Converts later, with the quote of the purchase date, purchases saved while no quote was available (pending reconversion).
- Maps unavailable conversion states to localized presentation keys.

## 2. Non-Responsibilities
- Does not persist purchases or their exchange snapshots (handled by `purchases` via `FinalizePurchaseUseCase` and `PurchaseRepository.updateExchangeConversion`).
- Does not format money for display (handled by `formatMoney` in `src/core/money/Money.ts`).
- Does not choose the wallet, cycle or draft currency (handled by `wallet`, `cycles` and `purchases`).
- Never recalculates an exchange snapshot already saved on a purchase; pending reconversion only fills a snapshot that never existed.

## 3. Domain Concepts
Defined in `src/core/exchange/ExchangeRate.ts`:

- **Supported currencies**: `BRL`, `USD`, `EUR`, `GBP`, `JPY`, `CAD`, `AUD` (`SUPPORTED_CURRENCIES` in `core/money/Money.ts`). Fraction precision comes from `CURRENCY_METADATA` (JPY has 0 digits, the rest 2).
- **ExchangeRateSnapshot**: an immutable quote — `sourceCurrency`, `targetCurrency`, `rate` (decimal **string**, never a float), `referenceDate` (provider quote date), `fetchedAt` (ISO timestamp), `provider` and `source` (`remote` | `cache`).
- **ExchangeResolution**: result of resolving a pair — `status` (`resolved` | `unavailable`), optional `snapshot` and `reason`. Identical currencies resolve with a `null` snapshot.
- **ExchangeConversion**: result of converting a `Money` — `original`, `converted` (or `null`), `status` and the snapshot used.
- **ExchangeConversionStatus**: `not_required` (same currency), `converted`, `unavailable`.
- **ExchangeUnavailableReason**: `offline`, `provider_unavailable`, `unsupported_pair`, `rate_unavailable`, `invalid_response`, `unknown`.

### Resolution policy
1. Same source and target currency → `resolved`, no HTTP call.
2. Otherwise request the remote quote; on success it is saved to the cache and returned (`source: 'remote'`).
3. On failure, fall back to the cached quote **only if it was fetched on the current local calendar day**; it is returned with `source: 'cache'`.
4. Otherwise return `unavailable` with the reason of the `ExchangeProviderError` (providers that throw a plain `Error` whose message is a known reason are still honoured; anything else becomes `provider_unavailable`). Exchange failures are never thrown to callers.

### Conversion arithmetic
`convertMoney` (in `core/money`) multiplies integer minor units by the decimal rate using `BigInt`, adjusts for each currency's fraction digits and rounds half-up deterministically. Any invalid rate or overflow yields an `unavailable` conversion with reason `invalid_response`.

### Remote provider
`FrankfurterExchangeRateProvider` is the only class that knows HTTP:
- `GET https://api.frankfurter.app/latest?base=<SRC>&symbols=<TGT,...>` with a 5-second timeout.
- `GET https://api.frankfurter.app/<YYYY-MM-DD>?base=<SRC>&symbols=<TGT>` for a past date (`getHistoricalRate`, from the `HistoricalExchangeRateProvider` interface). Frankfurter answers with the last business day on or before that date; that date becomes the snapshot's `referenceDate`. Both endpoints share the same parsing and failure classification.
- Failures are raised as `ExchangeProviderError` carrying a typed `reason`:

| Situation | Reason | History message key |
|---|---|---|
| Request never got an HTTP response (no network, DNS, socket, platform network error) | `offline` | `conversionPendingOffline` |
| Timeout (while connecting or while reading the body) | `offline` | `conversionPendingOffline` |
| HTTP `404` / `422` | `unsupported_pair` | `conversionUnavailableUnsupportedPair` |
| Any other HTTP error (`5xx`, `429`, ...) | `provider_unavailable` | `conversionPending` |
| Malformed or non-JSON body, missing rate | `invalid_response` | `conversionPending` |

- Timeouts are reported as `offline` on purpose: on a phone inside a store, a request that cannot complete in 5 seconds is a connectivity problem from the user's point of view, and a separate reason would add a persisted/backup value and a message that says the same thing.
- The app has no connectivity checker; classification relies only on how the request failed.
- Rates that are not plain positive decimals are discarded.

### Pending reconversion
A purchase saved while its quote was unavailable is converted later with the quote of its **purchase date** ([ADR 022](../adr/022-pending-exchange-reconversion.md)):

- **Queue:** purchases with `exchangeConversionStatus = 'unavailable'`, no exchange snapshot, different original and cycle currencies, and a retryable reason (`isRetryableExchangeFailure`: every reason except `unsupported_pair`). It is derived from the purchases themselves, so there is no extra table and imported backups are included.
- **Requests:** one per (purchase date, original currency, cycle currency), oldest date first.
- **Outcomes:**
  - success fills `convertedTotalInMinorUnits`, the status (`converted`) and the snapshot through `PurchaseRepository.updateExchangeConversion`; the original currency, total and items never change;
  - `offline` stops the run and leaves everything pending;
  - `unsupported_pair` is recorded and leaves the queue;
  - any other failure is left for the next run.
- **Runs:** in the background, never blocking a screen; concurrent calls share the run in progress.
- **Messages:** History shows queued purchases as pending (`conversionPendingOffline`, `conversionPending`) rather than unavailable.

## 4. Public API & Use Cases
In `src/modules/exchange/`:

- `ResolveExchangeRateUseCase` (`application/ExchangeRateUseCases.ts`)
  - `execute(source, target)`: remote-first resolution described above.
  - `resolveFromCache(source, target)`: same-day cache only, no HTTP. Returns `rate_unavailable` when there is no fresh cache.
  - `refreshAll(currencies = SUPPORTED_CURRENCIES)`: refreshes every directed pair using the provider's bulk `getRates` (one request per base currency). A failing base does not stop the others.
- `CurrencyConverter` (`application/ExchangeRateUseCases.ts`): `convert(original, targetCurrency, resolution)` — pure conversion, no IO or formatting.
- `ReconvertPendingPurchasesUseCase` (`application/ReconvertPendingPurchasesUseCase.ts`): `execute()` runs the pending reconversion and returns `{ converted, pending, stoppedOffline }`. `isPendingConversion(purchase)` tells whether a purchase is in the queue.
- `presentExchangeStatus(status, reason)` (`presentation/ExchangeStatusPresenter.ts`): maps an `unavailable` status to the i18n keys `conversionPendingOffline`, `conversionPending` or `conversionUnavailableUnsupportedPair` (namespace `history`).

### Consumers
| Consumer | Usage |
|---|---|
| `AppServicesProvider` | Calls `refreshAll()` and then `ReconvertPendingPurchasesUseCase.execute()` in the background after app startup. |
| `PurchaseScreen` | Calls `refreshAll()` and then the pending reconversion in the background after a purchase is closed. |
| `FinalizePurchaseUseCase` | Persists the purchase first, then `execute()` + `convert()` and stores the conversion snapshot (best effort). |
| `ChangePurchaseCurrencyUseCase` | Converts draft prices with `resolveFromCache()` only — never performs HTTP. |
| `HistoryScreen` | Shows rate, quote date and converted total, or the `presentExchangeStatus` message. Runs the pending reconversion when it gains focus and reloads if a purchase was converted. |

Wiring happens in `createAppServices()` (`src/app/bootstrap/AppContainer.ts`). It injects one `FrankfurterExchangeRateProvider` and `SqliteExchangeRateRepository` into `ResolveExchangeRateUseCase`, and the same provider (as `HistoricalExchangeRateProvider`) with `SqlitePurchaseRepository` into `ReconvertPendingPurchasesUseCase`.

## 5. Persistence
Introduced by migration `005_purchase_exchange_snapshots`:

- **`exchange_rates`** (cache, one row per directed pair, primary key `(source_currency, target_currency)`): `rate`, `reference_date`, `fetched_at`, `provider`. Written with `INSERT OR REPLACE` by `SqliteExchangeRateRepository`.
- **`purchases`** snapshot columns (owned by `purchases`): `cycle_currency_code`, `original_total_in_minor_units`, `converted_total_in_minor_units`, `exchange_conversion_status`, `exchange_unavailable_reason` and `exchange_rate_*` (rate, currencies, reference date, fetched at, provider, source).

## 6. Testing
- Unit: `tests/unit/FrankfurterExchangeRateProvider.test.ts` — failure classification (no network, DNS, socket, timeout, 5xx, 429, 404/422, malformed body, success) and the resulting history message key end to end.
- Unit: `tests/unit/ExchangeRateUseCases.test.ts` — formatting precision, deterministic conversion, remote/cache policy, stale and previous-day cache rejection, bulk refresh, identical currencies and status presentation.
- Unit: `tests/unit/FrankfurterExchangeRateProvider.test.ts` also covers historical quotes — the dated URL, the business day returned for a weekend, failure classification and malformed dates.
- Unit: `tests/unit/ExchangeRateUseCases.test.ts` also covers `isRetryableExchangeFailure` and the pending message keys.
- Integration: `tests/integration/FinalizePurchaseExchange.test.ts` — a foreign-currency purchase is persisted even when the exchange is unavailable.
- Integration: `tests/integration/ReconvertPendingPurchases.test.ts` — conversion with the purchase date quote preserving the original total, one request per date and pair, skipped purchases, stop on `offline`, `unsupported_pair` recorded and shared concurrent runs.

## 7. Related Documents
- [ADR 016 — Locale and Currency Strategy](../adr/016-locale-currency-strategy.md)
- [ADR 017 — Multi-Currency Exchange-Rate Strategy](../adr/017-multi-currency-exchange-rate-strategy.md)
- [ADR 022 — Pending Exchange Reconversion](../adr/022-pending-exchange-reconversion.md)
- [Purchases module](purchases.md) · [History module](history.md)
