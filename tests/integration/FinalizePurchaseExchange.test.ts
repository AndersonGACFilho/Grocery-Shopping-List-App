import { FixedClock } from '../../src/core/date/AppClock';
import { ExchangeRateProvider } from '../../src/core/exchange/ExchangeRate';
import { CurrencyConverter, ResolveExchangeRateUseCase } from '../../src/modules/exchange/application/ExchangeRateUseCases';
import { FinalizePurchaseUseCase } from '../../src/modules/purchases/application/FinalizePurchaseUseCase';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqliteCategoryRepository, SqliteCycleRepository, SqliteProductRepository, SqlitePurchaseRepository, SqliteWalletRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { SqliteExchangeRateRepository } from '../../src/infrastructure/database/repositories/SqliteExchangeRateRepository';

class FailingProvider implements ExchangeRateProvider {
  async getRate(): Promise<never> { throw new Error('offline'); }
}

describe('FinalizePurchaseUseCase exchange resilience', () => {
  it('persists the original foreign purchase when exchange is unavailable', async () => {
    const driver = new MemoryDatabaseDriver();
    await runMigrations(driver);
    const clock = new FixedClock('2026-08-26T12:00:00Z');
    const wallets = new SqliteWalletRepository(driver);
    const cycles = new SqliteCycleRepository(driver);
    const categories = new SqliteCategoryRepository(driver);
    const products = new SqliteProductRepository(driver);
    const purchases = new SqlitePurchaseRepository(driver);
    await wallets.saveWallet({ id: 'default_wallet', name: 'Yur Market', defaultBudgetInCents: 120000, cycleStartDay: 10, currencyCode: 'BRL', createdAt: clock.now().toISOString(), updatedAt: clock.now().toISOString() });
    await categories.saveCategory({ id: 'category', name: 'Sem categoria', createdAt: clock.now().toISOString(), updatedAt: clock.now().toISOString() });
    await products.saveProduct({ id: 'product', name: 'Arroz', categoryId: 'category', createdAt: clock.now().toISOString(), updatedAt: clock.now().toISOString() });

    const resolver = new ResolveExchangeRateUseCase(new FailingProvider(), new SqliteExchangeRateRepository(driver), () => clock.now());
    const useCase = new FinalizePurchaseUseCase(driver, purchases, products, cycles, wallets, clock, resolver, new CurrencyConverter());
    const saved = await useCase.execute({ currencyCode: 'USD', items: [{ productId: 'product', quantity: 1, unitPriceInCents: 10000 }] });

    expect(saved).toMatchObject({ originalCurrency: 'USD', originalTotalInMinorUnits: 10000, cycleCurrency: 'BRL', convertedTotalInMinorUnits: null, exchangeConversionStatus: 'unavailable', exchangeUnavailableReason: 'offline' });
    expect((await purchases.getPurchaseById(saved.id))?.originalCurrency).toBe('USD');
    await driver.close();
  });
});
