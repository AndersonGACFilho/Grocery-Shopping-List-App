import * as XLSX from 'xlsx';
import { CycleSummary } from '../../core/domain/entities';
import { CurrencyCode, formatMoney } from '../../core/money/Money';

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
          Currency: prod.currencyCode ?? 'BRL',
          'Total Quantity': prod.totalQuantity,
          'Total Spent': formatMoney(prod.totalSpentInCents, locale, prod.currencyCode ?? 'BRL'),
        });
      }
      // Category Subtotal row
      summaryRows.push({
        Category: cat.categoryName,
        Product: `[Subtotal ${cat.categoryName}]`,
        Currency: cat.currencyCode ?? 'BRL',
        'Total Quantity': '',
        'Total Spent': formatMoney(cat.totalSpentInCents, locale, cat.currencyCode ?? 'BRL'),
      });
    }

    // Spacing
    summaryRows.push({ Category: '', Product: '', Currency: '', 'Total Quantity': '', 'Total Spent': '' });

    // Summary Totals
    summaryRows.push({
      Category: 'CYCLE TOTAL',
      Product: '',
      Currency: summary.cycle.currencyCode ?? 'BRL',
      'Total Quantity': '',
      'Total Spent': formatMoney(summary.totalSpentInCents, locale, summary.cycle.currencyCode ?? 'BRL'),
    });
    summaryRows.push({
      Category: 'CYCLE BUDGET',
      Product: '',
      Currency: summary.cycle.currencyCode ?? 'BRL',
      'Total Quantity': '',
      'Total Spent': formatMoney(summary.cycle.budgetInCents, locale, summary.cycle.currencyCode ?? 'BRL'),
    });
    summaryRows.push({
      Category: summary.isExceeded ? 'BUDGET EXCEEDED' : 'REMAINING',
      Product: '',
      Currency: summary.cycle.currencyCode ?? 'BRL',
      'Total Quantity': '',
      'Total Spent': formatMoney(summary.remainingBudgetInCents, locale, summary.cycle.currencyCode ?? 'BRL'),
    });
    for (const total of summary.currencyTotals ?? []) {
      if (total.currencyCode === (summary.cycle.currencyCode ?? 'BRL')) continue;
      summaryRows.push({
        Category: 'TOTAL (NO FX CONVERSION)',
        Product: '',
        Currency: total.currencyCode,
        'Total Quantity': '',
        'Total Spent': formatMoney(total.totalSpentInCents, locale, total.currencyCode),
      });
    }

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
            Currency: occ.currencyCode ?? 'BRL',
            'Unit Price': formatMoney(occ.unitPriceInCents, locale, (occ.currencyCode ?? 'BRL') as CurrencyCode),
            'Purchase Date': occ.purchaseDate,
            'Purchase Time': occ.purchaseTime,
            'Item Total': formatMoney(occ.itemTotalInCents, locale, (occ.currencyCode ?? 'BRL') as CurrencyCode),
            'Purchase UUID': occ.purchaseId,
            'Original Currency': occ.currencyCode ?? 'BRL',
            'Converted Value': (() => {
              const purchase = summary.purchases?.find((entry) => entry.id === occ.purchaseId);
              return purchase?.convertedTotalInMinorUnits != null
                ? formatMoney(purchase.convertedTotalInMinorUnits, locale, purchase.cycleCurrency ?? summary.cycle.currencyCode ?? 'BRL')
                : '';
            })(),
            'Cycle Currency': summary.purchases?.find((entry) => entry.id === occ.purchaseId)?.cycleCurrency ?? summary.cycle.currencyCode ?? 'BRL',
            'Exchange Rate': summary.purchases?.find((entry) => entry.id === occ.purchaseId)?.exchangeRateSnapshot?.rate ?? '',
            'Exchange Provider': summary.purchases?.find((entry) => entry.id === occ.purchaseId)?.exchangeRateSnapshot?.provider ?? '',
            'Exchange Reference Date': summary.purchases?.find((entry) => entry.id === occ.purchaseId)?.exchangeRateSnapshot?.referenceDate ?? '',
            'Conversion Status': summary.purchases?.find((entry) => entry.id === occ.purchaseId)?.exchangeConversionStatus ?? 'not_required',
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
