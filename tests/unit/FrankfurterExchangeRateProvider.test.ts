import { ExchangeProviderError, ExchangeRateRepository, ExchangeRateSnapshot } from '../../src/core/exchange/ExchangeRate';
import { FrankfurterExchangeRateProvider } from '../../src/infrastructure/exchange/FrankfurterExchangeRateProvider';
import { ResolveExchangeRateUseCase } from '../../src/modules/exchange/application/ExchangeRateUseCases';
import { presentExchangeStatus } from '../../src/modules/exchange/presentation/ExchangeStatusPresenter';

type FetchResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (input: string, init?: { signal?: AbortSignal }) => Promise<FetchResponse>;

const now = () => new Date('2026-08-28T09:00:00.000Z');

const jsonResponse = (status: number, body: unknown): FetchResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const provider = (fetcher: Fetcher, timeoutMs = 5000) => new FrankfurterExchangeRateProvider(fetcher, now, timeoutMs);

/** Never answers; rejects like a real fetch when the request is aborted. */
const hangingFetcher: Fetcher = (_input, init) => new Promise((_resolve, reject) => {
  init?.signal?.addEventListener('abort', () => {
    const error = new Error('Aborted');
    error.name = 'AbortError';
    reject(error);
  });
});

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ExchangeProviderError);
    return (error as ExchangeProviderError).reason;
  }
  throw new Error('expected the provider to fail');
}

describe('FrankfurterExchangeRateProvider failure classification', () => {
  it('returns a remote snapshot on success', async () => {
    const fetcher = jest.fn<Promise<FetchResponse>, Parameters<Fetcher>>(async () => jsonResponse(200, { date: '2026-08-28', rates: { BRL: 5.2568 } }));

    const snapshot = await provider(fetcher).getRate('USD', 'BRL');

    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.frankfurter.app/latest?base=USD&symbols=BRL');
    expect(snapshot).toEqual({
      sourceCurrency: 'USD',
      targetCurrency: 'BRL',
      rate: '5.2568',
      referenceDate: '2026-08-28',
      fetchedAt: '2026-08-28T09:00:00.000Z',
      provider: 'Frankfurter',
      source: 'remote',
    });
  });

  it.each([
    ['React Native network failure', new TypeError('Network request failed')],
    ['Node/undici DNS failure', Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } })],
    ['socket reset', Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })],
    ['non-Error rejection', 'network down'],
  ])('maps %s to offline', async (_label, failure) => {
    const fetcher: Fetcher = async () => { throw failure; };
    await expect(reasonOf(provider(fetcher).getRate('USD', 'BRL'))).resolves.toBe('offline');
  });

  it('maps a timeout to offline', async () => {
    await expect(reasonOf(provider(hangingFetcher, 10).getRate('USD', 'BRL'))).resolves.toBe('offline');
  });

  it('maps a timeout while reading the body to offline', async () => {
    const fetcher: Fetcher = async (_input, init) => ({
      ok: true,
      status: 200,
      json: () => hangingFetcher('', init),
    });
    await expect(reasonOf(provider(fetcher, 10).getRate('USD', 'BRL'))).resolves.toBe('offline');
  });

  it.each([500, 502, 503, 429])('maps HTTP %i to provider_unavailable', async (status) => {
    const fetcher: Fetcher = async () => jsonResponse(status, { message: 'error' });
    await expect(reasonOf(provider(fetcher).getRate('USD', 'BRL'))).resolves.toBe('provider_unavailable');
  });

  it.each([404, 422])('maps HTTP %i to unsupported_pair', async (status) => {
    const fetcher: Fetcher = async () => jsonResponse(status, { message: 'not found' });
    await expect(reasonOf(provider(fetcher).getRate('USD', 'BRL'))).resolves.toBe('unsupported_pair');
  });

  it('maps malformed bodies to invalid_response', async () => {
    const missingDate: Fetcher = async () => jsonResponse(200, { rates: { BRL: 5 } });
    const invalidJson: Fetcher = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } });
    const missingRate: Fetcher = async () => jsonResponse(200, { date: '2026-08-28', rates: {} });

    await expect(reasonOf(provider(missingDate).getRate('USD', 'BRL'))).resolves.toBe('invalid_response');
    await expect(reasonOf(provider(invalidJson).getRate('USD', 'BRL'))).resolves.toBe('invalid_response');
    await expect(reasonOf(provider(missingRate).getRate('USD', 'BRL'))).resolves.toBe('invalid_response');
  });
});

