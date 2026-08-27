import { Category, Product, PurchaseWithItems } from '../entities';
import { BackupData, ImportPreviewSummary } from './BackupTypes';
import { detectDuplicatePurchases } from '../DuplicatePurchaseDetector';
import { resolveBillingCycleDates, generateCycleId } from '../CycleResolver';
import { LocalDate } from '../../date/LocalDate';
import { addMoney, CurrencyCode } from '../../money/Money';

export interface EntityMergePlan {
  readonly categoriesToInsert: ReadonlyArray<Category>;
  readonly productsToInsert: ReadonlyArray<Product>;
  readonly updatedProducts: ReadonlyArray<Product>;
  readonly purchasesToInsert: ReadonlyArray<PurchaseWithItems>;
  readonly duplicatePurchaseIds: ReadonlyArray<string>;
  readonly affectedCycleIds: ReadonlyArray<string>;
  readonly preview: ImportPreviewSummary;
}

/**
 * Plans an idempotent merge of incoming backup data into the local database.
 *
 * Rules:
 * 1. Purchase UUID is the authoritative identifier. Duplicate UUIDs are ignored.
 * 2. Categories match by ID first, then by exact name match.
 * 3. Products match by ID first, then by exact name + category match.
 * 4. User text is NEVER modified or translated.
 * 5. Incoming purchases are assigned to local billing cycles based on localCycleStartDay and purchaseDate.
 * 6. Product lastPrice and lastPurchaseDate are updated if the imported purchase is more recent than existing local records.
 */
