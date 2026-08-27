/** Parses a non-zero decimal quantity entered through the numeric keypad. */
export function normalizeQuantityInput(value: string): number | null {
  const normalized = value.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;

  const quantity = Number(normalized);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}
