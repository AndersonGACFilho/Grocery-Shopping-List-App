/** Parses a non-zero decimal quantity entered through the numeric keypad. */
export function normalizeQuantityInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(normalized)) return null;

  const quantity = Number(normalized);
  return Number.isFinite(quantity) && quantity >= 0.001 && quantity <= 999 ? quantity : null;
}

/** Parses a positive decimal typed with a comma or a dot ("1,5", "500"); null when invalid. */
export function parsePositiveDecimal(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** A decimal shown back in an input, with the locale's decimal separator. */
export function formatDecimalInput(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return locale.toLowerCase().startsWith('pt') ? text.replace('.', ',') : text;
}
