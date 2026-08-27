import {
  toMoneyInCents,
  fromMoneyInCents,
  multiplyMoney,
  addMoney,
  subtractMoney,
  calculatePercentage,
  formatMoneyBRL,
  formatMoney,
  inferCurrencyFromLocale,
  formatCentsInput,
  parseCentsInput,
  parseMoneyInput,
} from '../../src/core/money/Money';

describe('Money Primitives and Calculations', () => {
  describe('toMoneyInCents and fromMoneyInCents', () => {
    it('converts decimal amounts to integer cents without floating point errors', () => {
      expect(toMoneyInCents(24.90)).toBe(2490);
      expect(toMoneyInCents(0.01)).toBe(1);
      expect(toMoneyInCents(1200.00)).toBe(120000);
      expect(toMoneyInCents(0)).toBe(0);
    });

    it('converts integer cents back to decimal representation', () => {
      expect(fromMoneyInCents(2490)).toBe(24.9);
      expect(fromMoneyInCents(1)).toBe(0.01);
      expect(fromMoneyInCents(120000)).toBe(1200);
    });
  });

  describe('multiplyMoney (Quantity x Unit Price)', () => {
    it('givenIntegerQuantity_whenMultiplying_thenReturnsExactProduct', () => {
      // 2 * R$ 24,90 (2490 cents) = R$ 49,80 (4980 cents)
      expect(multiplyMoney(2490, 2)).toBe(4980);
    });

    it('givenDecimalQuantity_whenMultiplying_thenRoundsToNearestCent', () => {
      // 1.5 * R$ 7,90 (790 cents) = 1185 cents (R$ 11,85)
      expect(multiplyMoney(790, 1.5)).toBe(1185);

      // 1.25 * R$ 40,00 (4000 cents) = 5000 cents (R$ 50,00)
      expect(multiplyMoney(4000, 1.25)).toBe(5000);

      // 0.333 * R$ 10,00 (1000 cents) = 333 cents
      expect(multiplyMoney(1000, 0.333)).toBe(333);
    });

    it('givenZeroOrNegativeQuantity_returnsZero', () => {
      expect(multiplyMoney(2490, 0)).toBe(0);
      expect(multiplyMoney(2490, -1)).toBe(0);
    });
  });

  describe('addMoney and subtractMoney', () => {
    it('adds multiple money amounts correctly', () => {
      expect(addMoney(12050, 8320, 21500, 9440)).toBe(51310);
    });

    it('subtracts money amounts correctly', () => {
      expect(subtractMoney(120000, 51310)).toBe(68690);
      expect(subtractMoney(120000, 128750)).toBe(-8750); // Exceeded
    });
  });

  describe('calculatePercentage', () => {
    it('calculates used percentage accurately', () => {
      // 513.10 / 1200.00 = 42.7583... -> 42.76%
      expect(calculatePercentage(51310, 120000)).toBe(42.76);
    });

    it('handles zero budget safely', () => {
      expect(calculatePercentage(5000, 0)).toBe(0);
      expect(calculatePercentage(0, 0)).toBe(0);
    });
  });

  describe('formatMoneyBRL', () => {
    it('formats positive values in pt-BR locale', () => {
      expect(formatMoneyBRL(0, 'pt-BR')).toBe('R$ 0,00');
      expect(formatMoneyBRL(2490, 'pt-BR')).toBe('R$ 24,90');
      expect(formatMoneyBRL(120000, 'pt-BR')).toBe('R$ 1.200,00');
      expect(formatMoneyBRL(51310, 'pt-BR')).toBe('R$ 513,10');
      expect(formatMoneyBRL(5, 'pt-BR')).toBe('R$ 0,05');
    });

    it('formats positive values in en locale while keeping BRL currency symbol', () => {
      expect(formatMoneyBRL(120000, 'en')).toBe('R$ 1,200.00');
      expect(formatMoneyBRL(2490, 'en')).toBe('R$ 24.90');
    });

    it('formats negative values', () => {
      expect(formatMoneyBRL(-8750, 'pt-BR')).toBe('-R$ 87,50');
      expect(formatMoneyBRL(-8750, 'en')).toBe('-R$ 87.50');
    });
  });

  describe('generic currency formatting', () => {
    it('formats supported currencies through Intl without floating-point domain values', () => {
      expect(formatMoney(0, 'pt-BR', 'BRL')).toBe('R$ 0,00');
      expect(formatMoney(123456, 'en-US', 'USD')).toBe('$1,234.56');
      expect(formatMoney(123456, 'pt-BR', 'USD')).toBe('US$ 1.234,56');
      expect(formatMoney(123456, 'de-DE', 'EUR')).toBe('1.234,56 €');
      expect(formatMoney(-8750, 'en-US', 'USD')).toBe('-$87.50');
    });

    it('infers a safe currency from the device locale', () => {
      expect(inferCurrencyFromLocale('pt-BR')).toBe('BRL');
      expect(inferCurrencyFromLocale('en-US')).toBe('USD');
      expect(inferCurrencyFromLocale('unknown')).toBe('BRL');
    });
  });

  describe('parseMoneyInput', () => {
    it('parses formatted or unformatted user input into integer cents', () => {
      expect(parseMoneyInput('24,90')).toBe(2490);
      expect(parseMoneyInput('24.90')).toBe(2490);
      expect(parseMoneyInput('R$ 1.200,00')).toBe(120000);
      expect(parseMoneyInput('1200')).toBe(120000);
      expect(parseMoneyInput('')).toBe(0);
      expect(parseMoneyInput('abc')).toBe(0);
    });
  });

  describe('calculator-style money input', () => {
    it('fills cents from right to left without requiring punctuation', () => {
      expect(parseCentsInput('2')).toBe(2);
      expect(parseCentsInput('2795')).toBe(2795);
      expect(parseCentsInput('27,95')).toBe(2795);
      expect(formatCentsInput(2)).toBe('0,02');
      expect(formatCentsInput(2795)).toBe('27,95');
    });
  });
});
