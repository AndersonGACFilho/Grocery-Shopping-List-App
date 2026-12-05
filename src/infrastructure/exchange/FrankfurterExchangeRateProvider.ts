import { ExchangeProviderError, ExchangeRateProvider, ExchangeRateSnapshot } from '../../core/exchange/ExchangeRate';
import { CurrencyCode, DecimalString } from '../../core/money/Money';
import {
  DEFAULT_HTTP_TIMEOUT_MS,
  HttpFetcher,
  HttpJsonResponse,
  NetworkUnavailableError,
  defaultHttpFetcher,
  requestJson,
} from '../http/fetchWithTimeout';

type FrankfurterBody = { date?: unknown; rates?: Record<string, unknown> };

/**
 * Frankfurter adapter. It is intentionally the only place that knows the
 * Frankfurter URL and payload; timeouts and connectivity failures come from
 * the shared {@link requestJson} policy.
 *
 * Failure classification:
 * - the request never produced an HTTP response (no network, DNS, socket,
 *   platform network error) or it timed out → `offline`;
 * - HTTP 404/422 → `unsupported_pair`;
 * - any other HTTP error (5xx, 429, ...) → `provider_unavailable`;
 * - malformed body → `invalid_response`.
 */
export class FrankfurterExchangeRateProvider implements ExchangeRateProvider {
  constructor(
    private readonly fetcher: HttpFetcher = defaultHttpFetcher,
    private readonly now: () => Date = () => new Date(),
    private readonly timeoutMs: number = DEFAULT_HTTP_TIMEOUT_MS,
  ) {}

  async getRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot> {
    const [snapshot] = await this.getRates(sourceCurrency, [targetCurrency]);
    if (!snapshot) throw new ExchangeProviderError('invalid_response');
    return snapshot;
  }

  async getRates(sourceCurrency: CurrencyCode, targetCurrencies: readonly CurrencyCode[]): Promise<ReadonlyArray<ExchangeRateSnapshot>> {
    const url = `https://api.frankfurter.app/latest?base=${sourceCurrency}&symbols=${targetCurrencies.join(',')}`;
    const response = await this.request(url);
    if (response.status === 404 || response.status === 422) throw new ExchangeProviderError('unsupported_pair');
    if (!response.ok) throw new ExchangeProviderError('provider_unavailable');
    if (response.body.kind !== 'json') throw new ExchangeProviderError('invalid_response');
    const body = (response.body.value ?? {}) as FrankfurterBody;
    if (!body.date || typeof body.date !== 'string' || !body.rates) {
      throw new ExchangeProviderError('invalid_response');
    }
    const referenceDate = body.date;
    const fetchedAt = this.now().toISOString();
    return targetCurrencies.flatMap((targetCurrency) => {
      const rawRate = body.rates?.[targetCurrency];
      if ((typeof rawRate !== 'number' && typeof rawRate !== 'string') || !/^\d+(?:\.\d+)?$/.test(String(rawRate))) return [];
      return [{ sourceCurrency, targetCurrency, rate: String(rawRate) as DecimalString, referenceDate, fetchedAt, provider: 'Frankfurter', source: 'remote' as const }];
    });
  }

  private async request(url: string): Promise<HttpJsonResponse> {
    try {
      return await requestJson(this.fetcher, url, { timeoutMs: this.timeoutMs });
    } catch (error) {
      if (error instanceof NetworkUnavailableError) throw new ExchangeProviderError('offline');
      throw error;
    }
  }
}
