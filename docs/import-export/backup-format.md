# Backup Format & Merge Strategy

Each export contains the product catalog, categories, every purchase item and,
since schema v4, markets, shopping lists and price records. Importing the same
JSON restores products, purchases, the price history by market and the lists.

| Version | Adds |
|---|---|
| 1 | Categories, products, purchases (BRL only) |
| 2 | `currencyCode` per purchase |
| 3 | Exchange conversion snapshot per purchase, `defaultCurrency` |
| 4 | `markets`, `shoppingLists`, `priceRecords`; purchase links (`marketId`, `shoppingListId`, `latitude`, `longitude`, item `isUnplanned`); product `measureUnit`, `packageSize`, `packageUnit`, `ipcaCategoryId`; category `ipcaCategoryId` |

Not exported, because they are re-downloaded or belong to one device:
- the IPCA cache (`inflation_index`, `ipca_categories`);
- the market lookup queue;
- market corrections;
- the cart in progress;
- `app_settings` (radius, consent, Home position, IPCA region).

## 1. JSON Backup Specification
The backup file uses standard JSON with mandatory version tracking:

```json
{
  "schemaVersion": 4,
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
      "measureUnit": "un",
      "packageSize": 5,
      "packageUnit": "kg",
      "ipcaCategoryId": "7172",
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
      "shoppingListId": "list-uuid-1",
      "marketId": "market-uuid-1",
      "latitude": -30.0331,
      "longitude": -51.23,
      "createdAt": "2026-08-26T19:02:00Z",
      "items": [
        {
          "id": "item-uuid-1",
          "purchaseId": "550e8400-e29b-41d4-a716-446655440001",
          "productId": "prod-uuid-1",
          "quantity": 1,
          "unitPriceInCents": 2490,
          "totalInCents": 2490,
          "isUnplanned": false
        }
      ]
    }
  ],
  "markets": [
    {
      "id": "market-uuid-1",
      "name": "Minimercado do prédio",
      "latitude": -30.0331,
      "longitude": -51.23,
      "osmId": null,
      "createdAt": "2026-08-26T19:02:00Z",
      "updatedAt": "2026-08-26T19:02:00Z"
    }
  ],
  "shoppingLists": [
    {
      "id": "list-uuid-1",
      "name": "Mês",
      "status": "completed",
      "baseListId": null,
      "timesUsed": 1,
      "lastUsedAt": "2026-08-26T19:02:00Z",
      "createdAt": "2026-08-20T10:00:00Z",
      "updatedAt": "2026-08-26T19:02:00Z",
      "items": [
        { "id": "list-item-uuid-1", "listId": "list-uuid-1", "productId": "prod-uuid-1", "quantity": 1, "position": 0, "createdAt": "2026-08-20T10:00:00Z" }
      ]
    }
  ],
  "priceRecords": [
    {
      "id": "item-uuid-1",
      "productId": "prod-uuid-1",
      "marketId": "market-uuid-1",
      "purchaseId": "550e8400-e29b-41d4-a716-446655440001",
      "source": "purchase",
      "unitPriceInMinorUnits": 2490,
      "currencyCode": "BRL",
      "quantity": 1,
      "measureUnit": "un",
      "packageSize": 5,
      "packageUnit": "kg",
      "normalizedPriceInMinorUnits": 498,
      "normalizedUnit": "kg",
      "promotionFlag": null,
      "priceCondition": null,
      "recordedOn": "2026-08-26",
      "createdAt": "2026-08-26T19:02:00Z"
    }
  ]
}
```

## 2. Idempotent Merge Workflow
1. **Validation**
   - Checks `schemaVersion <= 4` and the structure of the arrays. Version 1 purchases are normalized to `BRL`.
   - The v4 sections are optional and validated when present (`MarketDataValidator`):
     - ids and names are required;
     - prices must be integer minor units, with a `YYYY-MM-DD` date and a supported currency;
     - list quantities must be positive.
   - Unknown optional values fall back to safe defaults: list status `draft`, promotion flag `null`, measure unit `un`.
2. **Duplicate Detection**: Existing Purchase UUIDs are skipped without duplicating records.
3. **Categories and products** match by id, then by normalized name (products by name + category).
4. **Markets** match by id, then by OpenStreetMap element (`osmId`). They **never match by name**: two branches of the same chain are different markets. Imported purchases and prices point to the resolved local market, and a market that cannot be resolved becomes `null`.
5. **Shopping lists** match by id. A list the device already has keeps its local version.
   - New lists get their products remapped; repeated or unknown products are dropped.
   - A list that was in use on the other device (`shopping`) is imported as `draft`.
6. **Price records** are idempotent by id and remapped to local products and markets. Records of unknown products are dropped.
   - A purchase price record reuses the purchase item id, so for every imported purchase the records missing from the backup are derived from its items, exactly like the migration 007 backfill. This covers v1–v3 backups.
   - Importing the same data again, or a v4 backup after its v3 version, never duplicates prices.
7. **Local Cycle Reassignment**: Imported purchases are assigned to local billing cycles based on the local wallet configuration.
8. **Product Price Updates**: Latest paid price and date are updated if the imported record is more recent.
9. **Atomic Transaction**
   - Everything is committed in a single transaction, markets before the purchases that point to them.
   - Cached price models are invalidated afterwards when prices were imported.

The import preview also shows new markets, lists and price records when the backup has any.
