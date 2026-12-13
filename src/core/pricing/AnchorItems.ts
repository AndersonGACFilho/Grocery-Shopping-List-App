import { PurchaseWithItems } from '../domain/entities';
import { PriceVarianceClass } from '../domain/UnitPrice';
import { PRICING_CONFIG } from './pricingConfig';

/**
 * Anchor items fight selection bias (buying at each store what is cheap
 * there makes every store look cheap). They are the products the user buys
 * most often, packaged ones first because their prices are stable, that do
 * not have a price at the current market this month yet.
 */
export function anchorItems(
  purchases: ReadonlyArray<PurchaseWithItems>,
  varianceClassOf: (productId: string) => PriceVarianceClass,
  alreadyPricedHere: ReadonlySet<string>,
): string[] {
  const counts = new Map<string, number>();
  for (const purchase of purchases) {
    for (const productId of new Set(purchase.items.map((item) => item.productId))) {
      counts.set(productId, (counts.get(productId) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([productId, count]) => count >= 2 && !alreadyPricedHere.has(productId))
    .sort(([a, countA], [b, countB]) => {
      const packagedFirst = Number(varianceClassOf(a) === 'variable') - Number(varianceClassOf(b) === 'variable');
      return packagedFirst || countB - countA || a.localeCompare(b);
    })
    .slice(0, PRICING_CONFIG.anchors.maxItems)
    .map(([productId]) => productId);
}
