import { PlannedPurchaseItem, Product } from '../../../core/domain/entities';
import { PlannedPurchaseRepository, PurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode, MoneyInCents } from '../../../core/money/Money';

/** Saves an explicit user edit as a durable purchase intention. */
export class SavePlannedPurchaseItemUseCase {
  constructor(private readonly repository: PlannedPurchaseRepository, private readonly now: () => Date) {}
  async execute(input: Omit<PlannedPurchaseItem, 'updatedAt'>): Promise<void> {
    await this.repository.save({ ...input, updatedAt: this.now().toISOString() });
  }
}

/** Removes only the unfinished intention, never the catalogue product. */
export class RemovePlannedPurchaseItemUseCase {
  constructor(private readonly repository: PlannedPurchaseRepository) {}
  execute(productId: string): Promise<void> { return this.repository.deleteByProductId(productId); }
}

/** Loads plans once, keeping SQLite out of presentation state. */
export class GetPlannedPurchaseItemsUseCase {
  constructor(private readonly repository: PlannedPurchaseRepository) {}
  execute(): Promise<PlannedPurchaseItem[]> { return this.repository.getAll(); }
}

export interface RecentPurchaseProduct {
  readonly productId: string;
  readonly suggestedUnitPriceInCents: MoneyInCents | null;
  readonly currencyCode: CurrencyCode | null;
}

/** Derives distinct products from the four latest completed purchases. */
export class GetRecentlyPurchasedProductsUseCase {
  constructor(private readonly purchaseRepository: PurchaseRepository) {}
  async execute(): Promise<ReadonlyArray<RecentPurchaseProduct>> {
    const latestFour = (await this.purchaseRepository.getAllPurchases())
      .sort((a, b) => `${b.purchaseDate}T${b.purchaseTime}`.localeCompare(`${a.purchaseDate}T${a.purchaseTime}`))
      .slice(0, 4);
    const recent = new Map<string, RecentPurchaseProduct>();
    for (const purchase of latestFour) for (const item of purchase.items) {
      if (!recent.has(item.productId)) recent.set(item.productId, {
        productId: item.productId,
        suggestedUnitPriceInCents: item.unitPriceInCents,
        currencyCode: purchase.originalCurrency ?? purchase.currencyCode ?? null,
      });
    }
    return [...recent.values()];
  }
}

export interface PurchaseCatalogItem {
  readonly product: Product;
  readonly planned: PlannedPurchaseItem | null;
  readonly recent: RecentPurchaseProduct | null;
}

export interface PurchaseProductSections {
  readonly selected: ReadonlyArray<PurchaseCatalogItem>;
  readonly planned: ReadonlyArray<PurchaseCatalogItem>;
  readonly recent: ReadonlyArray<PurchaseCatalogItem>;
  readonly others: ReadonlyArray<PurchaseCatalogItem>;
}

/** Applies the one authoritative Selected > Planned > Recent > Other precedence. */
export class BuildPurchaseProductSectionsUseCase {
  execute(input: { readonly products: ReadonlyArray<Product>; readonly selectedProductIds: ReadonlySet<string>; readonly plannedItems: ReadonlyArray<PlannedPurchaseItem>; readonly recentProducts: ReadonlyArray<RecentPurchaseProduct> }): PurchaseProductSections {
    const planned = new Map(input.plannedItems.map((item) => [item.productId, item]));
    const recent = new Map(input.recentProducts.map((item) => [item.productId, item]));
    const recentOrder = new Map(input.recentProducts.map((item, index) => [item.productId, index]));
    const output: { [K in keyof PurchaseProductSections]: PurchaseCatalogItem[] } = { selected: [], planned: [], recent: [], others: [] };
    for (const product of input.products) {
      const item = { product, planned: planned.get(product.id) ?? null, recent: recent.get(product.id) ?? null };
      if (input.selectedProductIds.has(product.id)) output.selected.push(item);
      else if (item.planned) output.planned.push(item);
      else if (item.recent) output.recent.push(item);
      else output.others.push(item);
    }
    output.recent.sort((left, right) => (recentOrder.get(left.product.id) ?? 0) - (recentOrder.get(right.product.id) ?? 0));
    return output;
  }
}
