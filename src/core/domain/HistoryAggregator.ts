import {
  BillingCycle,
  Category,
  Product,
  PurchaseWithItems,
  CycleSummary,
  AggregatedCategorySummary,
  AggregatedProductSummary,
  ProductOccurrence,
} from './entities';
import { calculateCycleTotals } from './Calculators';
import { addMoney } from '../money/Money';

/**
 * Aggregates all purchases inside a cycle into a structured hierarchy:
 * Cycle -> Category -> Product (aggregated) -> Individual Occurrences.
 *
 * Requirements:
 * 1. Category aggregation with category subtotal.
 * 2. If the same product was purchased multiple times, aggregate total quantity and total spent.
 * 3. Preserve individual occurrences (date, time, quantity, unit price, item total) under each aggregated product.
 * 4. Do not invent an artificial average unit price as if it were the actual paid price.
 */
export function aggregateCycleHistory(
  cycle: BillingCycle,
  purchases: ReadonlyArray<PurchaseWithItems>,
  products: ReadonlyArray<Product>,
  categories: ReadonlyArray<Category>
): CycleSummary {
  const productMap = new Map<string, Product>(products.map((p) => [p.id, p]));
  const categoryMap = new Map<string, Category>(categories.map((c) => [c.id, c]));

  const totals = calculateCycleTotals(cycle.budgetInCents, purchases);

  // Group items by categoryId -> productId -> occurrences
  type CategoryGroup = {
    categoryId: string;
    categoryName: string;
    products: Map<
      string,
      {
        productId: string;
        productName: string;
        occurrences: ProductOccurrence[];
      }
    >;
  };

  const categoryGroups = new Map<string, CategoryGroup>();

  for (const purchase of purchases) {
    for (const item of purchase.items) {
      const product = productMap.get(item.productId);
      const productName = product ? product.name : 'Unknown Product';
      const categoryId = product ? product.categoryId : 'uncategorized';
      const category = categoryMap.get(categoryId);
      const categoryName = category ? category.name : 'Outros';

      let catGroup = categoryGroups.get(categoryId);
      if (!catGroup) {
        catGroup = {
          categoryId,
          categoryName,
          products: new Map(),
        };
        categoryGroups.set(categoryId, catGroup);
      }

      let prodGroup = catGroup.products.get(item.productId);
      if (!prodGroup) {
        prodGroup = {
          productId: item.productId,
          productName,
          occurrences: [],
        };
        catGroup.products.set(item.productId, prodGroup);
      }

      prodGroup.occurrences.push({
        purchaseId: purchase.id,
        purchaseDate: purchase.purchaseDate,
        purchaseTime: purchase.purchaseTime,
        quantity: item.quantity,
        unitPriceInCents: item.unitPriceInCents,
        itemTotalInCents: item.totalInCents,
      });
    }
  }

  // Convert map into structured AggregatedCategorySummary array
  const aggregatedCategories: AggregatedCategorySummary[] = Array.from(
    categoryGroups.values()
  ).map((catGroup) => {
    const aggregatedProducts: AggregatedProductSummary[] = Array.from(
      catGroup.products.values()
    ).map((prodGroup) => {
      // Sort occurrences chronologically
      const sortedOccurrences = [...prodGroup.occurrences].sort((a, b) => {
        const dateCompare = a.purchaseDate.localeCompare(b.purchaseDate);
        if (dateCompare !== 0) return dateCompare;
        return a.purchaseTime.localeCompare(b.purchaseTime);
      });

      const totalQuantity = sortedOccurrences.reduce((acc, occ) => acc + occ.quantity, 0);
      const totalSpentInCents = addMoney(...sortedOccurrences.map((occ) => occ.itemTotalInCents));

      return {
        productId: prodGroup.productId,
        productName: prodGroup.productName,
        categoryId: catGroup.categoryId,
        totalQuantity: Number(totalQuantity.toFixed(3)),
        totalSpentInCents,
        occurrences: sortedOccurrences,
      };
    });

    // Sort products alphabetically by name
    aggregatedProducts.sort((a, b) => a.productName.localeCompare(b.productName));

    const totalCategorySpent = addMoney(...aggregatedProducts.map((p) => p.totalSpentInCents));

    return {
      categoryId: catGroup.categoryId,
      categoryName: catGroup.categoryName,
      totalSpentInCents: totalCategorySpent,
      products: aggregatedProducts,
    };
  });

  // Sort categories alphabetically by categoryName
  aggregatedCategories.sort((a, b) => a.categoryName.localeCompare(b.categoryName));

  return {
    cycle,
    totalSpentInCents: totals.totalSpentInCents,
    remainingBudgetInCents: totals.remainingBudgetInCents,
    percentageUsed: totals.percentageUsed,
    isExceeded: totals.isExceeded,
    exceededAmountInCents: totals.exceededAmountInCents,
    purchaseCount: purchases.length,
    categories: aggregatedCategories,
  };
}
