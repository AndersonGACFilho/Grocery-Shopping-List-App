import * as XLSX from 'xlsx';
import { CycleSummary } from '../../core/domain/entities';
import { formatMoneyBRL } from '../../core/money/Money';

export interface XlsxExportResult {
  readonly filename: string;
  readonly base64: string;
  readonly binaryData: Uint8Array;
}

/**
 * Exports a billing cycle summary and detail occurrences into a 2-sheet Excel (.xlsx) workbook.
 *
 * Sheet 1: Summary (Category subtotals, product aggregated totals, cycle total, budget, remaining)
 * Sheet 2: Details (Occurrence records: Category, Product, Quantity, Unit Price, Date, Time, Item Total, Purchase UUID)
 */
export class XlsxCycleExporter {
  exportCycleToXlsx(summary: CycleSummary, locale: string = 'pt-BR'): XlsxExportResult {
    const workbook = XLSX.utils.book_new();

    // ==================== Sheet 1: Summary ====================
    const summaryRows: Array<Record<string, string | number>> = [];

    for (const cat of summary.categories) {
      for (const prod of cat.products) {
        summaryRows.push({
          Category: cat.categoryName,
          Product: prod.productName,
          'Total Quantity': prod.totalQuantity,
          'Total Spent': formatMoneyBRL(prod.totalSpentInCents, locale),
        });
      }
      // Category Subtotal row
      summaryRows.push({
        Category: cat.categoryName,
        Product: `[Subtotal ${cat.categoryName}]`,
        'Total Quantity': '',
        'Total Spent': formatMoneyBRL(cat.totalSpentInCents, locale),
      });
    }

    // Spacing
    summaryRows.push({ Category: '', Product: '', 'Total Quantity': '', 'Total Spent': '' });

    // Summary Totals
    summaryRows.push({
      Category: 'CYCLE TOTAL',
      Product: '',
      'Total Quantity': '',
      'Total Spent': formatMoneyBRL(summary.totalSpentInCents, locale),
    });
    summaryRows.push({
      Category: 'CYCLE BUDGET',
      Product: '',
      'Total Quantity': '',
      'Total Spent': formatMoneyBRL(summary.cycle.budgetInCents, locale),
    });
    summaryRows.push({
      Category: summary.isExceeded ? 'BUDGET EXCEEDED' : 'REMAINING',
      Product: '',
      'Total Quantity': '',
      'Total Spent': formatMoneyBRL(summary.remainingBudgetInCents, locale),
    });

    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

    // ==================== Sheet 2: Details ====================
    const detailRows: Array<Record<string, string | number>> = [];

    for (const cat of summary.categories) {
      for (const prod of cat.products) {
        for (const occ of prod.occurrences) {
          detailRows.push({
            Category: cat.categoryName,
            Product: prod.productName,
            Quantity: occ.quantity,
            'Unit Price': formatMoneyBRL(occ.unitPriceInCents, locale),
            'Purchase Date': occ.purchaseDate,
            'Purchase Time': occ.purchaseTime,
            'Item Total': formatMoneyBRL(occ.itemTotalInCents, locale),
            'Purchase UUID': occ.purchaseId,
          });
        }
      }
    }

    const detailSheet = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'Details');

    // Write binary and base64
    const binaryData = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array;
    const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' }) as string;

    const filename = `grocery-cycle_${summary.cycle.startDate}_${summary.cycle.endDate}.xlsx`;

    return {
      filename,
      base64,
      binaryData,
    };
  }
}
