import { MoneyInMinorUnits, scaleMoney } from '../money/Money';
import { InvalidPackageError } from '../errors/DomainErrors';
import { MeasureUnit, NormalizedUnit, PackageUnit, Product } from './entities';

export interface UnitPriceInput {
  readonly unitPriceInMinorUnits: MoneyInMinorUnits;
  readonly measureUnit: MeasureUnit;
  readonly packageSize: number | null;
  readonly packageUnit: PackageUnit | null;
}

export interface NormalizedPrice {
  readonly normalizedPriceInMinorUnits: MoneyInMinorUnits;
  readonly normalizedUnit: NormalizedUnit;
}

/** Package content expressed in kg or L (the normalized base units). */
export interface PackageContent {
  readonly amount: number;
  readonly unit: 'kg' | 'l';
}

/** Maximum ratio between two package sizes still compared per kg/L. */
export const COMPARABLE_PACKAGE_RATIO = 2;
/** Shelf price change tolerated when a smaller package suggests shrinkflation. */
export const SHRINKFLATION_PRICE_TOLERANCE = 0.05;

const PACKAGE_TO_BASE: Record<PackageUnit, { readonly unit: 'kg' | 'l'; readonly factor: number }> = {
  g: { unit: 'kg', factor: 1000 },
  kg: { unit: 'kg', factor: 1 },
  ml: { unit: 'l', factor: 1000 },
  l: { unit: 'l', factor: 1 },
};

export function packageContent(packageSize: number | null, packageUnit: PackageUnit | null): PackageContent | null {
  if (packageSize === null || packageUnit === null || !(packageSize > 0)) return null;
  const base = PACKAGE_TO_BASE[packageUnit];
  return { amount: packageSize / base.factor, unit: base.unit };
}

export interface ProductMeasure {
  readonly measureUnit: MeasureUnit;
  readonly packageSize: number | null;
  readonly packageUnit: PackageUnit | null;
}

/**
 * How a product is sold. By weight (kg or L) it has no package; by unit it
 * may declare a package content (both size and unit, size > 0).
 */
export function cleanProductMeasure(measure: ProductMeasure): ProductMeasure {
  if (measure.measureUnit !== 'un' || (measure.packageSize === null && measure.packageUnit === null)) {
    return { measureUnit: measure.measureUnit, packageSize: null, packageUnit: null };
  }
  const { packageSize, packageUnit } = measure;
  if (packageSize === null || packageUnit === null || !Number.isFinite(packageSize) || packageSize <= 0) {
    throw new InvalidPackageError(packageSize);
  }
  return { measureUnit: 'un', packageSize, packageUnit };
}

/**
 * Normalizes a shelf price to price per kg, per L or per unit.
 * Products sold by weight already carry a per-kg/L price. Packaged products
 * with a declared content are rescaled; otherwise the price stays per unit.
 */
export function normalizeUnitPrice(input: UnitPriceInput): NormalizedPrice {
  if (input.measureUnit !== 'un') {
    return { normalizedPriceInMinorUnits: input.unitPriceInMinorUnits, normalizedUnit: input.measureUnit };
  }
  const base = input.packageUnit ? PACKAGE_TO_BASE[input.packageUnit] : null;
  if (!base || input.packageSize === null || !(input.packageSize > 0)) {
    return { normalizedPriceInMinorUnits: input.unitPriceInMinorUnits, normalizedUnit: 'un' };
  }
  return {
    normalizedPriceInMinorUnits: scaleMoney(input.unitPriceInMinorUnits, base.factor, input.packageSize),
    normalizedUnit: base.unit,
  };
}

export function unitPriceInputFor(product: Pick<Product, 'measureUnit' | 'packageSize' | 'packageUnit'>, unitPriceInMinorUnits: MoneyInMinorUnits): UnitPriceInput {
  return {
    unitPriceInMinorUnits,
    measureUnit: product.measureUnit ?? 'un',
    packageSize: product.packageSize ?? null,
    packageUnit: product.packageUnit ?? null,
  };
}

/** Per-kg/L comparison is only fair between packages of similar size. */
export function arePackagesComparable(a: PackageContent | null, b: PackageContent | null): boolean {
  if (!a || !b) return a === b;
  if (a.unit !== b.unit) return false;
  const ratio = Math.max(a.amount, b.amount) / Math.min(a.amount, b.amount);
  return ratio <= COMPARABLE_PACKAGE_RATIO;
}

export interface ShelfObservation {
  readonly content: PackageContent | null;
  readonly unitPriceInMinorUnits: MoneyInMinorUnits;
}

/** Smaller package for about the same shelf price: possible shrinkflation. */
export function isPossibleShrinkflation(previous: ShelfObservation, current: ShelfObservation): boolean {
  if (!previous.content || !current.content || previous.content.unit !== current.content.unit) return false;
  if (current.content.amount >= previous.content.amount) return false;
  if (previous.unitPriceInMinorUnits <= 0) return false;
  const change = Math.abs(current.unitPriceInMinorUnits - previous.unitPriceInMinorUnits) / previous.unitPriceInMinorUnits;
  return change <= SHRINKFLATION_PRICE_TOLERANCE;
}

export type PriceVarianceClass = 'packaged' | 'variable';

/** Products sold by weight (produce, meat, deli) have noisier prices. */
export function priceVarianceClass(measureUnit: MeasureUnit | undefined): PriceVarianceClass {
  return measureUnit === 'kg' || measureUnit === 'l' ? 'variable' : 'packaged';
}

/** Unit the product's prices are normalized to (its model item key unit). */
export function normalizedUnitOf(product: Pick<Product, 'measureUnit' | 'packageSize' | 'packageUnit'>): NormalizedUnit {
  return normalizeUnitPrice(unitPriceInputFor(product, 1)).normalizedUnit;
}

/** Normalized units in one shelf unit: package content in kg/L, or 1. */
export function contentFactorOf(product: Pick<Product, 'measureUnit' | 'packageSize' | 'packageUnit'>): number {
  if ((product.measureUnit ?? 'un') !== 'un') return 1;
  return packageContent(product.packageSize ?? null, product.packageUnit ?? null)?.amount ?? 1;
}
