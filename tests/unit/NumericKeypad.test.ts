import { formatDecimalInput, normalizeQuantityInput, parsePositiveDecimal } from '../../src/shared/utils/quantity';
import { formatMonthDisplay } from '../../src/core/date/LocalDate';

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

describe('package content input', () => {
  it('parses positive decimals with a comma or a dot, without a size limit', () => {
    expect(parsePositiveDecimal('500')).toBe(500);
    expect(parsePositiveDecimal('1000')).toBe(1000);
    expect(parsePositiveDecimal('1,5')).toBe(1.5);
    expect(parsePositiveDecimal('0')).toBeNull();
    expect(parsePositiveDecimal('1,')).toBeNull();
    expect(parsePositiveDecimal('')).toBeNull();
  });

  it('shows a decimal back with the locale separator', () => {
    expect(formatDecimalInput(1.5, 'pt-BR')).toBe('1,5');
    expect(formatDecimalInput(1.5, 'en')).toBe('1.5');
    expect(formatDecimalInput(null, 'en')).toBe('');
  });

  it('formats a month as MM/YYYY', () => {
    expect(formatMonthDisplay('2026-10')).toBe('10/2026');
  });
});
