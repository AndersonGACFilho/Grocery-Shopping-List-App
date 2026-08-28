import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import {
  SqliteWalletRepository,
  SqliteCycleRepository,
  SqliteCategoryRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import {
  Wallet,
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
} from '../../src/core/domain/entities';
import { UpdateBillingCycleUseCase } from '../../src/modules/cycles/application/UpdateBillingCycleUseCase';

describe('Database Repositories & Migrations (Integration)', () => {
  let driver: MemoryDatabaseDriver;
  let walletRepo: SqliteWalletRepository;
  let cycleRepo: SqliteCycleRepository;
  let categoryRepo: SqliteCategoryRepository;
  let productRepo: SqliteProductRepository;
  let purchaseRepo: SqlitePurchaseRepository;

  beforeEach(async () => {
    driver = new MemoryDatabaseDriver();
    await runMigrations(driver);

    walletRepo = new SqliteWalletRepository(driver);
    cycleRepo = new SqliteCycleRepository(driver);
    categoryRepo = new SqliteCategoryRepository(driver);
    productRepo = new SqliteProductRepository(driver);
    purchaseRepo = new SqlitePurchaseRepository(driver);
  });

  afterEach(async () => {
    await driver.close();
  });

  describe('Wallet Persistence', () => {
    it('saves and retrieves wallet configuration', async () => {
      const wallet: Wallet = {
        id: 'wallet_1',
        name: 'Groceries',
        defaultBudgetInCents: 120000,
        cycleStartDay: 10,
        createdAt: '2026-08-10T00:00:00Z',
        updatedAt: '2026-08-10T00:00:00Z',
        currencyCode: 'BRL',
      };

      await walletRepo.saveWallet(wallet);
      const retrieved = await walletRepo.getWallet();

      expect(retrieved).toEqual(wallet);
    });
  });

  describe('Cycle Persistence', () => {
    it('saves, retrieves, and deletes billing cycles', async () => {
      const cycle: BillingCycle = {
        id: 'cycle_2026-08-10_2026-09-09',
        walletId: 'wallet_1',
        startDate: '2026-08-10',
        endDate: '2026-09-09',
        budgetInCents: 120000,
        createdAt: '2026-08-10T00:00:00Z',
        currencyCode: 'BRL',
      };

      await cycleRepo.createCycle(cycle);
      const retrieved = await cycleRepo.getCycleById(cycle.id);
      expect(retrieved).toEqual(cycle);

      const all = await cycleRepo.getAllCycles();
      expect(all.length).toBe(1);

      await cycleRepo.deleteCycles([cycle.id]);
      const afterDelete = await cycleRepo.getCycleById(cycle.id);
      expect(afterDelete).toBeNull();
    });

    it('updates an existing cycle in place without changing its purchase relationships', async () => {
      const cycle: BillingCycle = {
        id: 'cycle_stable_id',
        walletId: 'wallet_1',
        startDate: '2026-08-10',
        endDate: '2026-09-09',
        budgetInCents: 120000,
        createdAt: '2026-08-10T00:00:00Z',
        currencyCode: 'BRL',
      };
      await cycleRepo.createCycle(cycle);
      await purchaseRepo.savePurchaseWithItems({
        id: 'purchase_linked_to_cycle',
        cycleId: cycle.id,
        purchaseDate: '2026-08-12',
        purchaseTime: '10:00:00',
        totalInCents: 999,
        createdAt: '2026-08-12T10:00:00Z',
        items: [{
          id: 'item_linked_to_purchase',
          purchaseId: 'purchase_linked_to_cycle',
          productId: 'product_1',
          quantity: 1,
          unitPriceInCents: 999,
          totalInCents: 999,
        }],
      });

      const updated = await new UpdateBillingCycleUseCase(cycleRepo).execute({
        id: cycle.id,
        startDate: '2026-08-11',
        endDate: '2026-09-10',
      });

      expect(updated).toMatchObject({ id: cycle.id, walletId: cycle.walletId, createdAt: cycle.createdAt });
      expect(await cycleRepo.getAllCycles()).toHaveLength(1);
      expect(await cycleRepo.getCycleById(cycle.id)).toMatchObject({
        id: cycle.id,
        startDate: '2026-08-11',
        endDate: '2026-09-10',
      });
      expect(await purchaseRepo.getPurchasesByCycleId(cycle.id)).toEqual([
        expect.objectContaining({ id: 'purchase_linked_to_cycle', cycleId: cycle.id }),
      ]);
    });
  });

  describe('Category & Product Persistence', () => {
    it('persists categories and products, and updates product last price', async () => {
      const category: Category = {
        id: 'cat_1',
        name: 'Mercearia',
        createdAt: '2026-08-10T00:00:00Z',
        updatedAt: '2026-08-10T00:00:00Z',
      };
      await categoryRepo.saveCategory(category);

      const product: Product = {
        id: 'prod_1',
        name: 'Rice',
        categoryId: 'cat_1',
        lastPriceInCents: 2390,
        lastPurchaseDate: '2026-08-12',
        createdAt: '2026-08-10T00:00:00Z',
        updatedAt: '2026-08-10T00:00:00Z',
      };
      await productRepo.saveProduct(product);

      const retrievedProduct = await productRepo.getProductById('prod_1');
      expect(retrievedProduct?.lastPriceInCents).toBe(2390);

      // Update last price
      await productRepo.updateLastPrice('prod_1', 2490, '2026-08-26');
      const updated = await productRepo.getProductById('prod_1');
      expect(updated?.lastPriceInCents).toBe(2490);
      expect(updated?.lastPurchaseDate).toBe('2026-08-26');
    });
  });

  describe('Purchase & PurchaseItems Persistence', () => {
    it('persists purchase with nested items and retrieves price history', async () => {
      const purchase: PurchaseWithItems = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        cycleId: 'cycle_2026-08-10_2026-09-09',
        purchaseDate: '2026-08-12',
        purchaseTime: '18:10:00',
        sourceInstanceId: 'device-test',
        totalInCents: 4980,
        createdAt: '2026-08-12T18:10:00Z',
        items: [
          {
            id: 'item_1',
            purchaseId: '550e8400-e29b-41d4-a716-446655440000',
            productId: 'prod_1',
            quantity: 2,
            unitPriceInCents: 2490,
            totalInCents: 4980,
          },
        ],
      };

      await purchaseRepo.savePurchaseWithItems(purchase);

      const retrieved = await purchaseRepo.getPurchaseById(purchase.id);
      expect(retrieved).toBeDefined();
      expect(retrieved?.items.length).toBe(1);
      expect(retrieved?.items[0]?.unitPriceInCents).toBe(2490);

      const priceHistory = await purchaseRepo.getProductPriceHistory('prod_1');
      expect(priceHistory.length).toBe(1);
      expect(priceHistory[0]?.unitPriceInCents).toBe(2490);
    });

    it('deletes a purchase and its nested items together', async () => {
      const purchase: PurchaseWithItems = {
        id: 'purchase_to_delete',
        cycleId: 'cycle_2026-08-10_2026-09-09',
        purchaseDate: '2026-08-12',
        purchaseTime: '18:10:00',
        totalInCents: 2490,
        createdAt: '2026-08-12T18:10:00Z',
        items: [{
          id: 'item_to_delete',
          purchaseId: 'purchase_to_delete',
          productId: 'prod_1',
          quantity: 1,
          unitPriceInCents: 2490,
          totalInCents: 2490,
        }],
      };

      await purchaseRepo.savePurchaseWithItems(purchase);
      await purchaseRepo.deletePurchase(purchase.id);

      expect(await purchaseRepo.getPurchaseById(purchase.id)).toBeNull();
      expect(await purchaseRepo.getProductPriceHistory('prod_1')).toEqual([]);
    });

    it('rolls back completely when transaction fails', async () => {
      await expect(
        driver.transaction(async (tx) => {
          await tx.execute(
            `INSERT INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
            ['cat_fail', 'Fail Category', 'now', 'now']
          );
          throw new Error('Forced transaction failure');
        })
      ).rejects.toThrow('Forced transaction failure');

      const cat = await categoryRepo.getCategoryById('cat_fail');
      expect(cat).toBeNull();
    });
  });
});
