import { ExchangeProviderError, ExchangeRateProvider, ExchangeRateSnapshot } from '../../core/exchange/ExchangeRate';
import { CurrencyCode, DecimalString } from '../../core/money/Money';

type FetchResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<FetchResponse>;

const DEFAULT_TIMEOUT_MS = 5000;

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/**
 * Frankfurter adapter. It is intentionally the only place that knows HTTP.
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
    private readonly fetcher: FetchLike = fetch as unknown as FetchLike,
    private readonly now: () => Date = () => new Date(),
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {}

  async getRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot> {
    const [snapshot] = await this.getRates(sourceCurrency, [targetCurrency]);
    if (!snapshot) throw new ExchangeProviderError('invalid_response');
    return snapshot;
  }

  async getRates(sourceCurrency: CurrencyCode, targetCurrencies: readonly CurrencyCode[]): Promise<ReadonlyArray<ExchangeRateSnapshot>> {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    try {
      const url = `https://api.frankfurter.app/latest?base=${sourceCurrency}&symbols=${targetCurrencies.join(',')}`;
      const response = await this.request(url, controller);
      if (response.status === 404 || response.status === 422) throw new ExchangeProviderError('unsupported_pair');
      if (!response.ok) throw new ExchangeProviderError('provider_unavailable');
      const body = await this.readBody(response);
      if (!body.date || typeof body.date !== 'string' || !body.rates) {
        throw new ExchangeProviderError('invalid_response');
      }
      const fetchedAt = this.now().toISOString();
      return targetCurrencies.flatMap((targetCurrency) => {
        const rawRate = body.rates?.[targetCurrency];
        if ((typeof rawRate !== 'number' && typeof rawRate !== 'string') || !/^\d+(?:\.\d+)?$/.test(String(rawRate))) return [];
        return [{ sourceCurrency, targetCurrency, rate: String(rawRate) as DecimalString, referenceDate: body.date as string, fetchedAt, provider: 'Frankfurter', source: 'remote' as const }];
      });
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  /** Any rejection before an HTTP response exists is a connectivity failure. */
  private async request(url: string, controller: AbortController | null): Promise<FetchResponse> {
    try {
      return await this.fetcher(url, controller ? { signal: controller.signal } : undefined);
    } catch {
      throw new ExchangeProviderError('offline');
    }
  }

  private async readBody(response: FetchResponse): Promise<{ date?: unknown; rates?: Record<string, unknown> }> {
    try {
      return await response.json() as { date?: unknown; rates?: Record<string, unknown> };
    } catch (error) {
      // The timeout can also fire while the body is still streaming.
      throw new ExchangeProviderError(isAbortError(error) ? 'offline' : 'invalid_response');
    }
  }
}
