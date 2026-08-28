import { LocalDate } from '../../../core/date/LocalDate';
import {
  CycleDateOverlapError,
  CycleNotFoundError,
  InvalidCycleDateRangeError,
} from '../../../core/errors/DomainErrors';
import { BillingCycle } from '../../../core/domain/entities';
import { CycleRepository } from '../../../core/domain/repositories/RepositoryContracts';

export interface UpdateBillingCycleDto {
  readonly id: string;
  readonly startDate: string;
  readonly endDate: string;
}

/** Updates editable cycle boundaries without changing the aggregate identity. */
export class UpdateBillingCycleUseCase {
  constructor(private readonly cycleRepository: CycleRepository) {}

  async execute(dto: UpdateBillingCycleDto): Promise<BillingCycle> {
    const existingCycle = await this.cycleRepository.getCycleById(dto.id);
    if (!existingCycle) throw new CycleNotFoundError(dto.id);

    const startDate = LocalDate.parse(dto.startDate);
    const endDate = LocalDate.parse(dto.endDate);
    if (startDate.isAfter(endDate)) {
      throw new InvalidCycleDateRangeError(dto.startDate, dto.endDate);
    }

    const allCycles = await this.cycleRepository.getAllCycles();
    const conflictingCycle = allCycles.find((cycle) =>
      cycle.id !== existingCycle.id
      && cycle.walletId === existingCycle.walletId
      && rangesOverlap(dto.startDate, dto.endDate, cycle.startDate, cycle.endDate)
    );
    if (conflictingCycle) {
      throw new CycleDateOverlapError(existingCycle.id, conflictingCycle.id);
    }

    const updatedCycle: BillingCycle = {
      ...existingCycle,
      startDate: dto.startDate,
      endDate: dto.endDate,
    };
    await this.cycleRepository.updateCycle(updatedCycle);
    return updatedCycle;
  }
}

function rangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && startB <= endA;
}
