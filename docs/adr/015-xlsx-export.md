# ADR 015: Two-Sheet Billing Cycle Excel Workbook Export

## Status
Accepted

## Date
2026-08-26

## Context
Users require human-readable spreadsheets to analyze their grocery spending per credit card statement, share reports with family members, or archive records outside the application.

## Problem
Designing an Excel export format that encapsulates the full billing cycle concept rather than fragmented individual trip exports.

## Considered Options
1. **Single Flat CSV per Shopping Trip**: Loses category subtotals, budget summaries, and cycle consolidation.
2. **PDF Report**: Difficult for users to perform custom spreadsheet formulas and sorting.
3. **Two-Sheet `.xlsx` Workbook per Cycle (SheetJS `xlsx`)**:
   - Sheet 1 ("Summary"): Category grouping, product total quantities, total spent, category subtotals, and cycle total/budget/remaining summary.
   - Sheet 2 ("Details"): Itemized occurrence records (Category, Product, Quantity, Currency, Unit Price, Purchase Date, Purchase Time, Item Total, Purchase UUID).

## Decision
Use **SheetJS (`xlsx`)** to generate a consolidated **2-sheet `.xlsx` cycle workbook** (`grocery-cycle_{startDate}_{endDate}.xlsx`).

## Rationale
- Conceptually tied to the billing cycle rather than individual purchases.
- Preserves exact unit price variations across multiple shopping trips in the same cycle.
- Pure JavaScript generation runs offline without native binary or cloud service dependencies.

## Consequences
- Requires formatting integer cents into localized currency strings for report presentation.
- Keeps totals separated by currency and performs no exchange-rate conversion.
