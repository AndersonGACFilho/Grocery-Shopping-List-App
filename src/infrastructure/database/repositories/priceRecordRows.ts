import { MeasureUnit, NormalizedUnit, PackageUnit, PriceCondition, PriceRecord, PriceSource } from '../../../core/domain/entities';
import { CurrencyCode } from '../../../core/money/Money';
import { DatabaseDriver } from '../driver/DatabaseDriver';

/** Row mapping shared by the price record repository and migration 007. */
export interface PriceRecordRow {
  readonly id: string;
  readonly product_id: string;
  readonly market_id: string | null;
  readonly purchase_id: string | null;
  readonly source: string;
  readonly unit_price_in_minor_units: number;
  readonly currency_code: string;
  readonly quantity: number;
  readonly measure_unit: string;
  readonly package_size: number | null;
  readonly package_unit: string | null;
  readonly normalized_price_in_minor_units: number;
  readonly normalized_unit: string;
  readonly promotion_flag: number | null;
  readonly price_condition: string | null;
  readonly recorded_on: string;
  readonly created_at: string;
}

export const toNullableFlag = (value: boolean | null): number | null => (value === null ? null : Number(value));
export const fromNullableFlag = (value: number | null | undefined): boolean | null =>
  value === null || value === undefined ? null : value === 1;

export function priceRecordFromRow(row: PriceRecordRow): PriceRecord {
  return {
    id: row.id,
    productId: row.product_id,
    marketId: row.market_id ?? null,
    purchaseId: row.purchase_id ?? null,
    source: row.source as PriceSource,
    unitPriceInMinorUnits: row.unit_price_in_minor_units,
    currencyCode: row.currency_code as CurrencyCode,
    quantity: row.quantity,
    measureUnit: row.measure_unit as MeasureUnit,
    packageSize: row.package_size ?? null,
    packageUnit: (row.package_unit as PackageUnit | null) ?? null,
    normalizedPriceInMinorUnits: row.normalized_price_in_minor_units,
    normalizedUnit: row.normalized_unit as NormalizedUnit,
    promotionFlag: fromNullableFlag(row.promotion_flag),
    priceCondition: (row.price_condition as PriceCondition | null) ?? null,
    recordedOn: row.recorded_on,
    createdAt: row.created_at,
  };
}

export async function insertPriceRecord(driver: DatabaseDriver, record: PriceRecord): Promise<void> {
  await driver.execute(
    `INSERT OR REPLACE INTO price_records (id, product_id, market_id, purchase_id, source, unit_price_in_minor_units, currency_code, quantity, measure_unit, package_size, package_unit, normalized_price_in_minor_units, normalized_unit, promotion_flag, price_condition, recorded_on, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id, record.productId, record.marketId, record.purchaseId, record.source,
      record.unitPriceInMinorUnits, record.currencyCode, record.quantity, record.measureUnit,
      record.packageSize, record.packageUnit, record.normalizedPriceInMinorUnits, record.normalizedUnit,
      toNullableFlag(record.promotionFlag), record.priceCondition, record.recordedOn, record.createdAt,
    ],
  );
}