export function buildImportMergePlan(
  backup: BackupData,
  existingCategories: ReadonlyArray<Category>,
  existingProducts: ReadonlyArray<Product>,
  existingPurchaseUuids: ReadonlySet<string>,
  localCycleStartDay: number
): EntityMergePlan {
  // Step 1: Detect duplicate purchases
  const { duplicates, unique } = detectDuplicatePurchases(
    existingPurchaseUuids,
    backup.purchases
  );

  const duplicatePurchaseIds = duplicates.map((d) => d.id);

  // Step 2: Resolve Categories
  const localCategoryById = new Map<string, Category>(existingCategories.map((c) => [c.id, c]));
  const localCategoryByName = new Map<string, Category>(
    existingCategories.map((c) => [c.name.trim().toLowerCase(), c])
  );

  const categoryIdMapping = new Map<string, string>(); // backupCatId -> resolvedLocalCatId
  const categoriesToInsert: Category[] = [];

  for (const incomingCat of backup.categories) {
    if (localCategoryById.has(incomingCat.id)) {
      categoryIdMapping.set(incomingCat.id, incomingCat.id);
    } else {
      const matchByName = localCategoryByName.get(incomingCat.name.trim().toLowerCase());
      if (matchByName) {
        categoryIdMapping.set(incomingCat.id, matchByName.id);
      } else {
        // New category
        categoriesToInsert.push(incomingCat);
        categoryIdMapping.set(incomingCat.id, incomingCat.id);
        localCategoryByName.set(incomingCat.name.trim().toLowerCase(), incomingCat);
      }
    }
  }

  // Step 3: Resolve Products
  const localProductById = new Map<string, Product>(existingProducts.map((p) => [p.id, p]));
  const localProductByNameAndCat = new Map<string, Product>(
    existingProducts.map((p) => [`${p.name.trim().toLowerCase()}::${p.categoryId}`, p])
  );

  const productIdMapping = new Map<string, string>(); // backupProdId -> resolvedLocalProdId
  const productsToInsert: Product[] = [];
  const allWorkingProducts = new Map<string, Product>(localProductById);

  for (const incomingProd of backup.products) {
    const resolvedCatId = categoryIdMapping.get(incomingProd.categoryId) || incomingProd.categoryId;

    if (localProductById.has(incomingProd.id)) {
      productIdMapping.set(incomingProd.id, incomingProd.id);
    } else {
      const nameCatKey = `${incomingProd.name.trim().toLowerCase()}::${resolvedCatId}`;
      const match = localProductByNameAndCat.get(nameCatKey);
      if (match) {
        productIdMapping.set(incomingProd.id, match.id);
      } else {
        // New product
        const newProd: Product = {
          ...incomingProd,
          categoryId: resolvedCatId,
        };
        productsToInsert.push(newProd);
        productIdMapping.set(incomingProd.id, newProd.id);
        allWorkingProducts.set(newProd.id, newProd);
      }
    }
  }

  // Step 4: Resolve Purchases & Reassign to Local Billing Cycles
  const purchasesToInsert: PurchaseWithItems[] = [];
  const affectedCycleIds = new Set<string>();

  // Map to track product latest price updates from unique incoming purchases
  const productPriceUpdates = new Map<
    string,
    { lastPriceInCents: number; lastPurchaseDate: string; currencyCode: CurrencyCode }
  >();

  for (const incomingPurchase of unique) {
    const purchaseDate = LocalDate.parse(incomingPurchase.purchaseDate);
    const { startDate, endDate } = resolveBillingCycleDates(purchaseDate, localCycleStartDay);
    const localCycleId = generateCycleId(startDate, endDate);
    affectedCycleIds.add(localCycleId);

    // Remap items to resolved local product IDs
    const remappedItems = incomingPurchase.items.map((item) => {
      const resolvedProdId = productIdMapping.get(item.productId) || item.productId;

      // Check for price updates
      const currentUpdate = productPriceUpdates.get(resolvedProdId);
      if (!currentUpdate || incomingPurchase.purchaseDate >= currentUpdate.lastPurchaseDate) {
        productPriceUpdates.set(resolvedProdId, {
          lastPriceInCents: item.unitPriceInCents,
          lastPurchaseDate: incomingPurchase.purchaseDate,
          currencyCode: incomingPurchase.currencyCode ?? 'BRL',
        });
      }

      return {
        ...item,
        productId: resolvedProdId,
      };
    });

    purchasesToInsert.push({
      ...incomingPurchase,
      cycleId: localCycleId,
      items: remappedItems,
    });
  }

  // Step 5: Check which products need updated last prices
  const updatedProducts: Product[] = [];
  for (const [prodId, update] of productPriceUpdates.entries()) {
    const existing = allWorkingProducts.get(prodId);
    if (existing) {
      if (!existing.lastPurchaseDate || update.lastPurchaseDate >= existing.lastPurchaseDate) {
        updatedProducts.push({
          ...existing,
          lastPriceInCents: update.lastPriceInCents,
          lastPurchaseDate: update.lastPurchaseDate,
          lastPriceCurrencyCode: update.currencyCode,
        });
      }
    }
  }

  // Calculate preview summary metrics
  const uniqueDates = unique.map((p) => p.purchaseDate).sort();
  const earliestDate = uniqueDates.length > 0 ? uniqueDates[0]! : null;
  const latestDate = uniqueDates.length > 0 ? uniqueDates[uniqueDates.length - 1]! : null;
  const totalValueInCents = addMoney(...unique.map((p) => p.totalInCents));
  const currencyTotals = new Map<CurrencyCode, number>();
  unique.forEach((purchase) => {
    const currency = (purchase.currencyCode ?? 'BRL') as CurrencyCode;
    currencyTotals.set(currency, (currencyTotals.get(currency) ?? 0) + purchase.totalInCents);
  });

  const preview: ImportPreviewSummary = {
    totalPurchasesInBackup: backup.purchases.length,
    uniquePurchasesToImport: unique.length,
    duplicatePurchasesIgnored: duplicates.length,
    totalProductsInBackup: backup.products.length,
    newProductsCount: productsToInsert.length,
    newCategoriesCount: categoriesToInsert.length,
    dateRange: { earliestDate, latestDate },
    totalValueInCents,
    currencyTotals: [...currencyTotals.entries()].map(([currencyCode, totalValueInCents]) => ({ currencyCode, totalValueInCents })),
  };

  return {
    categoriesToInsert,
    productsToInsert,
    updatedProducts,
    purchasesToInsert,
    duplicatePurchaseIds,
    affectedCycleIds: Array.from(affectedCycleIds),
    preview,
  };
}
