export interface DuplicateDetectionResult<T extends { id: string }> {
  readonly duplicates: ReadonlyArray<T>;
  readonly unique: ReadonlyArray<T>;
}

/**
 * Detects duplicate purchases based on authoritative Purchase UUID.
 *
 * @param existingPurchaseUuids Set of known purchase UUIDs currently stored locally.
 * @param incomingPurchases List of imported or candidate purchases.
 */
export function detectDuplicatePurchases<T extends { id: string }>(
  existingPurchaseUuids: ReadonlySet<string>,
  incomingPurchases: ReadonlyArray<T>
): DuplicateDetectionResult<T> {
  const duplicates: T[] = [];
  const unique: T[] = [];
  const seenInBatch = new Set<string>();

  for (const purchase of incomingPurchases) {
    if (existingPurchaseUuids.has(purchase.id) || seenInBatch.has(purchase.id)) {
      duplicates.push(purchase);
    } else {
      unique.push(purchase);
      seenInBatch.add(purchase.id);
    }
  }

  return { duplicates, unique };
}
