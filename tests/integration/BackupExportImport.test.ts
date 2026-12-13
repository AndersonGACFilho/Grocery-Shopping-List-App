import { JsonBackupExporter } from '../../src/infrastructure/backup/JsonBackupExporter';
import { JsonBackupImporter } from '../../src/infrastructure/backup/JsonBackupImporter';
import { LocalDate } from '../../src/core/date/LocalDate';
import { Category, Product, PurchaseWithItems } from '../../src/core/domain/entities';

describe('JsonBackupExporter & Importer (Integration)', () => {
  const exporter = new JsonBackupExporter();
  const importer = new JsonBackupImporter();

  const categories: Category[] = [
    { id: 'cat-1', name: 'Feira Orgânica', createdAt: '2026-08-10', updatedAt: '2026-08-10' },
  ];
  const products: Product[] = [
    {
      id: 'prod-1',
      name: 'Maçã Fuji',
      categoryId: 'cat-1',
      lastPriceInCents: 990,
      lastPurchaseDate: '2026-08-12',
      createdAt: '2026-08-10',
      updatedAt: '2026-08-10',
    },
  ];
  const purchases: PurchaseWithItems[] = [
    {
      id: '550e8400-e29b-41d4-a716-446655440000',
      cycleId: 'cycle_2026-08-10_2026-09-09',
      purchaseDate: '2026-08-12',
      purchaseTime: '10:00:00',
      sourceInstanceId: 'device-test',
      totalInCents: 990,
      createdAt: '2026-08-12T10:00:00Z',
      items: [
        {
          id: 'item-1',
          purchaseId: '550e8400-e29b-41d4-a716-446655440000',
          productId: 'prod-1',
          quantity: 1,
          unitPriceInCents: 990,
          totalInCents: 990,
        },
      ],
    },
  ];

  it('exports to structured JSON and parses back cleanly preserving user-created text and UUIDs', () => {
    const exportResult = exporter.exportBackup(
      categories,
      products,
      purchases,
      'device-test',
      LocalDate.of(2026, 8, 26)
    );

    expect(exportResult.filename).toBe('yur-market-backup_2026-08-26.json');
    expect(exportResult.data.schemaVersion).toBe(4);

    const importedData = importer.parseAndValidate(exportResult.jsonString);

    expect(importedData.categories[0]?.name).toBe('Feira Orgânica');
    expect(importedData.products[0]?.name).toBe('Maçã Fuji');
    expect(importedData.purchases[0]?.id).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(importedData.purchases[0]?.items[0]?.quantity).toBe(1);
    expect(importedData.purchases[0]?.items[0]?.unitPriceInCents).toBe(990);
    // Purchase items are the immutable product price history.
    expect(importedData.purchases[0]?.items[0]?.productId).toBe('prod-1');
    expect(importedData.products[0]?.lastPriceInCents).toBe(990);
  });

  it('normalizes schema v1 purchases without currency to BRL', () => {
    const legacy = exporter.exportBackup(
      categories,
      products,
      purchases,
      'device-test',
      LocalDate.of(2026, 8, 26)
    ).data;
    const legacyJson = JSON.stringify({ ...legacy, schemaVersion: 1, purchases: legacy.purchases.map(({ currencyCode: _currency, ...purchase }) => purchase) });
    const imported = importer.parseAndValidate(legacyJson);
    expect(imported.purchases[0]?.currencyCode).toBe('BRL');
  });
});
