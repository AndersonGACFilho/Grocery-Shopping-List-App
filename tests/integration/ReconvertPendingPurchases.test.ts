import { ExchangeProviderError, ExchangeRateSnapshot, HistoricalExchangeRateProvider } from '../../src/core/exchange/ExchangeRate';
import { PurchaseWithItems } from '../../src/core/domain/entities';
import { CurrencyCode } from '../../src/core/money/Money';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqlitePurchaseRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { ReconvertPendingPurchasesUseCase } from '../../src/modules/exchange/application/ReconvertPendingPurchasesUseCase';

type Answer = { rate: string; referenceDate?: string } | ExchangeProviderError;

class ScriptedProvider implements HistoricalExchangeRateProvider {
  readonly calls: string[] = [];
  constructor(private readonly answers: Record<string, Answer>) {}

  async getHistoricalRate(source: CurrencyCode, target: CurrencyCode, date: string): Promise<ExchangeRateSnapshot> {
    const key = `${source}>${target}@${date}`;
    this.calls.push(key);
    const answer = this.answers[key] ?? new ExchangeProviderError('offline');
    if (answer instanceof ExchangeProviderError) throw answer;
    return {
      sourceCurrency: source, targetCurrency: target, rate: answer.rate, referenceDate: answer.referenceDate ?? date,
      fetchedAt: '2026-12-05T12:00:00.000Z', provider: 'Frankfurter', source: 'remote',
    };
  }
}

const purchase = (id: string, overrides: Partial<PurchaseWithItems>): PurchaseWithItems => ({
  id, cycleId: 'cycle', purchaseDate: '2026-11-07', purchaseTime: '10:00:00', totalInCents: 10000, createdAt: 'x',
  currencyCode: 'USD', originalCurrency: 'USD', originalTotalInMinorUnits: 10000, cycleCurrency: 'BRL',
  convertedTotalInMinorUnits: null, exchangeConversionStatus: 'unavailable', exchangeUnavailableReason: 'offline', exchangeRateSnapshot: null,
  items: [], ...overrides,
});

async function setup(purchases: PurchaseWithItems[], answers: Record<string, Answer>) {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const repo = new SqlitePurchaseRepository(driver);
  for (const item of purchases) await repo.savePurchaseWithItems(item);
  const provider = new ScriptedProvider(answers);
  return { repo, provider, useCase: new ReconvertPendingPurchasesUseCase(repo, provider) };
}

describe('ReconvertPendingPurchasesUseCase', () => {
  it('converts pending purchases with the quote of the purchase date, one request per date and pair', async () => {
    const { repo, provider, useCase } = await setup([
      purchase('a', {}),
      purchase('b', { originalTotalInMinorUnits: 2550, totalInCents: 2550, exchangeUnavailableReason: 'provider_unavailable' }),
      purchase('c', { purchaseDate: '2026-11-08', originalCurrency: 'EUR', currencyCode: 'EUR' }),
    ], {
      'USD>BRL@2026-11-07': { rate: '5.3000', referenceDate: '2026-11-06' },
      'EUR>BRL@2026-11-08': { rate: '6.1' },
    });

    const result = await useCase.execute();

    expect(result).toEqual({ converted: 3, pending: 0, stoppedOffline: false });
    expect(provider.calls).toEqual(['USD>BRL@2026-11-07', 'EUR>BRL@2026-11-08']);
    const a = await repo.getPurchaseById('a');
    expect(a).toMatchObject({
      originalCurrency: 'USD', originalTotalInMinorUnits: 10000, totalInCents: 10000,
      convertedTotalInMinorUnits: 53000, exchangeConversionStatus: 'converted', exchangeUnavailableReason: null,
    });
    expect(a?.exchangeRateSnapshot).toMatchObject({ rate: '5.3000', referenceDate: '2026-11-06', source: 'remote' });
    expect((await repo.getPurchaseById('b'))?.convertedTotalInMinorUnits).toBe(13515);
    expect((await repo.getPurchaseById('c'))?.convertedTotalInMinorUnits).toBe(61000);
  });

  it('ignores purchases that need no conversion, were converted or have an unsupported pair', async () => {
    const { provider, useCase } = await setup([
      purchase('same', { originalCurrency: 'BRL', currencyCode: 'BRL', exchangeConversionStatus: 'not_required', exchangeUnavailableReason: null }),
      purchase('done', { exchangeConversionStatus: 'converted', exchangeUnavailableReason: null, convertedTotalInMinorUnits: 50000 }),
      purchase('pair', { exchangeUnavailableReason: 'unsupported_pair' }),
    ], {});

    expect(await useCase.execute()).toEqual({ converted: 0, pending: 0, stoppedOffline: false });
    expect(provider.calls).toEqual([]);
  });

  it('stops at the first offline failure and keeps everything pending', async () => {
    const { repo, provider, useCase } = await setup([
      purchase('old', { purchaseDate: '2026-10-01' }),
      purchase('new', { purchaseDate: '2026-11-01' }),
    ], {});

    expect(await useCase.execute()).toEqual({ converted: 0, pending: 2, stoppedOffline: true });
    expect(provider.calls).toEqual(['USD>BRL@2026-10-01']);
    expect((await repo.getPurchaseById('old'))).toMatchObject({ exchangeConversionStatus: 'unavailable', exchangeUnavailableReason: 'offline' });
  });

  it('records an unsupported pair and keeps other failures for the next run', async () => {
    const { repo, useCase } = await setup([
      purchase('jpy', { purchaseDate: '2026-10-01', originalCurrency: 'JPY', currencyCode: 'JPY' }),
      purchase('busy', { purchaseDate: '2026-10-02' }),
      purchase('ok', { purchaseDate: '2026-10-03' }),
    ], {
      'JPY>BRL@2026-10-01': new ExchangeProviderError('unsupported_pair'),
      'USD>BRL@2026-10-02': new ExchangeProviderError('provider_unavailable'),
      'USD>BRL@2026-10-03': { rate: '5' },
    });

    expect(await useCase.execute()).toEqual({ converted: 1, pending: 1, stoppedOffline: false });
    expect((await repo.getPurchaseById('jpy'))).toMatchObject({ exchangeConversionStatus: 'unavailable', exchangeUnavailableReason: 'unsupported_pair' });
    expect((await repo.getPurchaseById('busy'))).toMatchObject({ exchangeConversionStatus: 'unavailable', exchangeUnavailableReason: 'offline' });
    expect((await repo.getPurchaseById('ok'))?.exchangeConversionStatus).toBe('converted');
  });

  it('shares a run in progress instead of starting another one', async () => {
    const { provider, useCase } = await setup([purchase('a', {})], { 'USD>BRL@2026-11-07': { rate: '5' } });

    const [first, second] = await Promise.all([useCase.execute(), useCase.execute()]);

    expect(first).toBe(second);
    expect(provider.calls).toHaveLength(1);
    expect(await useCase.execute()).toEqual({ converted: 0, pending: 0, stoppedOffline: false });
  });
});
