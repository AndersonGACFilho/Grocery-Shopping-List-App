import { ExchangeRateProvider, ExchangeRateRepository, ExchangeRateSnapshot } from '../../src/core/exchange/ExchangeRate';
import { convertMoney, formatMoney } from '../../src/core/money/Money';
import { CurrencyConverter, ResolveExchangeRateUseCase } from '../../src/modules/exchange/application/ExchangeRateUseCases';
import { presentExchangeStatus } from '../../src/modules/exchange/presentation/ExchangeStatusPresenter';

const snapshot: ExchangeRateSnapshot = {
  sourceCurrency: 'USD', targetCurrency: 'BRL', rate: '5.2568', referenceDate: '2026-08-27', fetchedAt: '2026-08-27T10:00:00.000Z', provider: 'Fake', source: 'remote',
};

class FakeRepository implements ExchangeRateRepository {
  constructor(private value: ExchangeRateSnapshot | null = null) {}
  async getLatest(): Promise<ExchangeRateSnapshot | null> { return this.value; }
  async save(value: ExchangeRateSnapshot): Promise<void> { this.value = value; }
}

class FakeProvider implements ExchangeRateProvider {
  constructor(private readonly result: ExchangeRateSnapshot | Error) {}
  async getRate(): Promise<ExchangeRateSnapshot> {
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
}

describe('multi-currency exchange policy', () => {
  const now = () => new Date('2026-08-28T09:00:00.000Z');

  it('formats zero, cents, thousands, negatives and JPY with metadata precision', () => {
    expect(formatMoney(0, 'pt-BR', 'BRL')).toBe('R$ 0,00');
    expect(formatMoney(5, 'en-US', 'USD')).toBe('$0.05');
    expect(formatMoney(123456, 'pt-BR', 'BRL')).toBe('R$ 1.234,56');
    expect(formatMoney(-100, 'en-US', 'USD')).toBe('-$1.00');
    expect(formatMoney(1234, 'ja-JP', 'JPY')).toBe('￥1,234');
  });

  it('converts minor units deterministically without float arithmetic', () => {
    expect(convertMoney({ minorUnits: 10000, currency: 'USD' }, 'BRL', '5.2568')).toEqual({ minorUnits: 52568, currency: 'BRL' });
    expect(convertMoney({ minorUnits: 100, currency: 'USD' }, 'JPY', '150.5')).toEqual({ minorUnits: 151, currency: 'JPY' });
  });

  it('uses remote and stores it, then falls back to a recent cache', async () => {
    const repository = new FakeRepository();
    const remote = new ResolveExchangeRateUseCase(new FakeProvider(snapshot), repository, now);
    expect((await remote.execute('USD', 'BRL')).snapshot?.source).toBe('remote');
    const cached = new ResolveExchangeRateUseCase(new FakeProvider(new Error('offline')), repository, now);
    expect((await cached.execute('USD', 'BRL')).snapshot?.source).toBe('cache');
  });

  it('does not use stale cache and marks conversion unavailable without throwing', async () => {
    const stale = { ...snapshot, fetchedAt: '2026-08-19T09:00:00.000Z' };
    const result = await new ResolveExchangeRateUseCase(new FakeProvider(new Error('offline')), new FakeRepository(stale), now).execute('USD', 'BRL');
    expect(result).toMatchObject({ status: 'unavailable', reason: 'offline', snapshot: null });
    const conversion = new CurrencyConverter().convert({ minorUnits: 10000, currency: 'USD' }, 'BRL', result);
    expect(conversion).toMatchObject({ status: 'unavailable', converted: null, unavailableReason: 'offline' });
  });

  it('does not ask for a rate for identical currencies', async () => {
    const provider = new FakeProvider(new Error('should not run'));
    const result = await new ResolveExchangeRateUseCase(provider, new FakeRepository(), now).execute('BRL', 'BRL');
    expect(result).toEqual({ status: 'resolved', snapshot: null, reason: null });
  });

  it('maps unavailable exchange states to presentation keys without UI logic', () => {
    expect(presentExchangeStatus('unavailable', 'offline')).toBe('conversionUnavailableOffline');
    expect(presentExchangeStatus('unavailable', 'unsupported_pair')).toBe('conversionUnavailableUnsupportedPair');
    expect(presentExchangeStatus('unavailable', 'provider_unavailable')).toBe('conversionUnavailable');
    expect(presentExchangeStatus('converted', null)).toBeNull();
  });
});
