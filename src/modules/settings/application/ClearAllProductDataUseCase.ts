import { CycleRepository, PlannedPurchaseRepository, ProductRepository, PurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';

/** Removes the catalog and every record that depends on it, preserving wallet settings and categories. */
export class ClearAllProductDataUseCase {
  constructor(
    private readonly productRepository: ProductRepository,
    private readonly purchaseRepository: PurchaseRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly plannedPurchaseRepository: PlannedPurchaseRepository,
  ) {}

  async execute(): Promise<void> {
    const [products, purchases, cycles] = await Promise.all([
      this.productRepository.getAllProducts(),
      this.purchaseRepository.getAllPurchases(),
      this.cycleRepository.getAllCycles(),
    ]);

    // Delete dependants before their parents so this remains safe with foreign keys enabled.
    for (const purchase of purchases) await this.purchaseRepository.deletePurchase(purchase.id);
    await this.plannedPurchaseRepository.deleteAll();
    await this.cycleRepository.deleteCycles(cycles.map((cycle) => cycle.id));
    for (const product of products) await this.productRepository.deleteProduct(product.id);
  }
}
