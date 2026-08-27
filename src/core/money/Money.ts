/**
 * Represents monetary values as an integer count of cents.
 * For example, R$ 24,90 is represented strictly as 2490.
 *
 * This prevents floating-point inaccuracies during arithmetic.
 */
export type MoneyInCents = number;

/** ISO 4217 currencies supported by the application. */
export type CurrencyCode = 'BRL' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'CAD' | 'AUD';

export const DEFAULT_CURRENCY: CurrencyCode = 'BRL';

export const CURRENCY_METADATA: Record<CurrencyCode, { name: string; symbol: string }> = {
  BRL: { name: 'Real brasileiro', symbol: 'R$' },
  USD: { name: 'Dólar americano', symbol: '$' },
  EUR: { name: 'Euro', symbol: '€' },
  GBP: { name: 'Libra esterlina', symbol: '£' },
  JPY: { name: 'Iene japonês', symbol: '¥' },
  CAD: { name: 'Dólar canadense', symbol: 'CA$' },
  AUD: { name: 'Dólar australiano', symbol: 'A$' },
};

const REGION_CURRENCY: Record<string, CurrencyCode> = {
  BR: 'BRL', US: 'USD', GB: 'GBP', JP: 'JPY', CA: 'CAD', AU: 'AUD',
  DE: 'EUR', ES: 'EUR', FR: 'EUR', IT: 'EUR', PT: 'EUR', NL: 'EUR',
};

export function inferCurrencyFromLocale(locale?: string | null): CurrencyCode {
  const region = locale?.split(/[-_]/)[1]?.toUpperCase();
  return (region && REGION_CURRENCY[region]) || DEFAULT_CURRENCY;
}

/** Formats integer minor units using the requested locale and ISO currency. */
export function formatMoney(
  cents: MoneyInCents,
  locale: string = 'pt-BR',
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  try {
    return new Intl.NumberFormat(locale || 'pt-BR', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeCents / 100).replace(/\u00a0/g, ' ');
  } catch {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency', currency: DEFAULT_CURRENCY, minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(safeCents / 100).replace(/\u00a0/g, ' ');
  }
}

/**
 * Validates whether a value is a valid non-negative integer representation of cents.
 */
export function isValidMoneyInCents(cents: unknown): cents is MoneyInCents {
  return typeof cents === 'number' && Number.isInteger(cents) && cents >= 0;
}

/**
 * Converts a decimal value (e.g. 24.9) into integer cents (2490).
 */
export function toMoneyInCents(amount: number): MoneyInCents {
  if (isNaN(amount) || amount < 0) {
    return 0;
  }
  return Math.round(amount * 100);
}

/**
 * Converts integer cents (e.g. 2490) into decimal number (24.90).
 */
export function fromMoneyInCents(cents: MoneyInCents): number {
  return cents / 100;
}

/**
 * Multiplies a unit price in cents by a potentially decimal quantity (e.g. 1.5 kg * 790 cents = 1185 cents).
 * Result is rounded deterministically to the nearest integer cent.
 */
export function multiplyMoney(unitPriceInCents: MoneyInCents, quantity: number): MoneyInCents {
  if (quantity <= 0 || unitPriceInCents <= 0) {
    return 0;
  }
  return Math.round(unitPriceInCents * quantity);
}

/**
 * Adds multiple monetary amounts together.
 */
export function addMoney(...amounts: MoneyInCents[]): MoneyInCents {
  return amounts.reduce((acc, curr) => acc + curr, 0);
}

/**
 * Subtracts subtrahend from minuend. Can return negative if budget is exceeded.
 */
export function subtractMoney(minuend: MoneyInCents, subtrahend: MoneyInCents): MoneyInCents {
  return minuend - subtrahend;
}

/**
 * Calculates percentage used with safe division by zero protection.
 * Returns 0 if total is 0 or negative.
 */
export function calculatePercentage(part: MoneyInCents, total: MoneyInCents): number {
  if (total <= 0) {
    return 0;
  }
  return Number(((part / total) * 100).toFixed(2));
}

/**
 * Formats integer cents into Brazilian Real currency string.
 * Example: 2490 -> "R$ 24,90"
 *
 * @param cents Monetary value in cents
 * @param locale Optional locale ('pt-BR' or 'en'). Default is 'pt-BR'
 */
export function formatMoneyBRL(cents: MoneyInCents, locale: string = 'pt-BR'): string {
  const formatted = formatMoney(cents, locale === 'en' ? 'en-US' : locale, 'BRL');
  return formatted.replace(/-?R\$(?=\d)/, (symbol) => symbol.replace('R$', 'R$ '));
}

/**
 * Parses user input string (e.g. "24,90", "24.90", "R$ 1.200,00", "1200") into integer cents.
 */
export function parseMoneyInput(input: string): MoneyInCents {
  if (!input || typeof input !== 'string') {
    return 0;
  }
  let clean = input.trim().replace(/^R\$\s?/, '').trim();
  if (!clean) return 0;

  if (clean.includes(',') && clean.includes('.')) {
    // e.g. "1.200,00" or "1,200.00"
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      // Brazilian: 1.200,50
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,200.50
      clean = clean.replace(/,/g, '');
    }
  } else if (clean.includes(',')) {
    // "24,90"
    clean = clean.replace(',', '.');
  }

  const parsed = parseFloat(clean);
  if (isNaN(parsed) || parsed < 0) {
    return 0;
  }
  return Math.round(parsed * 100);
}

/** Formats cents for the calculator-style inputs used throughout the app. */
export function formatCentsInput(cents: MoneyInCents): string {
  const safeCents = Math.max(0, Math.trunc(cents));
  return `${Math.floor(safeCents / 100)},${String(safeCents % 100).padStart(2, '0')}`;
}

/** Extracts digits from calculator-style input, where each digit fills the cent value from right to left. */
export function parseCentsInput(input: string): MoneyInCents {
  const digits = input.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return Number(digits) || 0;
}
