import { PurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { ImportExecutionResult } from '../../../core/domain/backup/BackupTypes';

export type SeedSampleDataResult =
  | { readonly status: 'seeded'; readonly result: ImportExecutionResult }
  | { readonly status: 'skipped' };

/**
 * Fills an empty test database with the sample backup, through the regular
 * import (so the data is exactly what a pasted backup would give). A database
 * that already has purchases is left alone: changes made while testing stay.
 */
export class SeedSampleDataUseCase {
  constructor(
    private readonly purchaseRepo: Pick<PurchaseRepository, 'getExistingPurchaseUuids'>,
    private readonly importBackup: { execute(json: string): Promise<ImportExecutionResult> },
  ) {}

  async execute(loadSampleJson: () => string): Promise<SeedSampleDataResult> {
    if ((await this.purchaseRepo.getExistingPurchaseUuids()).size > 0) return { status: 'skipped' };
    return { status: 'seeded', result: await this.importBackup.execute(loadSampleJson()) };
  }
}
