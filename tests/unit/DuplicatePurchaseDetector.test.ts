import { detectDuplicatePurchases } from '../../src/core/domain/DuplicatePurchaseDetector';

describe('DuplicatePurchaseDetector (Domain Service)', () => {
  it('givenExistingPurchaseUuid_whenImporting_thenPurchaseIsIgnored', () => {
    const existingUuids = new Set(['uuid-a', 'uuid-b']);
    const incoming = [
      { id: 'uuid-b', name: 'Purchase B' },
      { id: 'uuid-c', name: 'Purchase C' },
    ];

    const result = detectDuplicatePurchases(existingUuids, incoming);

    expect(result.duplicates.length).toBe(1);
    expect(result.duplicates[0]!.id).toBe('uuid-b');

    expect(result.unique.length).toBe(1);
    expect(result.unique[0]!.id).toBe('uuid-c');
  });

  it('detects internal duplicates within the same incoming batch', () => {
    const existingUuids = new Set<string>();
    const incoming = [
      { id: 'uuid-x', name: 'First X' },
      { id: 'uuid-x', name: 'Duplicate X' },
      { id: 'uuid-y', name: 'Unique Y' },
    ];

    const result = detectDuplicatePurchases(existingUuids, incoming);

    expect(result.duplicates.length).toBe(1);
    expect(result.duplicates[0]!.name).toBe('Duplicate X');
    expect(result.unique.length).toBe(2);
  });
});
