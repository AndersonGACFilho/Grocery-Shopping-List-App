import { AppClock } from '../../../core/date/AppClock';
import { LocalDate } from '../../../core/date/LocalDate';
import { Category, Product } from '../../../core/domain/entities';
import {
  CategoryRepository,
  InflationIndexRepository,
  ProductRepository,
  SettingsRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { MonthlyRate } from '../../../core/pricing/Deflator';
import {
  IPCA15_TABLE,
  IPCA_TABLE,
  InflationFailureReason,
  InflationIndexProvider,
  InflationProviderError,
  IpcaClassification,
  IpcaRegion,
} from '../../../core/pricing/InflationIndexProvider';
import { IpcaTree } from '../../../core/pricing/IpcaTree';
import { PRICING_CONFIG } from '../../../core/pricing/pricingConfig';
import { MarketSettings } from './MarketSettingsUseCases';
import { PriceModelInvalidator } from './PriceModelService';

const REFRESHED_ON_KEY = 'pricing.ipcaRefreshedOn';

export type InflationRefreshResult =
  | { readonly status: 'updated'; readonly latestMonth: string | null }
  | { readonly status: 'not_due' }
  | { readonly status: 'failed'; readonly reason: InflationFailureReason };

/**
 * IPCA for a month comes out around day 10 of the next one. A refresh is due
 * once the latest such day passed since the last successful download.
 */
export function isInflationRefreshDue(lastRefreshedOn: string | null, today: LocalDate): boolean {
  if (!lastRefreshedOn) return true;
  const day = PRICING_CONFIG.deflator.refreshAfterDay;
  const checkpoint = today.day >= day ? LocalDate.of(today.year, today.month, day) : today.addMonthsWithClamp(-1, day);
  return lastRefreshedOn < checkpoint.toString();
}

/** Nodes the deflator can use: each product's, each category's and the aggregate. */
export function ipcaNodesInUse(tree: IpcaTree, products: ReadonlyArray<Product>, categories: ReadonlyArray<Category>): string[] {
  const ids = [tree.aggregate()?.id, ...products.map((product) => product.ipcaCategoryId), ...categories.map((category) => category.ipcaCategoryId)];
  return [...new Set(ids.filter((id): id is string => tree.get(id) !== null))];
}

interface MarketSettingsSource {
  execute(): Promise<MarketSettings>;
}

/**
 * Downloads the IPCA classification and the monthly variations of the nodes
 * in use (national and, if chosen, regional), plus the latest IPCA-15 for
 * months without IPCA yet. Runs when a month's IPCA is due, when a node in use
 * has no data (a new mapping) or when forced (region change, manual retry).
 * Never blocks: any failure leaves the cache as it was.
 */
export class RefreshInflationIndexUseCase {
  private running: Promise<InflationRefreshResult> | null = null;

  constructor(
    private readonly provider: InflationIndexProvider,
    private readonly inflationRepo: InflationIndexRepository,
    private readonly productRepo: ProductRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly marketSettings: MarketSettingsSource,
    private readonly settingsRepo: SettingsRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  execute(options: { readonly force?: boolean } = {}): Promise<InflationRefreshResult> {
    if (!this.running) {
      this.running = this.run(options.force ?? false).finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async run(force: boolean): Promise<InflationRefreshResult> {
    const [refreshedOn, cachedNodes, cachedRates, products, categories, settings] = await Promise.all([
      this.settingsRepo.get(REFRESHED_ON_KEY),
      this.inflationRepo.getNodes(),
      this.inflationRepo.getRates(),
      this.productRepo.getAllProducts(),
      this.categoryRepo.getAllCategories(),
      this.marketSettings.execute(),
    ]);
    const today = this.clock.today();
    const covered = new Set(cachedRates.filter((rate) => rate.tableId === IPCA_TABLE).map((rate) => rate.categoryId));
    const hasUncoveredNode = ipcaNodesInUse(new IpcaTree(cachedNodes), products, categories).some((id) => !covered.has(id));
    if (!force && cachedNodes.length > 0 && !hasUncoveredNode && !isInflationRefreshDue(refreshedOn, today)) return { status: 'not_due' };

    try {
      const now = this.clock.now().toISOString();
      const ipca = await this.provider.getClassification(IPCA_TABLE);
      await this.inflationRepo.replaceNodes(ipca.nodes, now);
      const categoryIds = ipcaNodesInUse(new IpcaTree(ipca.nodes), products, categories);
      const rates = await this.provider.getMonthlyRates({
        classification: ipca,
        categoryIds,
        region: settings.ipcaRegion,
        months: PRICING_CONFIG.window.months,
      });
      const previews = await this.downloadIpca15(ipca, categoryIds, settings.ipcaRegion);
      await this.inflationRepo.saveRates([...rates, ...previews], now);
      await this.settingsRepo.set(REFRESHED_ON_KEY, today.toString());
      this.invalidator.invalidate();
      const aggregateId = new IpcaTree(ipca.nodes).aggregate()?.id;
      const months = rates.filter((rate) => rate.categoryId === aggregateId).map((rate) => rate.month).sort();
      return { status: 'updated', latestMonth: months[months.length - 1] ?? null };
    } catch (error) {
      if (error instanceof InflationProviderError) return { status: 'failed', reason: error.reason };
      throw error;
    }
  }

  /**
   * IPCA-15 for the same nodes, stored under the IPCA node ids (matched by
   * code, since each table has its own category ids). Optional: a failure
   * here keeps the IPCA just downloaded.
   */
  private async downloadIpca15(ipca: IpcaClassification, ipcaIds: ReadonlyArray<string>, region: string): Promise<MonthlyRate[]> {
    try {
      const preview = await this.provider.getClassification(IPCA15_TABLE);
      const codeByIpcaId = new Map(ipca.nodes.map((node) => [node.id, node.code]));
      const wantedCodes = new Set(ipcaIds.map((id) => codeByIpcaId.get(id)));
      const ipcaIdByCode = new Map(ipca.nodes.map((node) => [node.code, node.id]));
      const ipcaIdByPreviewId = new Map(preview.nodes
        .filter((node) => wantedCodes.has(node.code))
        .map((node) => [node.id, ipcaIdByCode.get(node.code) as string]));
      const rates = await this.provider.getMonthlyRates({
        classification: preview,
        categoryIds: [...ipcaIdByPreviewId.keys()],
        region,
        months: PRICING_CONFIG.deflator.ipca15Months,
      });
      return rates.flatMap((rate) => {
        const categoryId = ipcaIdByPreviewId.get(rate.categoryId);
        return categoryId ? [{ ...rate, categoryId }] : [];
      });
    } catch (error) {
      if (error instanceof InflationProviderError) return [];
      throw error;
    }
  }
}

/** Areas with their own IPCA, for the region picker (needs a connection). */
export class GetIpcaRegionsUseCase {
  constructor(private readonly provider: InflationIndexProvider) {}

  execute(): Promise<IpcaRegion[]> {
    return this.provider.getRegions();
  }
}
