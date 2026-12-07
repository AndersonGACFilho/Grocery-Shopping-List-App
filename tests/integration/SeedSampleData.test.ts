import fs from 'fs';
import path from 'path';
import { FixedClock } from '../../src/core/date/AppClock';
import { createMarketRepositories } from '../../src/app/bootstrap/createMarketServices';
import { JsonBackupImporter } from '../../src/infrastructure/backup/JsonBackupImporter';
import { MemoryDatabaseDriver } from '../../src/infrastructure/database/driver/MemoryDatabaseDriver';
import { runMigrations } from '../../src/infrastructure/database/migrations/migrations';
import {
  SqliteCategoryRepository,
  SqliteCycleRepository,
  SqliteProductRepository,
  SqlitePurchaseRepository,
  SqliteWalletRepository,
} from '../../src/infrastructure/database/repositories/SqliteRepositories';
import { ExecuteImportUseCase } from '../../src/modules/importExport/application/ImportExportUseCases';
import { SeedSampleDataUseCase } from '../../src/modules/importExport/application/SeedSampleDataUseCase';

const SAMPLE = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'samples', 'sample-backup-v4.json'), 'utf8');

async function testDatabase() {
  const driver = new MemoryDatabaseDriver();
  await runMigrations(driver);
  const purchaseRepo = new SqlitePurchaseRepository(driver);
  const repos = createMarketRepositories(driver);
  const importBackup = new ExecuteImportUseCase(
    driver,
    new JsonBackupImporter(),
    new SqliteCategoryRepository(driver),
    new SqliteProductRepository(driver),
    purchaseRepo,
    new SqliteCycleRepository(driver),
    new SqliteWalletRepository(driver),
    new FixedClock('2026-12-07T12:00:00-03:00'),
    { markets: repos.marketRepo, shoppingLists: repos.shoppingListRepo, priceRecords: repos.priceRecordRepo },
    { invalidate: () => undefined },
  );
  return { repos, seed: new SeedSampleDataUseCase(purchaseRepo, importBackup) };
}

describe('SeedSampleDataUseCase (test database)', () => {
  it('fills an empty database with the sample backup, then leaves it alone', async () => {
    const { repos, seed } = await testDatabase();
    const load = jest.fn(() => SAMPLE);

    const first = await seed.execute(load);
    expect(first.status).toBe('seeded');
    expect(first.status === 'seeded' && first.result.purchasesImported).toBe(14);
    expect(await repos.marketRepo.getAll()).toHaveLength(7);
    expect(await repos.shoppingListRepo.getAll()).toHaveLength(4);

    expect(await seed.execute(load)).toEqual({ status: 'skipped' });
    expect(load).toHaveBeenCalledTimes(1);
  });
});
