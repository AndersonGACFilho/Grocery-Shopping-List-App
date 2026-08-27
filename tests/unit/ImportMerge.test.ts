import { validateBackupData } from '../../src/core/domain/backup/BackupValidator';
import { buildImportMergePlan } from '../../src/core/domain/backup/ImportMergePlan';
import { BackupData } from '../../src/core/domain/backup/BackupTypes';
import { Category, Product } from '../../src/core/domain/entities';
import {
  InvalidBackupFormatError,
  UnsupportedBackupVersionError,
} from '../../src/core/errors/DomainErrors';

describe('Import & Backup Merge (Domain Services)', () => {
  const sampleBackup: BackupData = {
    schemaVersion: 1,
    exportedAt: '2026-08-26T18:00:00Z',
    sourceInstanceId: 'device-b',
    applicationVersion: '1.0.0',
    categories: [
      { id: 'cat-foreign-1', name: 'Padaria', createdAt: '', updatedAt: '' },
      { id: 'cat-foreign-2', name: 'Feira de sábado', createdAt: '', updatedAt: '' }, // user created text
    ],
    products: [
      {
        id: 'prod-foreign-1',
        name: 'Pão Francês',
        categoryId: 'cat-foreign-1',
        lastPriceInCents: 1200,
        lastPurchaseDate: '2026-08-18',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'prod-foreign-2',
        name: 'Arroz Integral',
        categoryId: 'cat-foreign-2',
        lastPriceInCents: 2500,
        lastPurchaseDate: '2026-08-18',
        createdAt: '',
        updatedAt: '',
      },
    ],
    purchases: [
      {
        id: '550e8400-e29b-41d4-a716-446655440001',
        cycleId: 'cycle_foreign',
        purchaseDate: '2026-08-18',
        purchaseTime: '10:00:00',
        totalInCents: 3700,
        createdAt: '2026-08-18T10:00:00Z',
        items: [
          {
            id: 'item-1',
            purchaseId: '550e8400-e29b-41d4-a716-446655440001',
            productId: 'prod-foreign-1',
            quantity: 1,
            unitPriceInCents: 1200,
            totalInCents: 1200,
          },
          {
            id: 'item-2',
            purchaseId: '550e8400-e29b-41d4-a716-446655440001',
            productId: 'prod-foreign-2',
            quantity: 1,
            unitPriceInCents: 2500,
            totalInCents: 2500,
          },
        ],
      },
    ],
  };

  describe('validateBackupData', () => {
    it('validates a compliant JSON backup structure', () => {
      const validated = validateBackupData(sampleBackup);
      expect(validated.schemaVersion).toBe(1);
    });

    it('rejects unsupported future schema version with typed error', () => {
      const futureBackup = { ...sampleBackup, schemaVersion: 99 };
      expect(() => validateBackupData(futureBackup)).toThrow(UnsupportedBackupVersionError);
    });

    it('rejects invalid JSON backup missing categories or purchases', () => {
      expect(() => validateBackupData({ schemaVersion: 1 })).toThrow(InvalidBackupFormatError);
      expect(() => validateBackupData(null)).toThrow(InvalidBackupFormatError);
      expect(() => validateBackupData([])).toThrow(InvalidBackupFormatError);
    });

    it('rejects purchases with invalid UUIDs', () => {
      const corruptBackup = {
        ...sampleBackup,
        purchases: [{ ...sampleBackup.purchases[0]!, id: 'not-a-valid-uuid' }],
      };
      expect(() => validateBackupData(corruptBackup)).toThrow(InvalidBackupFormatError);
    });
  });

  describe('buildImportMergePlan', () => {
    const localCategories: Category[] = [
      { id: 'cat-local-padaria', name: 'Padaria', createdAt: '', updatedAt: '' },
    ];

    const localProducts: Product[] = [];
    const localUuids = new Set<string>();
    const localCycleStartDay = 10;

    it('merges new categories and assigns purchases to local cycle based on local cycle start day', () => {
      const plan = buildImportMergePlan(
        sampleBackup,
        localCategories,
        localProducts,
        localUuids,
        localCycleStartDay
      );

      // 'Padaria' matched existing local category by name, so only 'Feira de sábado' is inserted
      expect(plan.categoriesToInsert.length).toBe(1);
      expect(plan.categoriesToInsert[0]!.name).toBe('Feira de sábado');

      // Both products are inserted
      expect(plan.productsToInsert.length).toBe(2);

      // Purchase date 18/08 with localCycleStartDay 10 belongs to cycle 2026-08-10 -> 2026-09-09
      expect(plan.purchasesToInsert.length).toBe(1);
      expect(plan.purchasesToInsert[0]!.cycleId).toBe('cycle_2026-08-10_2026-09-09');
      expect(plan.purchasesToInsert[0]!.items).toEqual(expect.arrayContaining([
        expect.objectContaining({ productId: 'prod-foreign-1', unitPriceInCents: 1200 }),
        expect.objectContaining({ productId: 'prod-foreign-2', unitPriceInCents: 2500 }),
      ]));
      expect(plan.affectedCycleIds).toEqual(['cycle_2026-08-10_2026-09-09']);

      // Preview calculations
      expect(plan.preview.uniquePurchasesToImport).toBe(1);
      expect(plan.preview.duplicatePurchasesIgnored).toBe(0);
      expect(plan.preview.totalValueInCents).toBe(3700);
    });

    it('detects existing duplicate purchases and ignores them idempotently', () => {
      const localUuidsWithDuplicate = new Set(['550e8400-e29b-41d4-a716-446655440001']);

      const plan = buildImportMergePlan(
        sampleBackup,
        localCategories,
        localProducts,
        localUuidsWithDuplicate,
        localCycleStartDay
      );

      expect(plan.purchasesToInsert.length).toBe(0);
      expect(plan.duplicatePurchaseIds).toEqual(['550e8400-e29b-41d4-a716-446655440001']);
      expect(plan.preview.duplicatePurchasesIgnored).toBe(1);
      expect(plan.preview.uniquePurchasesToImport).toBe(0);
    });

    it('preserves user text exactly without translation during merge', () => {
      const plan = buildImportMergePlan(
        sampleBackup,
        [],
        [],
        new Set(),
        localCycleStartDay
      );

      expect(plan.categoriesToInsert.map((c) => c.name)).toContain('Feira de sábado');
      expect(plan.productsToInsert.map((p) => p.name)).toContain('Pão Francês');
    });
  });
});
