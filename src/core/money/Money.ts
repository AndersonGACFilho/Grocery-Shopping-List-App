/**
 * Money is always persisted and calculated as an integer number of the
 * currency's ISO 4217 minor units. The legacy `MoneyInCents` name remains as
 * a source-compatible alias while SQLite keeps its existing column names.
 */
export type MoneyInMinorUnits = number;
/** @deprecated Use MoneyInMinorUnits. */
export type MoneyInCents = MoneyInMinorUnits;

export type CurrencyCode = 'BRL' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'CAD' | 'AUD';
export const DEFAULT_CURRENCY: CurrencyCode = 'BRL';

export interface CurrencyMetadata {
  readonly name: string;
  readonly symbol: string;
  readonly fractionDigits: 0 | 2;
}

export const CURRENCY_METADATA: Record<CurrencyCode, CurrencyMetadata> = {
  BRL: { name: 'Real brasileiro', symbol: 'R$', fractionDigits: 2 },
  USD: { name: 'Dólar americano', symbol: '$', fractionDigits: 2 },
  EUR: { name: 'Euro', symbol: '€', fractionDigits: 2 },
  GBP: { name: 'Libra esterlina', symbol: '£', fractionDigits: 2 },
  JPY: { name: 'Iene japonês', symbol: '¥', fractionDigits: 0 },
  CAD: { name: 'Dólar canadense', symbol: 'CA$', fractionDigits: 2 },
  AUD: { name: 'Dólar australiano', symbol: 'A$', fractionDigits: 2 },
};

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = Object.keys(CURRENCY_METADATA) as CurrencyCode[];

export interface Money {
  readonly minorUnits: MoneyInMinorUnits;
  readonly currency: CurrencyCode;
}

export type DecimalString = string;

const REGION_CURRENCY: Record<string, CurrencyCode> = {
  BR: 'BRL', US: 'USD', GB: 'GBP', JP: 'JPY', CA: 'CAD', AU: 'AUD',
  DE: 'EUR', ES: 'EUR', FR: 'EUR', IT: 'EUR', PT: 'EUR', NL: 'EUR',
};

export function inferCurrencyFromLocale(locale?: string | null): CurrencyCode {
  const region = locale?.split(/[-_]/)[1]?.toUpperCase();
  return (region && REGION_CURRENCY[region]) || DEFAULT_CURRENCY;
}

export function getCurrencyMetadata(currency: CurrencyCode): CurrencyMetadata {
  return CURRENCY_METADATA[currency];
}

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CURRENCY_METADATA, value);
}

function divisor(currency: CurrencyCode): number {
  return 10 ** getCurrencyMetadata(currency).fractionDigits;
}

/** Single presentation entry point. Screens never own separators or symbols. */
export function formatMoney(
  minorUnits: MoneyInMinorUnits,
  locale: string = 'pt-BR',
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  const safe = Number.isSafeInteger(minorUnits) ? minorUnits : 0;
  try {
    return new Intl.NumberFormat(locale || 'pt-BR', {
      style: 'currency', currency,
      minimumFractionDigits: getCurrencyMetadata(currency).fractionDigits,
      maximumFractionDigits: getCurrencyMetadata(currency).fractionDigits,
    }).format(safe / divisor(currency)).replace(/\u00a0/g, ' ');
  } catch {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: DEFAULT_CURRENCY }).format(safe / divisor(DEFAULT_CURRENCY)).replace(/\u00a0/g, ' ');
  }
}

/** @deprecated Compatibility wrapper for BRL-only callers. */
export function formatMoneyBRL(minorUnits: MoneyInMinorUnits, locale: string = 'pt-BR'): string {
  return formatMoney(minorUnits, locale === 'en' ? 'en-US' : locale, 'BRL').replace(/-?R\$(?=\d)/, (symbol) => `${symbol} `);
}

export function isValidMoneyInMinorUnits(value: unknown): value is MoneyInMinorUnits {
  return typeof value === 'number' && Number.isSafeInteger(value);
}
/** @deprecated Use isValidMoneyInMinorUnits. */
export const isValidMoneyInCents = isValidMoneyInMinorUnits;

