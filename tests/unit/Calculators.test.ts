import {
  calculateItemTotal,
  calculatePurchaseTotal,
  calculateCycleTotals,
} from '../../src/core/domain/Calculators';
import { InvalidQuantityError, InvalidPriceError } from '../../src/core/errors/DomainErrors';

describe('Domain Calculators', () => {
  describe('calculateItemTotal', () => {
    it('calculates integer quantity with integer unit price in cents', () => {
      // 2 units of Rice at R$ 24,90 (2490 cents) = R$ 49,80 (4980 cents)
      const total = calculateItemTotal(2, 2490);
      expect(total).toBe(4980);
    });

    it('calculates decimal quantity with integer unit price in cents', () => {
      // 1.5 kg of Banana at R$ 7,90 (790 cents) = R$ 11,85 (1185 cents)
      const total = calculateItemTotal(1.5, 790);
      expect(total).toBe(1185);
    });

    it('throws error when quantity is negative', () => {
      expect(() => calculateItemTotal(-1, 2490)).toThrow(InvalidQuantityError);
    });

    it('throws error when price is negative', () => {
      expect(() => calculateItemTotal(2, -100)).toThrow(InvalidPriceError);
    });
  });

  describe('calculatePurchaseTotal', () => {
    it('sums all item totals accurately', () => {
      const items = [
        { totalInCents: 4980 }, // R$ 49,80
        { totalInCents: 1185 }, // R$ 11,85
        { totalInCents: 2000 }, // R$ 20,00
      ];
      expect(calculatePurchaseTotal(items)).toBe(8165); // R$ 81,65
    });

    it('returns 0 for empty items list', () => {
      expect(calculatePurchaseTotal([])).toBe(0);
    });
  });

  describe('calculateCycleTotals', () => {
    it('calculates total spent, remaining, percentage, and not exceeded', () => {
      const budgetInCents = 120000; // R$ 1.200,00
      const purchases = [
        { totalInCents: 12050 }, // 12/08 — R$ 120,50
        { totalInCents: 8320 },  // 18/08 — R$ 83,20
        { totalInCents: 21500 }, // 26/08 — R$ 215,00
        { totalInCents: 9440 },  // 03/09 — R$ 94,40
      ];

      const result = calculateCycleTotals(budgetInCents, purchases);

      expect(result.totalSpentInCents).toBe(51310); // R$ 513,10
      expect(result.remainingBudgetInCents).toBe(68690); // R$ 686,90
      expect(result.percentageUsed).toBe(42.76); // 42,76%
      expect(result.isExceeded).toBe(false);
      expect(result.exceededAmountInCents).toBe(0);
    });

    it('calculates exceeded budget state accurately without errors', () => {
      const budgetInCents = 120000; // R$ 1.200,00
      const purchases = [
        { totalInCents: 70000 },
        { totalInCents: 58750 }, // Total = 128750 (R$ 1.287,50)
      ];

      const result = calculateCycleTotals(budgetInCents, purchases);

      expect(result.totalSpentInCents).toBe(128750);
      expect(result.remainingBudgetInCents).toBe(-8750);
      expect(result.isExceeded).toBe(true);
      expect(result.exceededAmountInCents).toBe(8750); // Exceeded by R$ 87,50
      expect(result.percentageUsed).toBe(107.29);
    });
  });
});
