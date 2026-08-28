import { AppClock } from '../../../core/date/AppClock';
import { LocalDate } from '../../../core/date/LocalDate';
import { BillingCycle, PurchaseWithItems, Wallet } from '../../../core/domain/entities';
import { resolveBillingCycleDates, generateCycleId, validateCycleStartDay } from '../../../core/domain/CycleResolver';
import {
  CycleRepository,
  PurchaseRepository,
  WalletRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';

/** Recalculates the active rule without rewriting finalized historical cycles. */
export class ChangeCycleClosingDayUseCase {
  constructor(
    private readonly walletRepository: WalletRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly purchaseRepository: PurchaseRepository,
    private readonly databaseDriver: DatabaseDriver,
    private readonly clock: AppClock,
  ) {}

  async execute(wallet: Wallet, newClosingDay: number): Promise<void> {
    validateCycleStartDay(newClosingDay);
    const today = this.clock.today();

    await this.databaseDriver.transaction(async () => {
      const cycles = (await this.cycleRepository.getAllCycles())
        .filter((cycle) => cycle.walletId === wallet.id);
      const previousCurrentCycle = findCycleContainingDate(cycles, today);
      const affectedCycles = cycles.filter((cycle) =>
        previousCurrentCycle !== undefined
        && (rangesOverlap(cycle, previousCurrentCycle) || rangesOverlap(cycle, {
          startDate: resolveCycle(today, newClosingDay).startDate.toString(),
          endDate: resolveCycle(today, newClosingDay).endDate.toString(),
        }))
      );

      const affectedPurchases = await loadPurchasesForCycles(
        affectedCycles,
        this.purchaseRepository,
      );
      const recalculatedCurrent = resolveCycle(today, newClosingDay);
      const cyclesByInterval = new Map<string, BillingCycle>();
      cycles.forEach((cycle) => cyclesByInterval.set(intervalKey(cycle.startDate, cycle.endDate), cycle));

      const requiredIntervals = new Map<string, { startDate: LocalDate; endDate: LocalDate }>();
      requiredIntervals.set(intervalKey(recalculatedCurrent.startDate.toString(), recalculatedCurrent.endDate.toString()), recalculatedCurrent);
      affectedPurchases.forEach((purchase) => {
        const dates = resolveCycle(LocalDate.parse(purchase.purchaseDate), newClosingDay);
        requiredIntervals.set(intervalKey(dates.startDate.toString(), dates.endDate.toString()), dates);
      });

      for (const [key, dates] of requiredIntervals) {
        if (!cyclesByInterval.has(key)) {
          const cycle: BillingCycle = {
            id: generateCycleId(dates.startDate, dates.endDate),
            walletId: wallet.id,
            startDate: dates.startDate.toString(),
            endDate: dates.endDate.toString(),
            budgetInCents: wallet.defaultBudgetInCents,
            currencyCode: wallet.currencyCode ?? 'BRL',
            createdAt: this.clock.now().toISOString(),
          };
          await this.cycleRepository.createCycle(cycle);
          cyclesByInterval.set(key, cycle);
        }
      }

      for (const purchase of affectedPurchases) {
        const dates = resolveCycle(LocalDate.parse(purchase.purchaseDate), newClosingDay);
        const target = cyclesByInterval.get(intervalKey(dates.startDate.toString(), dates.endDate.toString()));
        if (target && target.id !== purchase.cycleId) {
          await this.purchaseRepository.updatePurchaseCycleId(purchase.id, target.id);
        }
      }

      await removeEmptyObsoleteCycles(
        affectedCycles,
        requiredIntervals,
        cyclesByInterval,
        this.purchaseRepository,
        this.cycleRepository,
      );

      await this.walletRepository.saveWallet({ ...wallet, cycleStartDay: newClosingDay });
    });
  }
}

function resolveCycle(date: LocalDate, closingDay: number) {
  return resolveBillingCycleDates(date, closingDay);
}

function intervalKey(startDate: string, endDate: string): string {
  return `${startDate}|${endDate}`;
}

function findCycleContainingDate(cycles: ReadonlyArray<BillingCycle>, date: LocalDate): BillingCycle | undefined {
  return cycles
    .filter((cycle) => !LocalDate.parse(cycle.startDate).isAfter(date) && !LocalDate.parse(cycle.endDate).isBefore(date))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

function rangesOverlap(a: BillingCycle, b: { startDate: LocalDate | string; endDate: LocalDate | string }): boolean {
  const aStart = LocalDate.parse(a.startDate);
  const aEnd = LocalDate.parse(a.endDate);
  const bStart = typeof b.startDate === 'string' ? LocalDate.parse(b.startDate) : b.startDate;
  const bEnd = typeof b.endDate === 'string' ? LocalDate.parse(b.endDate) : b.endDate;
  return !aEnd.isBefore(bStart) && !bEnd.isBefore(aStart);
}

async function loadPurchasesForCycles(
  cycles: ReadonlyArray<BillingCycle>,
  repository: PurchaseRepository,
): Promise<PurchaseWithItems[]> {
  const purchases = new Map<string, PurchaseWithItems>();
  for (const cycle of cycles) {
    for (const purchase of await repository.getPurchasesByCycleId(cycle.id)) {
      purchases.set(purchase.id, purchase);
    }
  }
  return [...purchases.values()];
}

async function removeEmptyObsoleteCycles(
  affectedCycles: ReadonlyArray<BillingCycle>,
  requiredIntervals: ReadonlyMap<string, { startDate: LocalDate; endDate: LocalDate }>,
  cyclesByInterval: ReadonlyMap<string, BillingCycle>,
  purchaseRepository: PurchaseRepository,
  cycleRepository: CycleRepository,
): Promise<void> {
  const requiredCycleIds = new Set(
    [...requiredIntervals.keys()]
      .map((key) => cyclesByInterval.get(key)?.id)
      .filter((id): id is string => id !== undefined),
  );
  const obsoleteEmptyCycleIds: string[] = [];

  for (const cycle of affectedCycles) {
    if (requiredCycleIds.has(cycle.id)) continue;
    const purchases = await purchaseRepository.getPurchasesByCycleId(cycle.id);
    if (purchases.length === 0) obsoleteEmptyCycleIds.push(cycle.id);
  }

  if (obsoleteEmptyCycleIds.length > 0) {
    await cycleRepository.deleteCycles(obsoleteEmptyCycleIds);
  }
}
