import { ExchangeRateProvider, ExchangeRateSnapshot } from '../../core/exchange/ExchangeRate';
import { CurrencyCode, DecimalString } from '../../core/money/Money';

type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Frankfurter adapter. It is intentionally the only place that knows HTTP. */
export class FrankfurterExchangeRateProvider implements ExchangeRateProvider {
  constructor(private readonly fetcher: FetchLike = fetch as unknown as FetchLike, private readonly now: () => Date = () => new Date()) {}

  async getRate(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeRateSnapshot> {
    const [snapshot] = await this.getRates(sourceCurrency, [targetCurrency]);
    if (!snapshot) throw new Error('invalid_response');
    return snapshot;
  }

  async getRates(sourceCurrency: CurrencyCode, targetCurrencies: readonly CurrencyCode[]): Promise<ReadonlyArray<ExchangeRateSnapshot>> {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const url = `https://api.frankfurter.app/latest?base=${sourceCurrency}&symbols=${targetCurrencies.join(',')}`;
      const response = await this.fetcher(url, controller ? { signal: controller.signal } : undefined);
      if (response.status === 404 || response.status === 422) throw new Error('unsupported_pair');
      if (!response.ok) throw new Error('provider_unavailable');
      const body = await response.json() as { date?: unknown; rates?: Record<string, unknown> };
      if (!body.date || typeof body.date !== 'string' || !body.rates) {
        throw new Error('invalid_response');
      }
      const fetchedAt = this.now().toISOString();
      return targetCurrencies.flatMap((targetCurrency) => {
        const rawRate = body.rates?.[targetCurrency];
        if ((typeof rawRate !== 'number' && typeof rawRate !== 'string') || !/^\d+(?:\.\d+)?$/.test(String(rawRate))) return [];
        return [{ sourceCurrency, targetCurrency, rate: String(rawRate) as DecimalString, referenceDate: body.date as string, fetchedAt, provider: 'Frankfurter', source: 'remote' as const }];
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw new Error('provider_unavailable');
      throw error;
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
}
