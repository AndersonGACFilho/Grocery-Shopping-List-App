/** Normalizes human-readable catalogue text for accent-insensitive matching. */
const normalize = (value: string): string => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase()
  .trim();

const editDistance = (left: string, right: string): number => {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0] ?? 0;
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const above = previous[column] ?? 0;
      const next = Math.min(above + 1, (previous[column - 1] ?? 0) + 1, diagonal + (left[row - 1] === right[column - 1] ? 0 : 1));
      diagonal = above;
      previous[column] = next;
    }
  }
  return previous[right.length] ?? 0;
};

const toleranceFor = (term: string): number => term.length <= 3 ? 0 : term.length <= 6 ? 1 : 2;

/** Finds catalogue products by name or category, accepting small typing errors. */
export const matchesPurchaseCatalogSearch = (productName: string, categoryName: string | undefined, query: string): boolean => {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return true;
  const candidates = normalize(`${productName} ${categoryName ?? ''}`).split(/\s+/);
  return normalizedQuery.split(/\s+/).every((term) => candidates.some((candidate) => candidate.includes(term) || editDistance(candidate, term) <= toleranceFor(term)));
};
