import { BillingCycle } from '../../src/core/domain/entities';
import { CycleDateOverlapError, CycleNotFoundError, InvalidCycleDateRangeError } from '../../src/core/errors/DomainErrors';
import { CycleRepository } from '../../src/core/domain/repositories/RepositoryContracts';
import { UpdateBillingCycleUseCase } from '../../src/modules/cycles/application/UpdateBillingCycleUseCase';

class InMemoryCycleRepository implements CycleRepository {
  readonly cycles = new Map<string, BillingCycle>();

  async getCycleById(id: string): Promise<BillingCycle | null> {
    return this.cycles.get(id) ?? null;
  }

  async getAllCycles(): Promise<BillingCycle[]> {
    return [...this.cycles.values()];
  }

  async createCycle(cycle: BillingCycle): Promise<void> {
    this.cycles.set(cycle.id, cycle);
  }

  async updateCycle(cycle: BillingCycle): Promise<void> {
    this.cycles.set(cycle.id, cycle);
  }

  async deleteCycles(cycleIds: ReadonlyArray<string>): Promise<void> {
    cycleIds.forEach((id) => this.cycles.delete(id));
  }
}

const makeCycle = (id: string, startDate: string, endDate: string): BillingCycle => ({
  id,
  walletId: 'wallet_1',
  startDate,
  endDate,
  budgetInCents: 120000,
  currencyCode: 'BRL',
  createdAt: '2026-08-01T00:00:00Z',
});

describe('UpdateBillingCycleUseCase', () => {
  it('preserves the cycle identity and immutable historical attributes when dates change', async () => {
    const repository = new InMemoryCycleRepository();
    const original = makeCycle('cycle_x', '2026-08-10', '2026-09-09');
    await repository.createCycle(original);

    const result = await new UpdateBillingCycleUseCase(repository).execute({
      id: original.id,
      startDate: '2026-08-11',
      endDate: '2026-09-10',
    });

    expect(result).toEqual({ ...original, startDate: '2026-08-11', endDate: '2026-09-10' });
    expect(await repository.getAllCycles()).toHaveLength(1);
  });

  it('rejects an overlapping range without modifying either cycle', async () => {
    const repository = new InMemoryCycleRepository();
    const target = makeCycle('cycle_x', '2026-08-10', '2026-09-09');
    const other = makeCycle('cycle_y', '2026-09-10', '2026-10-09');
    await repository.createCycle(target);
    await repository.createCycle(other);

    await expect(new UpdateBillingCycleUseCase(repository).execute({
      id: target.id,
      startDate: '2026-08-11',
      endDate: '2026-09-11',
    })).rejects.toBeInstanceOf(CycleDateOverlapError);
    expect(await repository.getCycleById(target.id)).toEqual(target);
    expect(await repository.getAllCycles()).toHaveLength(2);
  });

  it('rejects invalid date ranges and unknown cycle IDs', async () => {
    const repository = new InMemoryCycleRepository();
    const cycle = makeCycle('cycle_x', '2026-08-10', '2026-09-09');
    await repository.createCycle(cycle);
    const useCase = new UpdateBillingCycleUseCase(repository);

    await expect(useCase.execute({ id: cycle.id, startDate: '2026-09-10', endDate: '2026-09-09' }))
      .rejects.toBeInstanceOf(InvalidCycleDateRangeError);
    await expect(useCase.execute({ id: 'missing', startDate: '2026-08-10', endDate: '2026-09-09' }))
      .rejects.toBeInstanceOf(CycleNotFoundError);
  });
});
