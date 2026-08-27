import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import { SqlitePurchaseRepository } from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { DeletePurchaseItemUseCase } from '../../src/modules/history/application/HistoryUseCases';

describe('DeletePurchaseItemUseCase', () => {
  it('removes one item and removes the purchase only when empty', async () => {
    const driver = new MemoryDatabaseDriver();
    await runMigrations(driver);
    const repository = new SqlitePurchaseRepository(driver);
    const purchase = {
      id: 'purchase-1', cycleId: 'cycle-1', purchaseDate: '2026-08-26', purchaseTime: '10:00:00',
      totalInCents: 300, currencyCode: 'BRL' as const, createdAt: '2026-08-26T10:00:00Z',
      items: [
        { id: 'item-1', purchaseId: 'purchase-1', productId: 'product-1', quantity: 1, unitPriceInCents: 100, totalInCents: 100 },
        { id: 'item-2', purchaseId: 'purchase-1', productId: 'product-2', quantity: 1, unitPriceInCents: 200, totalInCents: 200 },
      ],
    };
    await repository.savePurchaseWithItems(purchase);
    const useCase = new DeletePurchaseItemUseCase(repository);

    await useCase.execute('purchase-1', 'product-1');
    const purchaseAfterPartialDeletion = await repository.getPurchaseById('purchase-1');
    expect(purchaseAfterPartialDeletion?.items).toHaveLength(1);
    expect(purchaseAfterPartialDeletion?.totalInCents).toBe(200);

    await useCase.execute('purchase-1', 'product-2');
    expect(await repository.getPurchaseById('purchase-1')).toBeNull();
    await driver.close();
  });
});
