import { FixedClock } from '../../src/core/date/AppClock';
import { LocalDate } from '../../src/core/date/LocalDate';
import { MonthlyRate } from '../../src/core/pricing/Deflator';
import {
  InflationIndexProvider,
  InflationProviderError,
  IpcaClassification,
  IpcaTableId,
  MonthlyRateQuery,
} from '../../src/core/pricing/InflationIndexProvider';
import { parseIpcaNode, IpcaNode } from '../../src/core/pricing/IpcaTree';
import { createMarketRepositories } from '../../src/app/bootstrap/createMarketServices';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqliteCategoryRepository, SqliteProductRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { RefreshInflationIndexUseCase, isInflationRefreshDue } from '../../src/modules/markets/application/InflationIndexUseCases';
import { GetMarketSettingsUseCase } from '../../src/modules/markets/application/MarketSettingsUseCases';

const nodes = (entries: ReadonlyArray<[string, string]>): IpcaNode[] =>
  entries.map(([id, name]) => parseIpcaNode(id, name) as IpcaNode);

const IPCA: IpcaClassification = {
  tableId: '7060', variableId: '63', classificationId: '315',
  nodes: nodes([['7169', 'Índice geral'], ['7171', '11.Alimentação no domicílio'], ['7205', '1103003.Tomate'], ['7300', '5101.Artigos de limpeza'], ['7210', '1104001.Banana-prata']]),
};
/** IPCA-15 publishes the same codes under its own category ids. */
const IPCA15: IpcaClassification = {
  tableId: '7062', variableId: '355', classificationId: '315',
  nodes: nodes([['9171', '11.Alimentação no domicílio'], ['9205', '1103003.Tomate'], ['9300', '5101.Artigos de limpeza']]),
};

class FakeIbge implements InflationIndexProvider {
  readonly queries: MonthlyRateQuery[] = [];
  failure: { table: IpcaTableId | 'all'; reason: 'offline' | 'provider_unavailable' } | null = null;

  async getClassification(tableId: IpcaTableId): Promise<IpcaClassification> {
    this.fail(tableId);
    return tableId === '7060' ? IPCA : IPCA15;
  }

  async getMonthlyRates(query: MonthlyRateQuery): Promise<MonthlyRate[]> {
    this.fail(query.classification.tableId);
    this.queries.push(query);
    const month = query.classification.tableId === '7060' ? '2026-10' : '2026-11';
    return query.categoryIds.map((categoryId) => ({ tableId: query.classification.tableId, region: 'BR', categoryId, month, ratePercent: 0.5 }));
  }

  async getRegions() {
    return [];
  }

  private fail(tableId: IpcaTableId) {
    if (this.failure && (this.failure.table === 'all' || this.failure.table === tableId)) throw new InflationProviderError(this.failure.reason);
  }
}

async function setup(today = '2026-12-05T12:00:00-03:00') {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const clock = new FixedClock(today);
  const now = clock.now().toISOString();
  const repos = createMarketRepositories(driver);
  const productRepo = new SqliteProductRepository(driver);
  const categoryRepo = new SqliteCategoryRepository(driver);
  await categoryRepo.saveCategory({ id: 'cleaning', name: 'Limpeza', ipcaCategoryId: '7300', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'tomato', name: 'Tomate italiano', categoryId: 'cleaning', ipcaCategoryId: '7205', createdAt: now, updatedAt: now });
  await productRepo.saveProduct({ id: 'soap', name: 'Sabão', categoryId: 'cleaning', createdAt: now, updatedAt: now });
  const provider = new FakeIbge();
  const invalidator = { invalidate: jest.fn() };
  const useCase = new RefreshInflationIndexUseCase(
    provider, repos.inflationIndexRepo, productRepo, categoryRepo, new GetMarketSettingsUseCase(repos.settingsRepo), repos.settingsRepo, invalidator, clock,
  );
  return { repos, productRepo, provider, invalidator, useCase, clock };
}

