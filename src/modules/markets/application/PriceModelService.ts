import { AppClock } from '../../../core/date/AppClock';
import {
  CategoryRepository,
  InflationIndexRepository,
  PriceRecordRepository,
  ProductRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode } from '../../../core/money/Money';
import { PriceModel, buildPriceModel } from '../../../core/pricing/PriceModel';
import { GetMarketSettingsUseCase } from './MarketSettingsUseCases';

/** Anything that changes prices, products or the deflator tells the cache. */
export interface PriceModelInvalidator {
  invalidate(): void;
}

/** Read side used by insight use cases. */
export interface PriceModelSource {
  get(currency: CurrencyCode): Promise<PriceModel>;
}

/**
 * Loads everything the price model needs and keeps one fitted model per
 * currency until something invalidates it (a few milliseconds to refit).
 */
export class PriceModelService implements PriceModelSource, PriceModelInvalidator {
  private readonly cache = new Map<string, Promise<PriceModel>>();

  constructor(
    private readonly priceRepo: PriceRecordRepository,
    private readonly productRepo: ProductRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly inflationRepo: InflationIndexRepository,
    private readonly getSettings: GetMarketSettingsUseCase,
    private readonly clock: AppClock,
  ) {}

  get(currency: CurrencyCode): Promise<PriceModel> {
    const today = this.clock.today().toString();
    const key = `${currency}|${today}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const built = this.build(currency, today);
    this.cache.set(key, built);
    built.catch(() => this.cache.delete(key));
    return built;
  }

  invalidate(): void {
    this.cache.clear();
  }

  private async build(currency: CurrencyCode, today: string): Promise<PriceModel> {
    const [records, products, categories, ipcaNodes, rates, settings] = await Promise.all([
      this.priceRepo.getAll(),
      this.productRepo.getAllProducts(),
      this.categoryRepo.getAllCategories(),
      this.inflationRepo.getNodes(),
      this.inflationRepo.getRates(),
      this.getSettings.execute(),
    ]);
    return buildPriceModel({ records, products, categories, ipcaNodes, rates, region: settings.ipcaRegion, currency, today });
  }
}
