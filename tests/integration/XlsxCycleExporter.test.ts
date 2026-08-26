import * as XLSX from 'xlsx';
import { XlsxCycleExporter } from '../../src/infrastructure/spreadsheet/XlsxCycleExporter';
import { CycleSummary } from '../../src/core/domain/entities';

describe('XlsxCycleExporter (Spreadsheet Integration)', () => {
  const exporter = new XlsxCycleExporter();

  const sampleSummary: CycleSummary = {
    cycle: {
      id: 'cycle_2026-08-10_2026-09-09',
      walletId: 'wallet_1',
      startDate: '2026-08-10',
      endDate: '2026-09-09',
      budgetInCents: 120000,
      createdAt: '2026-08-10T00:00:00Z',
    },
    totalSpentInCents: 51310,
    remainingBudgetInCents: 68690,
    percentageUsed: 42.76,
    isExceeded: false,
    exceededAmountInCents: 0,
    purchaseCount: 4,
    categories: [
      {
        categoryId: 'cat_merc',
        categoryName: 'Mercearia',
        totalSpentInCents: 24370,
        products: [
          {
            productId: 'prod_rice',
            productName: 'Rice',
            categoryId: 'cat_merc',
            totalQuantity: 4,
            totalSpentInCents: 9960,
            occurrences: [
              {
                purchaseId: 'uuid-1',
                purchaseDate: '2026-08-12',
                purchaseTime: '18:10:00',
                quantity: 2,
                unitPriceInCents: 2390,
                itemTotalInCents: 4780,
              },
              {
                purchaseId: 'uuid-2',
                purchaseDate: '2026-08-26',
                purchaseTime: '19:02:00',
                quantity: 1,
                unitPriceInCents: 2490,
                itemTotalInCents: 2490,
              },
              {
                purchaseId: 'uuid-3',
                purchaseDate: '2026-09-03',
                purchaseTime: '16:40:00',
                quantity: 1,
                unitPriceInCents: 2690,
                itemTotalInCents: 2690,
              },
            ],
          },
        ],
      },
    ],
  };

  it('generates a valid .xlsx workbook with Summary and Details sheets', () => {
    const result = exporter.exportCycleToXlsx(sampleSummary, 'pt-BR');

    expect(result.filename).toBe('grocery-cycle_2026-08-10_2026-09-09.xlsx');
    expect(result.base64).toBeDefined();
    expect(result.binaryData).toBeDefined();

    // Read back workbook from binary buffer to verify valid Excel structure
    const workbook = XLSX.read(result.binaryData, { type: 'buffer' });
    expect(workbook.SheetNames).toContain('Summary');
    expect(workbook.SheetNames).toContain('Details');

    const summarySheet = workbook.Sheets['Summary']!;
    const summaryJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(summarySheet);
    expect(summaryJson.some((row) => row['Category'] === 'CYCLE TOTAL')).toBe(true);

    const detailsSheet = workbook.Sheets['Details']!;
    const detailsJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(detailsSheet);
    expect(detailsJson.length).toBe(3); // 3 occurrences of Rice
    expect(detailsJson[0]!['Product']).toBe('Rice');
    expect(detailsJson[0]!['Purchase UUID']).toBe('uuid-1');
  });
});
