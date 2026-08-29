/** Parses a non-zero decimal quantity entered through the numeric keypad. */
export function normalizeQuantityInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(normalized)) return null;

  const quantity = Number(normalized);
  return Number.isFinite(quantity) && quantity >= 0.001 && quantity <= 999 ? quantity : null;
}
