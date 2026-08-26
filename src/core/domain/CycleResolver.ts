import { LocalDate, clampDayToMonth } from '../date/LocalDate';
import { InvalidCycleStartDayError } from '../errors/DomainErrors';

export interface BillingCycleDates {
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
}

/**
 * Validates the cycle start day.
 */
export function validateCycleStartDay(day: number): void {
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new InvalidCycleStartDayError(day);
  }
}

/**
 * Resolves the billing cycle containing the provided purchase date.
 *
 * Business rules:
 * 1. Cycle start day is clamped to the last valid day of that month if the month has fewer days.
 * 2. If purchaseDate >= clampedStartDay of current month -> Cycle starts on clampedStartDay of current month.
 *    Next cycle starts on clampedStartDay of next month.
 *    Current cycle ends on day before next cycle starts.
 * 3. If purchaseDate < clampedStartDay of current month -> Cycle starts on clampedStartDay of previous month.
 *    Next cycle starts on clampedStartDay of current month.
 *    Current cycle ends on day before next cycle starts.
 *
 * @param purchaseDate Date of the purchase or reference date.
 * @param cycleStartDay Configured start day (integer between 1 and 31).
 * @returns Start and End LocalDate boundaries for the cycle.
 */
export function resolveBillingCycleDates(
  purchaseDate: LocalDate,
  cycleStartDay: number
): BillingCycleDates {
  validateCycleStartDay(cycleStartDay);

  const purchaseYear = purchaseDate.year;
  const purchaseMonth = purchaseDate.month;
  const purchaseDay = purchaseDate.day;

  const currentMonthClampedStart = clampDayToMonth(purchaseYear, purchaseMonth, cycleStartDay);

  let cycleStartYear: number;
  let cycleStartMonth: number;
  let nextCycleStartYear: number;
  let nextCycleStartMonth: number;

  if (purchaseDay >= currentMonthClampedStart) {
    // Cycle starts in current month
    cycleStartYear = purchaseYear;
    cycleStartMonth = purchaseMonth;

    if (purchaseMonth === 12) {
      nextCycleStartYear = purchaseYear + 1;
      nextCycleStartMonth = 1;
    } else {
      nextCycleStartYear = purchaseYear;
      nextCycleStartMonth = purchaseMonth + 1;
    }
  } else {
    // Cycle started in previous month
    if (purchaseMonth === 1) {
      cycleStartYear = purchaseYear - 1;
      cycleStartMonth = 12;
    } else {
      cycleStartYear = purchaseYear;
      cycleStartMonth = purchaseMonth - 1;
    }

    nextCycleStartYear = purchaseYear;
    nextCycleStartMonth = purchaseMonth;
  }

  const startDay = clampDayToMonth(cycleStartYear, cycleStartMonth, cycleStartDay);
  const nextStartDay = clampDayToMonth(nextCycleStartYear, nextCycleStartMonth, cycleStartDay);

  const startDate = LocalDate.of(cycleStartYear, cycleStartMonth, startDay);
  const nextStartDate = LocalDate.of(nextCycleStartYear, nextCycleStartMonth, nextStartDay);
  const endDate = nextStartDate.addDays(-1);

  return { startDate, endDate };
}

/**
 * Generates deterministic identifier for a billing cycle from its boundaries.
 */
export function generateCycleId(startDate: LocalDate, endDate: LocalDate): string {
  return `cycle_${startDate.toString()}_${endDate.toString()}`;
}
