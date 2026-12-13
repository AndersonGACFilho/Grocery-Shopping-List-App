import {
  CycleRepository,
  PurchaseRepository,
  ProductRepository,
  CategoryRepository,
  PriceRecordRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { CycleSummary } from '../../../core/domain/entities';
import { aggregateCycleHistory } from '../../../core/domain/HistoryAggregator';
import { CycleNotFoundError } from '../../../core/errors/DomainErrors';
import { XlsxCycleExporter, XlsxExportResult } from '../../../infrastructure/spreadsheet/XlsxCycleExporter';

export class GetCycleHistoryUseCase {
  constructor(
    private cycleRepo: CycleRepository,
    private purchaseRepo: PurchaseRepository,
    private productRepo: ProductRepository,
    private categoryRepo: CategoryRepository
  ) {}

  async execute(): Promise<CycleSummary[]> {
    const cycles = await this.cycleRepo.getAllCycles();
    const products = await this.productRepo.getAllProducts();
    const categories = await this.categoryRepo.getAllCategories();

    const summaries: CycleSummary[] = [];

    for (const cycle of cycles) {
      const purchases = await this.purchaseRepo.getPurchasesByCycleId(cycle.id);
      const summary = aggregateCycleHistory(cycle, purchases, products, categories);
      summaries.push(summary);
    }

    return summaries;
  }
}

export class GetCycleDetailsUseCase {
  constructor(
    private cycleRepo: CycleRepository,
    private purchaseRepo: PurchaseRepository,
    private productRepo: ProductRepository,
    private categoryRepo: CategoryRepository
  ) {}

  async execute(cycleId: string): Promise<CycleSummary> {
    const cycle = await this.cycleRepo.getCycleById(cycleId);
    if (!cycle) {
      throw new CycleNotFoundError(cycleId);
    }

    const purchases = await this.purchaseRepo.getPurchasesByCycleId(cycleId);
    const products = await this.productRepo.getAllProducts();
    const categories = await this.categoryRepo.getAllCategories();

    return aggregateCycleHistory(cycle, purchases, products, categories);
  }
}

/** Prices recorded by a purchase disappear with it (shelf checks stay). */
export interface PurchasePriceCleanup {
  readonly priceRecordRepository: Pick<PriceRecordRepository, 'deleteByPurchaseId' | 'deleteByPurchaseAndProduct'>;
  readonly invalidator: { invalidate(): void };
}

export class DeletePurchaseUseCase {
  constructor(private purchaseRepo: PurchaseRepository, private readonly prices?: PurchasePriceCleanup) {}

  async execute(purchaseId: string): Promise<void> {
    await this.purchaseRepo.deletePurchase(purchaseId);
    if (this.prices) {
      await this.prices.priceRecordRepository.deleteByPurchaseId(purchaseId);
      this.prices.invalidator.invalidate();
    }
  }
}

export class DeletePurchaseItemUseCase {
  constructor(private purchaseRepo: PurchaseRepository, private readonly prices?: PurchasePriceCleanup) {}

  async execute(purchaseId: string, productId: string): Promise<void> {
    await this.purchaseRepo.deletePurchaseItem(purchaseId, productId);
    if (this.prices) {
      await this.prices.priceRecordRepository.deleteByPurchaseAndProduct(purchaseId, productId);
      this.prices.invalidator.invalidate();
    }
  }
}

export class ExportCycleXlsxUseCase {
  constructor(
    private cycleDetailsUseCase: GetCycleDetailsUseCase,
    private exporter: XlsxCycleExporter
  ) {}

  async execute(cycleId: string, locale: string = 'pt-BR'): Promise<XlsxExportResult> {
    const summary = await this.cycleDetailsUseCase.execute(cycleId);
    return this.exporter.exportCycleToXlsx(summary, locale);
  }
}
