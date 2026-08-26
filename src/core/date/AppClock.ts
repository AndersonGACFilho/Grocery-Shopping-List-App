import { LocalDate } from './LocalDate';

/**
 * Clock abstraction for deterministic time retrieval across domain, application, and tests.
 */
export interface AppClock {
  /**
   * Returns current Date timestamp.
   */
  now(): Date;

  /**
   * Returns current machine-readable LocalDate.
   */
  today(): LocalDate;
}

/**
 * Default production clock using host system time.
 */
export class SystemClock implements AppClock {
  now(): Date {
    return new Date();
  }

  today(): LocalDate {
    return LocalDate.fromDate(new Date());
  }
}

/**
 * Fixed deterministic clock for tests.
 */
export class FixedClock implements AppClock {
  private currentTime: Date;

  constructor(time: Date | string) {
    this.currentTime = typeof time === 'string' ? new Date(time) : time;
  }

  now(): Date {
    return new Date(this.currentTime.getTime());
  }

  today(): LocalDate {
    return LocalDate.fromDate(this.currentTime);
  }

  advanceDays(days: number): void {
    this.currentTime = new Date(this.currentTime.getTime() + days * 86400000);
  }

  setTime(time: Date | string): void {
    this.currentTime = typeof time === 'string' ? new Date(time) : time;
  }
}
