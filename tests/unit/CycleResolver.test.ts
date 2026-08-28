import { resolveBillingCycleDates, generateCycleId } from '../../src/core/domain/CycleResolver';
import { LocalDate } from '../../src/core/date/LocalDate';
import { InvalidCycleStartDayError } from '../../src/core/errors/DomainErrors';

describe('CycleResolver (Domain Service)', () => {
  describe('Standard Mid-Month Boundaries (Day 10)', () => {
    const cycleStartDay = 10;

    it('givenCycleStartDay10_whenDateIsAugust26_thenReturnsAugust10ToSeptember09', () => {
      const purchaseDate = LocalDate.of(2026, 8, 26);
      const result = resolveBillingCycleDates(purchaseDate, cycleStartDay);

      expect(result.startDate.toString()).toBe('2026-08-10');
      expect(result.endDate.toString()).toBe('2026-09-09');
    });

    it('givenCycleStartDay10_whenDateIsOnCycleBoundaryStart_thenBelongsToNewCycle', () => {
      const purchaseDate = LocalDate.of(2026, 8, 10);
      const result = resolveBillingCycleDates(purchaseDate, cycleStartDay);

      expect(result.startDate.toString()).toBe('2026-08-10');
      expect(result.endDate.toString()).toBe('2026-09-09');
    });

    it('givenCycleStartDay10_whenDateIsOnCycleBoundaryEnd_thenBelongsToOldCycle', () => {
      const purchaseDate = LocalDate.of(2026, 9, 9);
      const result = resolveBillingCycleDates(purchaseDate, cycleStartDay);

      expect(result.startDate.toString()).toBe('2026-08-10');
      expect(result.endDate.toString()).toBe('2026-09-09');
    });

    it('givenCycleStartDay10_whenDateIsSeptember10_thenRollsToNextCycle', () => {
      const purchaseDate = LocalDate.of(2026, 9, 10);
      const result = resolveBillingCycleDates(purchaseDate, cycleStartDay);

      expect(result.startDate.toString()).toBe('2026-09-10');
      expect(result.endDate.toString()).toBe('2026-10-09');
    });
  });

  describe('Year Rollover (December -> January)', () => {
    it('givenCycleStartDay15_whenDateIsDecember20_thenCycleSpansIntoNextYear', () => {
      const purchaseDate = LocalDate.of(2026, 12, 20);
      const result = resolveBillingCycleDates(purchaseDate, 15);

      expect(result.startDate.toString()).toBe('2026-12-15');
      expect(result.endDate.toString()).toBe('2027-01-14');
    });

    it('givenCycleStartDay15_whenDateIsJanuary05_thenCycleSpansFromPreviousYear', () => {
      const purchaseDate = LocalDate.of(2027, 1, 5);
      const result = resolveBillingCycleDates(purchaseDate, 15);

      expect(result.startDate.toString()).toBe('2026-12-15');
      expect(result.endDate.toString()).toBe('2027-01-14');
    });
  });

  describe('Month-End Clamping (Day 31 in 30-day and 28/29-day months)', () => {
    it('givenCycleStartDay31_whenDateIsFebruaryInNonLeapYear_thenClampsToFebruary28', () => {
      const purchaseDate = LocalDate.of(2027, 2, 28);
      const result = resolveBillingCycleDates(purchaseDate, 31);

      // Start is Feb 28, Next is March 31, End is March 30
      expect(result.startDate.toString()).toBe('2027-02-28');
      expect(result.endDate.toString()).toBe('2027-03-30');
    });

    it('givenCycleStartDay31_whenDateIsMidFebruaryInNonLeapYear_thenCycleStartedInJanuary31', () => {
      const purchaseDate = LocalDate.of(2027, 2, 15);
      const result = resolveBillingCycleDates(purchaseDate, 31);

      expect(result.startDate.toString()).toBe('2027-01-31');
      expect(result.endDate.toString()).toBe('2027-02-27');
    });

    it('givenCycleStartDay31_whenLeapYearFebruary_thenClampsToFebruary29', () => {
      const purchaseDate = LocalDate.of(2028, 2, 29);
      const result = resolveBillingCycleDates(purchaseDate, 31);

      expect(result.startDate.toString()).toBe('2028-02-29');
      expect(result.endDate.toString()).toBe('2028-03-30');
    });

    it('givenCycleStartDay31_whenMonthHas30Days_thenClampsTo30th', () => {
      const purchaseDate = LocalDate.of(2026, 4, 30);
      const result = resolveBillingCycleDates(purchaseDate, 31);

      expect(result.startDate.toString()).toBe('2026-04-30');
      expect(result.endDate.toString()).toBe('2026-05-30');
    });

    it('givenCycleStartDay1_whenDateIsAnyDay_thenCycleIsCalendarMonth', () => {
      const purchaseDate = LocalDate.of(2026, 8, 15);
      const result = resolveBillingCycleDates(purchaseDate, 1);

      expect(result.startDate.toString()).toBe('2026-08-01');
      expect(result.endDate.toString()).toBe('2026-08-31');
    });
  });

  describe('Validation of Cycle Start Day', () => {
    it('throws InvalidCycleStartDayError when start day is 0 or negative', () => {
      const date = LocalDate.of(2026, 8, 10);
      expect(() => resolveBillingCycleDates(date, 0)).toThrow(InvalidCycleStartDayError);
      expect(() => resolveBillingCycleDates(date, -5)).toThrow(InvalidCycleStartDayError);
    });

    it('throws InvalidCycleStartDayError when start day is greater than 31', () => {
      const date = LocalDate.of(2026, 8, 10);
      expect(() => resolveBillingCycleDates(date, 32)).toThrow(InvalidCycleStartDayError);
    });
  });

  describe('Cycle ID generation', () => {
    it('generates consistent deterministic cycle ID', () => {
      const start = LocalDate.of(2026, 8, 10);
      const end = LocalDate.of(2026, 9, 9);
      expect(generateCycleId(start, end)).toBe('cycle_2026-08-10_2026-09-09');
    });
  });

  it('uses the inclusive start/end boundary convention', () => {
    const cycle = resolveBillingCycleDates(LocalDate.of(2026, 9, 19), 20);
    expect(cycle.startDate.toString()).toBe('2026-08-20');
    expect(cycle.endDate.toString()).toBe('2026-09-19');
    expect(resolveBillingCycleDates(LocalDate.of(2026, 9, 20), 20).startDate.toString()).toBe('2026-09-20');
  });
});
