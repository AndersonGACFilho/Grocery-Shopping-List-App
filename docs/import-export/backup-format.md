# Backup Format & Merge Strategy

Each export contains the product catalog, categories, and every purchase item.
Purchase items are the immutable price history for each product, so importing the
same JSON restores both products and their complete price history.

## 1. JSON Backup Specification
The backup file uses standard JSON with mandatory version tracking:

```json
{
  "schemaVersion": 2,
  "exportedAt": "2026-08-26T18:00:00Z",
  "sourceInstanceId": "device-550e8400-e29b-41d4-a716-446655440000",
  "applicationVersion": "1.0.0",
  "categories": [
    {
      "id": "cat-uuid-1",
      "name": "Mercearia",
      "createdAt": "2026-08-10T00:00:00Z",
      "updatedAt": "2026-08-10T00:00:00Z"
    }
  ],
  "products": [
    {
      "id": "prod-uuid-1",
      "name": "Arroz 5kg",
      "categoryId": "cat-uuid-1",
      "lastPriceInCents": 2490,
      "lastPurchaseDate": "2026-08-26",
      "createdAt": "2026-08-10T00:00:00Z",
      "updatedAt": "2026-08-26T00:00:00Z"
    }
  ],
  "purchases": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "cycleId": "cycle_2026-08-10_2026-09-09",
      "purchaseDate": "2026-08-26",
      "purchaseTime": "19:02:00",
      "sourceInstanceId": "device-550e8400-e29b-41d4-a716-446655440000",
      "totalInCents": 2490,
      "currencyCode": "BRL",
      "createdAt": "2026-08-26T19:02:00Z",
      "items": [
        {
          "id": "item-uuid-1",
          "purchaseId": "550e8400-e29b-41d4-a716-446655440001",
          "productId": "prod-uuid-1",
          "quantity": 1,
          "unitPriceInCents": 2490,
          "totalInCents": 2490
        }
      ]
    }
  ]
}
```

## 2. Idempotent Merge Workflow
1. **Validation**: Checks `schemaVersion <= 2` and structure of arrays. Version 1 purchases are normalized to `BRL`.
2. **Duplicate Detection**: Existing Purchase UUIDs are skipped without duplicating records.
3. **Local Cycle Reassignment**: Imported purchases are assigned to local billing cycles based on the local wallet configuration.
4. **Product Price Updates**: Latest paid price and date are updated if the imported record is more recent.
5. **Atomic Transaction**: Committed in a single transaction.
