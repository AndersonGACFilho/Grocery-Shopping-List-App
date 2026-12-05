import { InvalidBackupFormatError } from '../../errors/DomainErrors';
import { isCurrencyCode } from '../../money/Money';
import {
  Market,
  MeasureUnit,
  NormalizedUnit,
  PackageUnit,
  PriceCondition,
  PriceRecord,
  PriceSource,
  ShoppingList,
  ShoppingListStatus,
} from '../entities';
import { BackupMarketData } from './BackupTypes';

type Row = Record<string, unknown>;

const LIST_STATUSES: ReadonlyArray<ShoppingListStatus> = ['draft', 'shopping', 'completed'];
const PRICE_SOURCES: ReadonlyArray<PriceSource> = ['purchase', 'shelf_check'];
const MEASURE_UNITS: ReadonlyArray<MeasureUnit> = ['un', 'kg', 'l'];
const PACKAGE_UNITS: ReadonlyArray<PackageUnit> = ['g', 'kg', 'ml', 'l'];
const NORMALIZED_UNITS: ReadonlyArray<NormalizedUnit> = ['kg', 'l', 'un'];
const PRICE_CONDITIONS: ReadonlyArray<PriceCondition> = ['loyalty', 'multibuy', 'wholesale'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const fail = (message: string): never => {
  throw new InvalidBackupFormatError(message);
};

const isRow = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isMinorUnits = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isOneOf = <T extends string>(options: ReadonlyArray<T>, value: unknown): value is T =>
  typeof value === 'string' && (options as ReadonlyArray<string>).includes(value);
const optionalNumber = (value: unknown): number | null => (isFiniteNumber(value) ? value : null);
const optionalText = (value: unknown): string | null => (isText(value) ? value : null);

function rowsOf(section: string, value: unknown): ReadonlyArray<Row> {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return fail(`Invalid '${section}' array.`);
  return value.map((row, index) => (isRow(row) ? row : fail(`${section}[${index}] is not a valid object.`)));
}

function toMarket(row: Row, index: number): Market {
  if (!isText(row.id) || !isText(row.name)) fail(`markets[${index}] needs an id and a name.`);
  return {
    id: row.id as string,
    name: row.name as string,
    latitude: optionalNumber(row.latitude),
    longitude: optionalNumber(row.longitude),
    osmId: optionalText(row.osmId),
    createdAt: String(row.createdAt ?? ''),
    updatedAt: String(row.updatedAt ?? row.createdAt ?? ''),
  };
}

function toShoppingList(row: Row, index: number): ShoppingList {
  if (!isText(row.id) || !isText(row.name)) fail(`shoppingLists[${index}] needs an id and a name.`);
  const id = row.id as string;
  const items = rowsOf(`shoppingLists[${index}].items`, row.items ?? []).map((item, position) => {
    if (!isText(item.productId) || !isFiniteNumber(item.quantity) || item.quantity <= 0) {
      fail(`Shopping list ${id} has an invalid item at index ${position}.`);
    }
    return {
      id: isText(item.id) ? item.id : `${id}:${position}`,
      listId: id,
      productId: item.productId as string,
      quantity: item.quantity as number,
      position: isFiniteNumber(item.position) ? item.position : position,
      createdAt: String(item.createdAt ?? row.createdAt ?? ''),
    };
  });
  return {
    id,
    name: row.name as string,
    status: isOneOf(LIST_STATUSES, row.status) ? row.status : 'draft',
    baseListId: optionalText(row.baseListId),
    timesUsed: Number.isInteger(row.timesUsed) && (row.timesUsed as number) > 0 ? (row.timesUsed as number) : 0,
    lastUsedAt: optionalText(row.lastUsedAt),
    createdAt: String(row.createdAt ?? ''),
    updatedAt: String(row.updatedAt ?? row.createdAt ?? ''),
    items,
  };
}

function toPriceRecord(row: Row, index: number): PriceRecord {
  const valid = isText(row.id)
    && isText(row.productId)
    && typeof row.recordedOn === 'string' && DATE_PATTERN.test(row.recordedOn)
    && isCurrencyCode(row.currencyCode)
    && isMinorUnits(row.unitPriceInMinorUnits)
    && isMinorUnits(row.normalizedPriceInMinorUnits)
    && isOneOf(NORMALIZED_UNITS, row.normalizedUnit)
    && isOneOf(PRICE_SOURCES, row.source)
    && isFiniteNumber(row.quantity) && row.quantity > 0;
  if (!valid) fail(`priceRecords[${index}] is not a valid price record.`);
  return {
    id: row.id as string,
    productId: row.productId as string,
    marketId: optionalText(row.marketId),
    purchaseId: optionalText(row.purchaseId),
    source: row.source as PriceSource,
    unitPriceInMinorUnits: row.unitPriceInMinorUnits as number,
    currencyCode: row.currencyCode as PriceRecord['currencyCode'],
    quantity: row.quantity as number,
    measureUnit: isOneOf(MEASURE_UNITS, row.measureUnit) ? row.measureUnit : 'un',
    packageSize: optionalNumber(row.packageSize),
    packageUnit: isOneOf(PACKAGE_UNITS, row.packageUnit) ? row.packageUnit : null,
    normalizedPriceInMinorUnits: row.normalizedPriceInMinorUnits as number,
    normalizedUnit: row.normalizedUnit as NormalizedUnit,
    promotionFlag: typeof row.promotionFlag === 'boolean' ? row.promotionFlag : null,
    priceCondition: isOneOf(PRICE_CONDITIONS, row.priceCondition) ? row.priceCondition : null,
    recordedOn: row.recordedOn as string,
    createdAt: String(row.createdAt ?? row.recordedOn),
  };
}

/**
 * Validates the schema v4 sections and normalizes their optional fields.
 * Older backups have none of them and yield empty sections.
 */
export function validateMarketBackupData(backup: Row): Required<BackupMarketData> {
  return {
    markets: rowsOf('markets', backup.markets).map(toMarket),
    shoppingLists: rowsOf('shoppingLists', backup.shoppingLists).map(toShoppingList),
    priceRecords: rowsOf('priceRecords', backup.priceRecords).map(toPriceRecord),
  };
}