describe('isInflationRefreshDue', () => {
  it('waits for the day IPCA comes out each month', () => {
    expect(isInflationRefreshDue(null, LocalDate.parse('2026-12-05'))).toBe(true);
    expect(isInflationRefreshDue('2026-11-12', LocalDate.parse('2026-12-05'))).toBe(false);
    expect(isInflationRefreshDue('2026-11-09', LocalDate.parse('2026-12-05'))).toBe(true);
    expect(isInflationRefreshDue('2026-11-12', LocalDate.parse('2026-12-10'))).toBe(true);
    expect(isInflationRefreshDue('2026-12-10', LocalDate.parse('2026-12-31'))).toBe(false);
    expect(isInflationRefreshDue('2025-12-20', LocalDate.parse('2026-01-03'))).toBe(false);
  });
});

describe('RefreshInflationIndexUseCase', () => {
  it('downloads the classification and only the nodes in use, with IPCA-15 stored under the IPCA ids', async () => {
    const { repos, provider, invalidator, useCase } = await setup();

    expect(await useCase.execute()).toEqual({ status: 'updated', latestMonth: '2026-10' });

    expect(await repos.inflationIndexRepo.getNodes()).toHaveLength(IPCA.nodes.length);
    expect(provider.queries.map((query) => [query.classification.tableId, [...query.categoryIds].sort(), query.months])).toEqual([
      ['7060', ['7171', '7205', '7300'], 24],
      ['7062', ['9171', '9205', '9300'], 3],
    ]);
    const rates = await repos.inflationIndexRepo.getRates();
    expect(rates.filter((rate) => rate.tableId === '7062').map((rate) => rate.categoryId).sort()).toEqual(['7171', '7205', '7300']);
    expect(await repos.settingsRepo.get('pricing.ipcaRefreshedOn')).toBe('2026-12-05');
    expect(invalidator.invalidate).toHaveBeenCalledTimes(1);
  });

  it('does not download again in the same month, unless a node in use has no data or it is forced', async () => {
    const { provider, productRepo, useCase, clock } = await setup();
    await useCase.execute();
    provider.queries.length = 0;

    expect(await useCase.execute()).toEqual({ status: 'not_due' });
    expect(provider.queries).toEqual([]);

    const now = clock.now().toISOString();
    await productRepo.saveProduct({ id: 'banana', name: 'Banana prata', categoryId: 'cleaning', ipcaCategoryId: '7210', createdAt: now, updatedAt: now });
    expect((await useCase.execute()).status).toBe('updated');
    expect(provider.queries[0]?.categoryIds).toContain('7210');

    expect((await useCase.execute({ force: true })).status).toBe('updated');
  });

  it('reports a failure and keeps the cache when IPCA is unreachable', async () => {
    const { repos, provider, invalidator, useCase } = await setup();
    provider.failure = { table: 'all', reason: 'offline' };

    expect(await useCase.execute()).toEqual({ status: 'failed', reason: 'offline' });
    expect(await repos.inflationIndexRepo.getRates()).toEqual([]);
    expect(await repos.settingsRepo.get('pricing.ipcaRefreshedOn')).toBeNull();
    expect(invalidator.invalidate).not.toHaveBeenCalled();
  });

  it('keeps the IPCA it downloaded when only IPCA-15 fails', async () => {
    const { repos, provider, useCase } = await setup();
    provider.failure = { table: '7062', reason: 'provider_unavailable' };

    expect((await useCase.execute()).status).toBe('updated');
    const rates = await repos.inflationIndexRepo.getRates();
    expect(rates.every((rate) => rate.tableId === '7060')).toBe(true);
    expect(rates).toHaveLength(3);
  });

  it('shares a refresh in progress', async () => {
    const { provider, useCase } = await setup();
    const [first, second] = await Promise.all([useCase.execute(), useCase.execute()]);
    expect(first).toBe(second);
    expect(provider.queries).toHaveLength(2);
  });
});
