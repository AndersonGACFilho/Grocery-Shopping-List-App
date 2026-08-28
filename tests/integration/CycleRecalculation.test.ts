import { FixedClock } from '../../src/core/date/AppClock';
import { BillingCycle, PurchaseWithItems, Wallet } from '../../src/core/domain/entities';
import { ChangeCycleClosingDayUseCase } from '../../src/modules/cycles/application/ChangeCycleClosingDayUseCase';
import { SqliteCycleRepository, SqlitePurchaseRepository, SqliteWalletRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';

describe('Cycle recalculation persistence', () => {
  it('updates cycle associations in place and keeps purchase history intact', async () => {
    const driver = new MemoryDatabaseDriver();
    await runMigrations(driver);
    const walletRepository = new SqliteWalletRepository(driver);
    const cycleRepository = new SqliteCycleRepository(driver);
    const purchaseRepository = new SqlitePurchaseRepository(driver);
    const wallet: Wallet = {
      id: 'wallet_1', name: 'Groceries', defaultBudgetInCents: 120000, cycleStartDay: 10,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', currencyCode: 'BRL',
    };
    const oldCycle: BillingCycle = {
      id: 'old-current', walletId: wallet.id, startDate: '2026-08-10', endDate: '2026-09-09',
      budgetInCents: 120000, currencyCode: 'BRL', createdAt: '2026-08-01T00:00:00Z',
    };
    const purchases: PurchaseWithItems[] = [
      { id: 'purchase-15', cycleId: oldCycle.id, purchaseDate: '2026-08-15', purchaseTime: '10:00:00', totalInCents: 999, createdAt: '2026-08-15T10:00:00Z', items: [{ id: 'item-15', purchaseId: 'purchase-15', productId: 'product-1', quantity: 2, unitPriceInCents: 499, totalInCents: 998 }] },
      { id: 'purchase-22', cycleId: oldCycle.id, purchaseDate: '2026-08-22', purchaseTime: '10:00:00', totalInCents: 1200, createdAt: '2026-08-22T10:00:00Z', items: [] },
    ];
    await walletRepository.saveWallet(wallet);
    await cycleRepository.createCycle(oldCycle);
    await purchaseRepository.savePurchasesWithItems(purchases);

    await new ChangeCycleClosingDayUseCase(walletRepository, cycleRepository, purchaseRepository, driver, new FixedClock('2026-08-28T12:00:00-03:00'))
      .execute(wallet, 20);

    const previous = (await cycleRepository.getAllCycles()).find((c) => c.startDate === '2026-07-20')!;
    const current = (await cycleRepository.getAllCycles()).find((c) => c.startDate === '2026-08-20')!;
    expect(await purchaseRepository.getPurchasesByCycleId(previous.id)).toEqual([
      expect.objectContaining({ id: 'purchase-15', cycleId: previous.id, totalInCents: 999 }),
    ]);
    expect(await purchaseRepository.getPurchasesByCycleId(current.id)).toEqual([
      expect.objectContaining({ id: 'purchase-22', cycleId: current.id, totalInCents: 1200 }),
    ]);
    expect(await purchaseRepository.getPurchaseById('purchase-15')).toEqual(
      expect.objectContaining({ id: 'purchase-15', items: [expect.objectContaining({ quantity: 2, unitPriceInCents: 499 })] }),
    );
    expect((await walletRepository.getWallet())?.cycleStartDay).toBe(20);
  });
});
