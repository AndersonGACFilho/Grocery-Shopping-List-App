import { CurrencyCode, DecimalString, Money } from '../money/Money';

export type ExchangeConversionStatus = 'not_required' | 'converted' | 'unavailable';
export type ExchangeUnavailableReason =
  | 'offline'
  | 'provider_unavailable'
  | 'unsupported_pair'
  | 'rate_unavailable'
  | 'invalid_response'
  | 'unknown';

/**
 * Typed failure raised by exchange-rate providers. The reason is part of the
 * domain so the resolver never has to infer it from free-form messages.
 */
export class ExchangeProviderError extends Error {
  constructor(readonly reason: ExchangeUnavailableReason) {
    super(reason);
    this.name = 'ExchangeProviderError';
  }
}

export interface ExchangeRateSnapshot {
  readonly sourceCurrency: CurrencyCode;
  readonly targetCurrency: CurrencyCode;
  readonly rate: DecimalString;
  readonly referenceDate: string;
  readonly fetchedAt: string;
  readonly provider: string;
  readonly source: 'remote' | 'cache';
}

export interface ExchangeResolution {
  readonly status: 'resolved' | 'unavailable';
  readonly snapshot: ExchangeRateSnapshot | null;
  readonly reason: ExchangeUnavailableReason | null;
}

export interface ExchangeRateProvider {
  getRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot>;
  getRates?(sourceCurrency: CurrencyCode, targetCurrencies: readonly CurrencyCode[]): Promise<ReadonlyArray<ExchangeRateSnapshot>>;
}

/**
 * Quotes for a past date. Providers return the last published quote on or
 * before that date (a weekend or holiday yields the previous business day),
 * reported in the snapshot's `referenceDate`.
 */
export interface HistoricalExchangeRateProvider {
  getHistoricalRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode, date: string): Promise<ExchangeRateSnapshot>;
}

const PERMANENT_FAILURES: ReadonlySet<ExchangeUnavailableReason> = new Set<ExchangeUnavailableReason>(['unsupported_pair']);

/** A failed conversion worth trying again later (everything but an unsupported pair). */
export function isRetryableExchangeFailure(reason: ExchangeUnavailableReason | null | undefined): boolean {
  return !reason || !PERMANENT_FAILURES.has(reason);
}

export interface ExchangeRateRepository {
  getLatest(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot | null>;
  save(snapshot: ExchangeRateSnapshot): Promise<void>;
}

export interface ExchangeConversion {
  readonly original: Money;
  readonly converted: Money | null;
  readonly status: ExchangeConversionStatus;
  readonly unavailableReason: ExchangeUnavailableReason | null;
  readonly snapshot: ExchangeRateSnapshot | null;
}
