import { FixedClock } from '../../src/core/date/AppClock';
import { InitializeCurrencyPreferenceUseCase } from '../../src/modules/settings/application/InitializeCurrencyPreferenceUseCase';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqliteWalletRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';

describe('InitializeCurrencyPreferenceUseCase', () => {
  it('uses the detected currency only for the first wallet and preserves later choices', async () => {
    const driver = new MemoryDatabaseDriver();
    await runMigrations(driver);
    const repository = new SqliteWalletRepository(driver);
    const useCase = new InitializeCurrencyPreferenceUseCase(repository, new FixedClock('2026-08-27T10:00:00Z'));

    expect((await useCase.execute('USD')).currencyCode).toBe('USD');
    expect((await useCase.execute('BRL')).currencyCode).toBe('USD');
    await driver.close();
  });
});