export function addMoney(...amounts: MoneyInMinorUnits[]): MoneyInMinorUnits {
  return amounts.reduce((total, amount) => total + amount, 0);
}
export function subtractMoney(minuend: MoneyInMinorUnits, subtrahend: MoneyInMinorUnits): MoneyInMinorUnits {
  return minuend - subtrahend;
}
export function multiplyMoney(unitPrice: MoneyInMinorUnits, quantity: number): MoneyInMinorUnits {
  if (quantity <= 0 || unitPrice <= 0) return 0;
  return Math.round(unitPrice * quantity);
}
/**
 * Rescales an amount by an exact ratio (e.g. price per 500 g → price per kg)
 * with half-up rounding back to integer minor units.
 */
export function scaleMoney(amount: MoneyInMinorUnits, numerator: number, denominator: number): MoneyInMinorUnits {
  if (amount <= 0 || numerator <= 0 || denominator <= 0) return 0;
  return Math.round((amount * numerator) / denominator);
}
export function calculatePercentage(part: MoneyInMinorUnits, total: MoneyInMinorUnits): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 10000) / 100;
}

/** Calculator-style input: every digit fills the minor-unit amount from right to left. */
export function parseCurrencyInput(input: string): MoneyInMinorUnits {
  const digits = input.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const result = Number(digits) || 0;
  return Number.isSafeInteger(result) ? result : 0;
}
/** @deprecated Use parseCurrencyInput. */
export const parseCentsInput = parseCurrencyInput;

/** Accepts pasted locale currency text at the UI boundary; output is always minor units. */
export function parseMoneyInput(input: string, currency: CurrencyCode = DEFAULT_CURRENCY): MoneyInMinorUnits {
  if (!input.trim()) return 0;
  const clean = input.replace(/[^\d.,-]/g, '').replace('-', '');
  if (!clean) return 0;
  const fractionDigits = getCurrencyMetadata(currency).fractionDigits;
  if (fractionDigits === 0) return Number(clean.replace(/\D/g, '')) || 0;
  let normalized = clean;
  if (clean.includes(',') && clean.includes('.')) {
    normalized = clean.lastIndexOf(',') > clean.lastIndexOf('.') ? clean.replace(/\./g, '').replace(',', '.') : clean.replace(/,/g, '');
  } else if (clean.includes(',')) normalized = clean.replace(',', '.');
  const decimal = Number(normalized);
  if (!Number.isFinite(decimal) || decimal < 0) return 0;
  // Bare digits mean whole currency units; formatted fractions remain exact.
  return Math.round(decimal * divisor(currency));
}
/** @deprecated Use parseMoneyInput. */
export function toMoneyInCents(amount: number): MoneyInMinorUnits {
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : 0;
}
/** @deprecated Presentation-only convenience retained for legacy consumers. */
export function fromMoneyInCents(cents: MoneyInMinorUnits): number { return cents / 100; }
export function formatCentsInput(cents: MoneyInMinorUnits): string {
  const safe = Math.max(0, Math.trunc(cents));
  return `${Math.floor(safe / 100)},${String(safe % 100).padStart(2, '0')}`;
}

function parseRate(rate: DecimalString): { coefficient: bigint; scale: bigint } | null {
  if (!/^\d+(?:\.\d+)?$/.test(rate)) return null;
  const [whole, fraction = ''] = rate.split('.');
  if (!whole) return null;
  const coefficient = BigInt(`${whole}${fraction}`);
  return coefficient > 0n ? { coefficient, scale: 10n ** BigInt(fraction.length) } : null;
}

/** Converts exact minor units using a decimal-string rate and half-up rounding. */
export function convertMoney(source: Money, targetCurrency: CurrencyCode, rate: DecimalString): Money {
  if (source.currency === targetCurrency) return { ...source };
  const parsed = parseRate(rate);
  if (!parsed || !Number.isSafeInteger(source.minorUnits)) throw new Error('Invalid exchange rate or money value.');
  const numerator = BigInt(source.minorUnits) * parsed.coefficient * BigInt(divisor(targetCurrency));
  const denominator = BigInt(divisor(source.currency)) * parsed.scale;
  const rounded = (numerator + denominator / 2n) / denominator;
  const minorUnits = Number(rounded);
  if (!Number.isSafeInteger(minorUnits)) throw new Error('Converted amount exceeds safe integer range.');
  return { minorUnits, currency: targetCurrency };
}
