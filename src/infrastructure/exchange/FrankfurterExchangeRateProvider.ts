import { ExchangeRateProvider, ExchangeRateSnapshot } from '../../core/exchange/ExchangeRate';
import { CurrencyCode, DecimalString } from '../../core/money/Money';

type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Frankfurter adapter. It is intentionally the only place that knows HTTP. */
export class FrankfurterExchangeRateProvider implements ExchangeRateProvider {
  constructor(private readonly fetcher: FetchLike = fetch as unknown as FetchLike, private readonly now: () => Date = () => new Date()) {}

  async getRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot> {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const url = `https://api.frankfurter.app/latest?base=${sourceCurrency}&symbols=${targetCurrency}`;
      const response = await this.fetcher(url, controller ? { signal: controller.signal } : undefined);
      if (response.status === 404 || response.status === 422) throw new Error('unsupported_pair');
      if (!response.ok) throw new Error('provider_unavailable');
      const body = await response.json() as { date?: unknown; rates?: Record<string, unknown> };
      const rawRate = body.rates?.[targetCurrency];
      if ((typeof rawRate !== 'number' && typeof rawRate !== 'string') || !/^\d+(?:\.\d+)?$/.test(String(rawRate)) || !body.date || typeof body.date !== 'string') {
        throw new Error('invalid_response');
      }
      return { sourceCurrency, targetCurrency, rate: String(rawRate) as DecimalString, referenceDate: body.date, fetchedAt: this.now().toISOString(), provider: 'Frankfurter', source: 'remote' };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw new Error('provider_unavailable');
      throw error;
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
}
