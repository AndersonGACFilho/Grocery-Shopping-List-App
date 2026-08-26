import {
  MoneyInCents,
  multiplyMoney,
  addMoney,
  subtractMoney,
  calculatePercentage,
} from '../money/Money';
import { InvalidQuantityError, InvalidPriceError } from '../errors/DomainErrors';

export interface CalculatedCycleTotals {
  readonly totalSpentInCents: MoneyInCents;
  readonly remainingBudgetInCents: MoneyInCents;
  readonly percentageUsed: number;
  readonly isExceeded: boolean;
  readonly exceededAmountInCents: MoneyInCents;
}

/**
 * Calculates the total in cents for a single purchase item.
 */
export function calculateItemTotal(quantity: number, unitPriceInCents: MoneyInCents): MoneyInCents {
  if (quantity < 0) {
    throw new InvalidQuantityError(quantity);
  }
  if (unitPriceInCents < 0) {
    throw new InvalidPriceError(unitPriceInCents);
  }
  return multiplyMoney(unitPriceInCents, quantity);
}

/**
 * Calculates total spent in a purchase by summing all item totals.
 */
export function calculatePurchaseTotal(items: ReadonlyArray<{ totalInCents: MoneyInCents }>): MoneyInCents {
  return addMoney(...items.map((i) => i.totalInCents));
}

/**
 * Calculates cycle metrics (total spent, remaining budget, percentage used, exceeded state).
 */
export function calculateCycleTotals(
  budgetInCents: MoneyInCents,
  purchases: ReadonlyArray<{ totalInCents: MoneyInCents }>
): CalculatedCycleTotals {
  const totalSpentInCents = calculatePurchaseTotal(purchases);
  const remainingBudgetInCents = subtractMoney(budgetInCents, totalSpentInCents);
  const percentageUsed = calculatePercentage(totalSpentInCents, budgetInCents);
  const isExceeded = totalSpentInCents > budgetInCents;
  const exceededAmountInCents = isExceeded ? totalSpentInCents - budgetInCents : 0;

  return {
    totalSpentInCents,
    remainingBudgetInCents,
    percentageUsed,
    isExceeded,
    exceededAmountInCents,
  };
}
