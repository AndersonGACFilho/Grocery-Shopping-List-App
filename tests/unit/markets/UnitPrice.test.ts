import {
  arePackagesComparable,
  cleanProductMeasure,
  isPossibleShrinkflation,
  normalizeUnitPrice,
  packageContent,
  priceVarianceClass,
  unitPriceInputFor,
} from '../../../src/core/domain/UnitPrice';
import { scaleMoney } from '../../../src/core/money/Money';

describe('normalizeUnitPrice', () => {
  it('keeps prices of products sold by weight or volume as they are', () => {
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 799, measureUnit: 'kg', packageSize: null, packageUnit: null }))
      .toEqual({ normalizedPriceInMinorUnits: 799, normalizedUnit: 'kg' });
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 450, measureUnit: 'l', packageSize: null, packageUnit: null }))
      .toEqual({ normalizedPriceInMinorUnits: 450, normalizedUnit: 'l' });
  });

  it('rescales packaged products to price per kg or per liter with half-up rounding', () => {
    // R$ 4,99 for 500 g → R$ 9,98/kg
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 499, measureUnit: 'un', packageSize: 500, packageUnit: 'g' }))
      .toEqual({ normalizedPriceInMinorUnits: 998, normalizedUnit: 'kg' });
    // R$ 8,49 for 900 ml → 943,33... → 943
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 849, measureUnit: 'un', packageSize: 900, packageUnit: 'ml' }))
      .toEqual({ normalizedPriceInMinorUnits: 943, normalizedUnit: 'l' });
    // R$ 25,90 for 5 kg (rice) → R$ 5,18/kg
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 2590, measureUnit: 'un', packageSize: 5, packageUnit: 'kg' }))
      .toEqual({ normalizedPriceInMinorUnits: 518, normalizedUnit: 'kg' });
    // 1.5 L soda for R$ 7,99 → 532,67 → 533
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 799, measureUnit: 'un', packageSize: 1.5, packageUnit: 'l' }))
      .toEqual({ normalizedPriceInMinorUnits: 533, normalizedUnit: 'l' });
  });

  it('falls back to price per unit without a valid package', () => {
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 350, measureUnit: 'un', packageSize: null, packageUnit: null }))
      .toEqual({ normalizedPriceInMinorUnits: 350, normalizedUnit: 'un' });
    expect(normalizeUnitPrice({ unitPriceInMinorUnits: 350, measureUnit: 'un', packageSize: 0, packageUnit: 'g' }))
      .toEqual({ normalizedPriceInMinorUnits: 350, normalizedUnit: 'un' });
  });

  it('builds the input from a legacy product without unit data', () => {
    expect(unitPriceInputFor({}, 199)).toEqual({ unitPriceInMinorUnits: 199, measureUnit: 'un', packageSize: null, packageUnit: null });
  });

  it('keeps money integer in scaleMoney', () => {
    expect(scaleMoney(1, 1000, 3)).toBe(333);
    expect(scaleMoney(1, 1000, 400)).toBe(3); // 2.5 rounds half up
    expect(scaleMoney(-5, 1, 1)).toBe(0);
  });
});

describe('package comparability and shrinkflation', () => {
  it('compares per kg only within a 2x package size band', () => {
    expect(arePackagesComparable(packageContent(500, 'g'), packageContent(1, 'kg'))).toBe(true);
    expect(arePackagesComparable(packageContent(200, 'g'), packageContent(1, 'kg'))).toBe(false);
    expect(arePackagesComparable(packageContent(1, 'l'), packageContent(1, 'kg'))).toBe(false);
    expect(arePackagesComparable(null, null)).toBe(true);
    expect(arePackagesComparable(null, packageContent(1, 'kg'))).toBe(false);
  });

  it('flags a smaller package sold for about the same shelf price', () => {
    const before = { content: packageContent(500, 'g'), unitPriceInMinorUnits: 899 };
    expect(isPossibleShrinkflation(before, { content: packageContent(450, 'g'), unitPriceInMinorUnits: 929 })).toBe(true);
    expect(isPossibleShrinkflation(before, { content: packageContent(450, 'g'), unitPriceInMinorUnits: 799 })).toBe(false);
    expect(isPossibleShrinkflation(before, { content: packageContent(500, 'g'), unitPriceInMinorUnits: 899 })).toBe(false);
  });

  it('classifies products sold by weight as variable', () => {
    expect(priceVarianceClass('kg')).toBe('variable');
    expect(priceVarianceClass('l')).toBe('variable');
    expect(priceVarianceClass('un')).toBe('packaged');
    expect(priceVarianceClass(undefined)).toBe('packaged');
  });
});

describe('cleanProductMeasure', () => {
  it('drops the package of products sold by weight or volume', () => {
    expect(cleanProductMeasure({ measureUnit: 'kg', packageSize: 500, packageUnit: 'g' })).toEqual({ measureUnit: 'kg', packageSize: null, packageUnit: null });
    expect(cleanProductMeasure({ measureUnit: 'l', packageSize: null, packageUnit: null })).toEqual({ measureUnit: 'l', packageSize: null, packageUnit: null });
  });

  it('keeps a complete package and rejects an incomplete or empty one', () => {
    expect(cleanProductMeasure({ measureUnit: 'un', packageSize: 1.5, packageUnit: 'l' })).toEqual({ measureUnit: 'un', packageSize: 1.5, packageUnit: 'l' });
    expect(cleanProductMeasure({ measureUnit: 'un', packageSize: null, packageUnit: null })).toEqual({ measureUnit: 'un', packageSize: null, packageUnit: null });
    expect(() => cleanProductMeasure({ measureUnit: 'un', packageSize: 0, packageUnit: 'g' })).toThrow('Invalid package size');
    expect(() => cleanProductMeasure({ measureUnit: 'un', packageSize: 500, packageUnit: null })).toThrow('Invalid package size');
    expect(() => cleanProductMeasure({ measureUnit: 'un', packageSize: Number.NaN, packageUnit: 'g' })).toThrow('Invalid package size');
  });
});
