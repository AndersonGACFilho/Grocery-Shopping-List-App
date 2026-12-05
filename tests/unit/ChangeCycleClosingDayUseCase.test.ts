import { FixedClock } from '../../src/core/date/AppClock';
import { BillingCycle, PurchaseWithItems, Wallet } from '../../src/core/domain/entities';
import { CycleRepository, PurchaseRepository, WalletRepository } from '../../src/core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../src/infrastructure/database/driver/DatabaseDriver';
import { ChangeCycleClosingDayUseCase } from '../../src/modules/cycles/application/ChangeCycleClosingDayUseCase';

const wallet: Wallet = {
  id: 'wallet_1', name: 'Groceries', defaultBudgetInCents: 120000, cycleStartDay: 10,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', currencyCode: 'BRL',
};

const cycle = (id: string, startDate: string, endDate: string): BillingCycle => ({
  id, walletId: wallet.id, startDate, endDate, budgetInCents: wallet.defaultBudgetInCents,
  currencyCode: 'BRL', createdAt: '2026-08-01T00:00:00Z',
});

const purchase = (id: string, cycleId: string, purchaseDate: string): PurchaseWithItems => ({
  id, cycleId, purchaseDate, purchaseTime: '10:00:00', totalInCents: 100,
  createdAt: `${purchaseDate}T10:00:00Z`, items: [],
});

class FakeWalletRepository implements WalletRepository {
  value: Wallet | null = wallet;
  async getWallet() { return this.value; }
  async saveWallet(value: Wallet) { this.value = value; }
}

class FakeCycleRepository implements CycleRepository {
  constructor(public cycles: BillingCycle[]) {}
  async getCycleById(id: string) { return this.cycles.find((c) => c.id === id) ?? null; }
  async getAllCycles() { return [...this.cycles]; }
  async createCycle(value: BillingCycle) { this.cycles.push(value); }
  async updateCycle(value: BillingCycle) { this.cycles = this.cycles.map((c) => c.id === value.id ? value : c); }
  async deleteCycles(ids: ReadonlyArray<string>) { this.cycles = this.cycles.filter((c) => !ids.includes(c.id)); }
}

class FakePurchaseRepository implements PurchaseRepository {
  constructor(public purchases: PurchaseWithItems[]) {}
  async getPurchasesByCycleId(id: string) { return this.purchases.filter((p) => p.cycleId === id); }
  async getAllPurchases() { return [...this.purchases]; }
  async getPurchaseById(id: string) { return this.purchases.find((p) => p.id === id) ?? null; }
  async getExistingPurchaseUuids() { return new Set(this.purchases.map((p) => p.id)); }
  async savePurchaseWithItems() {}
  async savePurchasesWithItems() {}
  async updatePurchaseCycleId(purchaseId: string, cycleId: string) {
    this.purchases = this.purchases.map((p) => p.id === purchaseId ? { ...p, cycleId } : p);
  }
  async deletePurchase() {}
  async deletePurchaseItem() {}
  async getProductPriceHistory() { return []; }
  async updateExchangeConversion() {}
  async updatePurchaseMarket() {}
}

const driver = (): DatabaseDriver => ({
  execute: async () => {}, query: async <T>() => [] as T[], close: async () => {},
  transaction: async <T>(action: (driver: DatabaseDriver) => Promise<T>) => action(driver()),
});

describe('ChangeCycleClosingDayUseCase', () => {
  it('reassigns existing purchases by date, preserves IDs/data and reuses or creates intervals', async () => {
    const old = cycle('old-current', '2026-08-10', '2026-09-09');
    const purchases = new FakePurchaseRepository([
      purchase('p1', old.id, '2026-08-05'),
      purchase('p2', old.id, '2026-08-15'),
      purchase('p3', old.id, '2026-08-28'),
    ]);
    const cycles = new FakeCycleRepository([old]);
    const walletRepo = new FakeWalletRepository();

    await new ChangeCycleClosingDayUseCase(walletRepo, cycles, purchases, driver(), new FixedClock('2026-08-28T12:00:00-03:00'))
      .execute(wallet, 30);

    const current = cycles.cycles.find((c) => c.startDate === '2026-07-30');
    expect(current).toBeDefined();
    expect(purchases.purchases.map((p) => [p.id, p.cycleId])).toEqual([
      ['p1', current!.id], ['p2', current!.id], ['p3', current!.id],
    ]);
    expect(purchases.purchases.map((p) => p.totalInCents)).toEqual([100, 100, 100]);
    expect(walletRepo.value?.cycleStartDay).toBe(30);

    const count = cycles.cycles.length;
    await new ChangeCycleClosingDayUseCase(walletRepo, cycles, purchases, driver(), new FixedClock('2026-08-28T12:00:00-03:00'))
      .execute(walletRepo.value!, 30);
    expect(cycles.cycles).toHaveLength(count);
    expect(purchases.purchases).toHaveLength(3);
  });

  it('creates the finalized previous interval and open current interval for day 20', async () => {
    const old = cycle('old-current', '2026-08-10', '2026-09-09');
    const purchases = new FakePurchaseRepository([
      purchase('previous', old.id, '2026-08-15'),
      purchase('current-1', old.id, '2026-08-22'),
      purchase('current-2', old.id, '2026-08-27'),
    ]);
    const cycles = new FakeCycleRepository([old]);
    const walletRepo = new FakeWalletRepository();

    await new ChangeCycleClosingDayUseCase(walletRepo, cycles, purchases, driver(), new FixedClock('2026-08-28T12:00:00-03:00'))
      .execute(wallet, 20);

    expect(cycles.cycles).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-07-20', endDate: '2026-08-19' }),
      expect.objectContaining({ startDate: '2026-08-20', endDate: '2026-09-19' }),
    ]));
    const previousCycle = cycles.cycles.find((c) => c.startDate === '2026-07-20')!;
    const currentCycle = cycles.cycles.find((c) => c.startDate === '2026-08-20')!;
    expect(purchases.purchases.map((p) => p.cycleId)).toEqual([previousCycle.id, currentCycle.id, currentCycle.id]);
    expect(currentCycle.endDate > '2026-08-28').toBe(true);
    expect(previousCycle.endDate < '2026-08-28').toBe(true);
  });

  it('removes empty recalculated intervals when rolling the closing day back', async () => {
    const old = cycle('old-current', '2026-08-10', '2026-09-09');
    const purchases = new FakePurchaseRepository([
      purchase('p1', old.id, '2026-08-28'),
    ]);
    const cycles = new FakeCycleRepository([old]);
    const walletRepo = new FakeWalletRepository();
    const clock = new FixedClock('2026-08-28T12:00:00-03:00');

    const useCase = new ChangeCycleClosingDayUseCase(walletRepo, cycles, purchases, driver(), clock);
    await useCase.execute(wallet, 20);
    expect(cycles.cycles.some((item) => item.startDate === '2026-08-20')).toBe(true);

    await useCase.execute(walletRepo.value!, 10);

    expect(walletRepo.value?.cycleStartDay).toBe(10);
    expect(cycles.cycles.some((item) => item.startDate === '2026-08-20')).toBe(false);
    expect(cycles.cycles.some((item) => item.startDate === '2026-08-10')).toBe(true);
    expect(purchases.purchases[0]?.cycleId).toBe(
      cycles.cycles.find((item) => item.startDate === '2026-08-10')?.id,
    );
  });
});
