/**
 * Checks if a given year is a leap year.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns the number of days in a given month (1-12).
 */
export function getDaysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/**
 * Clamps a day number to the maximum valid day in that month.
 * For example, day 31 in February 2027 becomes 28.
 */
export function clampDayToMonth(year: number, month: number, day: number): number {
  const maxDay = getDaysInMonth(year, month);
  return Math.max(1, Math.min(day, maxDay));
}

/**
 * Machine-readable immutable date representation (YYYY-MM-DD).
 */
export class LocalDate {
  readonly year: number;
  readonly month: number; // 1-12
  readonly day: number; // 1-31

  constructor(year: number, month: number, day: number) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
      throw new Error(`Invalid date components: ${year}-${month}-${day}`);
    }
    if (month < 1 || month > 12) {
      throw new Error(`Invalid month: ${month}. Must be between 1 and 12.`);
    }
    const maxDay = getDaysInMonth(year, month);
    if (day < 1 || day > maxDay) {
      throw new Error(`Invalid day: ${day} for month ${month} and year ${year}. Max is ${maxDay}.`);
    }

    this.year = year;
    this.month = month;
    this.day = day;
  }

  /**
   * Factory method from year, month (1-12), and day.
   */
  static of(year: number, month: number, day: number): LocalDate {
    return new LocalDate(year, month, day);
  }

  /**
   * Parses standard ISO format date string (YYYY-MM-DD).
   */
  static parse(isoString: string): LocalDate {
    if (!isoString || typeof isoString !== 'string') {
      throw new Error(`Invalid date string: ${isoString}`);
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoString.trim());
    if (!match) {
      throw new Error(`Date string must follow YYYY-MM-DD format: ${isoString}`);
    }
    const year = parseInt(match[1]!, 10);
    const month = parseInt(match[2]!, 10);
    const day = parseInt(match[3]!, 10);
    return new LocalDate(year, month, day);
  }

  /**
   * Creates a LocalDate from a JavaScript Date object.
   */
  static fromDate(date: Date): LocalDate {
    return new LocalDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  /**
   * Compares if this date is before another date.
   */
  isBefore(other: LocalDate): boolean {
    if (this.year !== other.year) return this.year < other.year;
    if (this.month !== other.month) return this.month < other.month;
    return this.day < other.day;
  }

  /**
   * Compares if this date is after another date.
   */
  isAfter(other: LocalDate): boolean {
    if (this.year !== other.year) return this.year > other.year;
    if (this.month !== other.month) return this.month > other.month;
    return this.day > other.day;
  }

  /**
   * Compares if this date is equal to another date.
   */
  isEqual(other: LocalDate): boolean {
    return this.year === other.year && this.month === other.month && this.day === other.day;
  }

  /**
   * Returns standard machine-readable string (YYYY-MM-DD).
   */
  toString(): string {
    const mm = this.month.toString().padStart(2, '0');
    const dd = this.day.toString().padStart(2, '0');
    return `${this.year}-${mm}-${dd}`;
  }

  /**
   * Formats for UI presentation.
   * pt-BR: DD/MM/YYYY
   * en: YYYY-MM-DD or MM/DD/YYYY
   */
  formatDisplay(locale: string = 'pt-BR'): string {
    const dd = this.day.toString().padStart(2, '0');
    const mm = this.month.toString().padStart(2, '0');
    if (locale === 'en') {
      return `${mm}/${dd}/${this.year}`;
    }
    return `${dd}/${mm}/${this.year}`;
  }

  /**
   * Returns a new LocalDate with days added or subtracted.
   */
  addDays(days: number): LocalDate {
    const d = new Date(this.year, this.month - 1, this.day + days);
    return LocalDate.fromDate(d);
  }

  /**
   * Returns a new LocalDate with months added (with day clamping).
   */
  addMonthsWithClamp(monthsToAdd: number, targetDay: number): LocalDate {
    let newYear = this.year;
    let newMonth = this.month + monthsToAdd;

    while (newMonth > 12) {
      newYear++;
      newMonth -= 12;
    }
    while (newMonth < 1) {
      newYear--;
      newMonth += 12;
    }

    const clampedDay = clampDayToMonth(newYear, newMonth, targetDay);
    return new LocalDate(newYear, newMonth, clampedDay);
  }
}

function utcDayNumber(isoDate: string): number {
  const date = LocalDate.parse(isoDate);
  return Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round(utcDayNumber(to) - utcDayNumber(from));
}

/** Months since year 0 for a YYYY-MM-DD or YYYY-MM string: a linear month axis. */
export function monthIndex(isoDateOrMonth: string): number {
  const match = /^(\d{4})-(\d{2})/.exec(isoDateOrMonth);
  if (!match) throw new Error(`Invalid month: ${isoDateOrMonth}`);
  return Number(match[1]) * 12 + Number(match[2]) - 1;
}

/** Inverse of {@link monthIndex}: YYYY-MM. */
export function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** A month (YYYY-MM) for UI presentation: MM/YYYY in every supported locale. */
export function formatMonthDisplay(month: string): string {
  const [year, value] = month.split('-');
  return year && value ? `${value}/${year}` : month;
}
