import { normalizeQuantityInput } from '../../src/shared/utils/quantity';

describe('normalizeQuantityInput', () => {
  it('supports whole and decimal quantities typed with the keypad', () => {
    expect(normalizeQuantityInput('2')).toBe(2);
    expect(normalizeQuantityInput('1,5')).toBe(1.5);
    expect(normalizeQuantityInput('1.5')).toBe(1.5);
    expect(normalizeQuantityInput('0,25')).toBe(0.25);
    expect(normalizeQuantityInput('0.125')).toBe(0.125);
  });

  it('rejects zero, incomplete decimals, and non-numeric values', () => {
    expect(normalizeQuantityInput('0')).toBeNull();
    expect(normalizeQuantityInput('1,')).toBeNull();
    expect(normalizeQuantityInput('1.2.3')).toBeNull();
    expect(normalizeQuantityInput('1,2345')).toBeNull();
    expect(normalizeQuantityInput('1000')).toBeNull();
    expect(normalizeQuantityInput('abc')).toBeNull();
  });
});