describe('offline conversion message end to end', () => {
  const emptyRepository: ExchangeRateRepository = {
    async getLatest(): Promise<ExchangeRateSnapshot | null> { return null; },
    async save(): Promise<void> { /* not reached */ },
  };

  it.each([
    ['no network', (async () => { throw new TypeError('Network request failed'); }) as Fetcher, 'conversionUnavailableOffline'],
    ['timeout', hangingFetcher, 'conversionUnavailableOffline'],
    ['HTTP 503', (async () => jsonResponse(503, {})) as Fetcher, 'conversionUnavailable'],
    ['HTTP 404', (async () => jsonResponse(404, {})) as Fetcher, 'conversionUnavailableUnsupportedPair'],
  ])('shows the right history message for %s', async (_label, fetcher, expectedKey) => {
    const resolver = new ResolveExchangeRateUseCase(provider(fetcher, 10), emptyRepository, now);

    const resolution = await resolver.execute('USD', 'BRL');

    expect(resolution.status).toBe('unavailable');
    expect(presentExchangeStatus('unavailable', resolution.reason)).toBe(expectedKey);
  });

  it('keeps the message-based contract for providers that throw plain errors', async () => {
    const legacy = { async getRate(): Promise<ExchangeRateSnapshot> { throw new Error('offline'); } };
    const resolution = await new ResolveExchangeRateUseCase(legacy, emptyRepository, now).execute('USD', 'BRL');
    expect(resolution.reason).toBe('offline');
  });
});

describe('FrankfurterExchangeRateProvider historical quotes', () => {
  it('requests the purchase date and keeps the business day the provider answers with', async () => {
    const fetcher = jest.fn<Promise<FetchResponse>, Parameters<Fetcher>>(async () => jsonResponse(200, { date: '2026-08-28', rates: { BRL: 5.31 } }));

    // 2026-08-30 is a Sunday: Frankfurter answers with Friday's quote.
    const snapshot = await provider(fetcher).getHistoricalRate('USD', 'BRL', '2026-08-30');

    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.frankfurter.app/2026-08-30?base=USD&symbols=BRL');
    expect(snapshot).toEqual({
      sourceCurrency: 'USD',
      targetCurrency: 'BRL',
      rate: '5.31',
      referenceDate: '2026-08-28',
      fetchedAt: '2026-08-28T09:00:00.000Z',
      provider: 'Frankfurter',
      source: 'remote',
    });
  });

  it.each([
    ['no network', (async () => { throw new TypeError('Network request failed'); }) as Fetcher, 'offline'],
    ['HTTP 404', (async () => jsonResponse(404, {})) as Fetcher, 'unsupported_pair'],
    ['HTTP 503', (async () => jsonResponse(503, {})) as Fetcher, 'provider_unavailable'],
    ['missing rate', (async () => jsonResponse(200, { date: '2026-08-28', rates: {} })) as Fetcher, 'invalid_response'],
  ])('classifies %s like the latest quote', async (_label, fetcher, reason) => {
    await expect(reasonOf(provider(fetcher).getHistoricalRate('USD', 'BRL', '2026-08-28'))).resolves.toBe(reason);
  });

  it('rejects a malformed date before any request', async () => {
    const fetcher = jest.fn<Promise<FetchResponse>, Parameters<Fetcher>>();
    await expect(provider(fetcher).getHistoricalRate('USD', 'BRL', 'latest')).rejects.toThrow(RangeError);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
