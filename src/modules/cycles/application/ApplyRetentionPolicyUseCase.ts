import {
  CycleRepository,
  WalletRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { AppClock } from '../../../core/date/AppClock';
import { resolveBillingCycleDates, generateCycleId } from '../../../core/domain/CycleResolver';
import { evaluateCycleRetention } from '../../../core/domain/CycleRetentionPolicy';

export interface RetentionApplicationResult {
  readonly keptCycleCount: number;
  readonly prunedCycleCount: number;
  readonly prunedCycleIds: ReadonlyArray<string>;
}

export class ApplyRetentionPolicyUseCase {
  constructor(
    private cycleRepo: CycleRepository,
    private walletRepo: WalletRepository,
    private clock: AppClock
  ) {}

  async execute(): Promise<RetentionApplicationResult> {
    const wallet = await this.walletRepo.getWallet();
    const cycleStartDay = wallet?.cycleStartDay ?? 10;
    const today = this.clock.today();

    const { startDate, endDate } = resolveBillingCycleDates(today, cycleStartDay);
    const currentCycleId = generateCycleId(startDate, endDate);

    const allCycles = await this.cycleRepo.getAllCycles();
    const { cyclesToKeep, cyclesToPrune } = evaluateCycleRetention(currentCycleId, allCycles);

    if (cyclesToPrune.length > 0) {
      const prunedIds = cyclesToPrune.map((c) => c.id);
      await this.cycleRepo.deleteCycles(prunedIds);
      return {
        keptCycleCount: cyclesToKeep.length,
        prunedCycleCount: cyclesToPrune.length,
        prunedCycleIds: prunedIds,
      };
    }

    return {
      keptCycleCount: cyclesToKeep.length,
      prunedCycleCount: 0,
      prunedCycleIds: [],
    };
  }
}
