/** Small robust-statistics toolkit shared by the pricing modules. */
export const MAD_TO_SIGMA = 1.4826;

export function weightedMean(values: ReadonlyArray<number>, weights: ReadonlyArray<number>): number {
  let sum = 0;
  let total = 0;
  values.forEach((value, index) => {
    const weight = weights[index] ?? 0;
    sum += weight * value;
    total += weight;
  });
  return total > 0 ? sum / total : 0;
}

export function medianOf(values: ReadonlyArray<number>): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] as number : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/** Median absolute deviation scaled to a normal standard deviation. */
export function robustScale(values: ReadonlyArray<number>, center = medianOf(values)): number {
  return MAD_TO_SIGMA * medianOf(values.map((value) => Math.abs(value - center)));
}

/** Huber weight for a standardized residual. */
export function huberWeight(standardizedResidual: number, c: number): number {
  const absolute = Math.abs(standardizedResidual);
  return absolute <= c ? 1 : c / absolute;
}

/** Huber M-estimate of location with a known scale. */
export function huberMean(values: ReadonlyArray<number>, weights: ReadonlyArray<number>, scale: number, c: number, rounds = 5): number {
  let center = medianOf(values);
  if (scale <= 0) return weightedMean(values, weights);
  for (let round = 0; round < rounds; round += 1) {
    const robustWeights = values.map((value, index) => (weights[index] ?? 0) * huberWeight((value - center) / scale, c));
    center = weightedMean(values, robustWeights);
  }
  return center;
}

/** Standard normal cumulative distribution (Abramowitz–Stegun 7.1.26). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** Deterministic PRNG (mulberry32) so bootstraps are reproducible. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inverts a small symmetric positive definite matrix (Gauss–Jordan). */
export function invertMatrix(matrix: ReadonlyArray<ReadonlyArray<number>>): number[][] | null {
  const size = matrix.length;
  const augmented = matrix.map((row, rowIndex) => [...row, ...Array.from({ length: size }, (_, column) => (column === rowIndex ? 1 : 0))]);
  for (let column = 0; column < size; column += 1) {
    let pivotRow = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row]![column]!) > Math.abs(augmented[pivotRow]![column]!)) pivotRow = row;
    }
    const pivot = augmented[pivotRow]![column]!;
    if (Math.abs(pivot) < 1e-14) return null;
    [augmented[column], augmented[pivotRow]] = [augmented[pivotRow]!, augmented[column]!];
    const pivotLine = augmented[column]!;
    for (let index = 0; index < 2 * size; index += 1) pivotLine[index] = pivotLine[index]! / pivot;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const line = augmented[row]!;
      const factor = line[column]!;
      if (factor === 0) continue;
      for (let index = 0; index < 2 * size; index += 1) line[index] = line[index]! - factor * pivotLine[index]!;
    }
  }
  return augmented.map((row) => row.slice(size));
}
