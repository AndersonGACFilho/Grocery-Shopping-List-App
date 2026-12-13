import { AppClock } from '../../../core/date/AppClock';
import { monthIndex } from '../../../core/date/LocalDate';
import { PriceCondition, PriceRecord } from '../../../core/domain/entities';
import {
  MarketRepository,
  PriceRecordRepository,
  ProductRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { normalizeUnitPrice, unitPriceInputFor } from '../../../core/domain/UnitPrice';
import { InvalidPriceError, MarketNotFoundError, ProductNotFoundError } from '../../../core/errors/DomainErrors';
import { CurrencyCode, MoneyInMinorUnits } from '../../../core/money/Money';
import { confirmPromotion } from '../../../core/pricing/PromotionDetector';
import { PRICING_CONFIG } from '../../../core/pricing/pricingConfig';
import { generateUuid } from '../../../core/uuid/uuid';
import { PurchaseFinalizedListener } from '../../purchases/application/FinalizePurchaseUseCase';
import { LearnMarketLocation } from './MarketUseCases';
import { PriceModelInvalidator } from './PriceModelService';
import { ProbablePromotion, ProbablePromotionStore, PromotionAnswerStore } from './PromotionStores';

export interface RecordShelfPriceDto {
  readonly productId: string;
  readonly marketId: string;
  readonly unitPriceInMinorUnits: MoneyInMinorUnits;
  readonly currencyCode: CurrencyCode;
  readonly promotionFlag?: boolean | null;
  readonly priceCondition?: PriceCondition | null;
}

/** "Note a price without buying": a shelf check that links markets. */
export class RecordShelfPriceUseCase {
  constructor(
    private readonly priceRepo: PriceRecordRepository,
    private readonly productRepo: ProductRepository,
    private readonly marketRepo: MarketRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  async execute(dto: RecordShelfPriceDto): Promise<PriceRecord> {
    if (!(dto.unitPriceInMinorUnits > 0) || !Number.isInteger(dto.unitPriceInMinorUnits)) throw new InvalidPriceError(dto.unitPriceInMinorUnits);
    const product = await this.productRepo.getProductById(dto.productId);
    if (!product) throw new ProductNotFoundError(dto.productId);
    if (!await this.marketRepo.getById(dto.marketId)) throw new MarketNotFoundError(dto.marketId);
    const input = unitPriceInputFor(product, dto.unitPriceInMinorUnits);
    const record: PriceRecord = {
      id: generateUuid(),
      productId: product.id,
      marketId: dto.marketId,
      purchaseId: null,
      source: 'shelf_check',
      unitPriceInMinorUnits: dto.unitPriceInMinorUnits,
      currencyCode: dto.currencyCode,
      quantity: 1,
      measureUnit: input.measureUnit,
      packageSize: input.packageSize,
      packageUnit: input.packageUnit,
      ...normalizeUnitPrice(input),
      promotionFlag: dto.promotionFlag ?? null,
      priceCondition: dto.priceCondition ?? null,
      recordedOn: this.clock.today().toString(),
      createdAt: this.clock.now().toISOString(),
    };
    await this.priceRepo.save(record);
    this.invalidator.invalidate();
    return record;
  }
}

export interface PromotionAnswerDto {
  readonly wasPromotion: boolean;
  /** Score of the price when it was flagged (feeds threshold calibration). */
  readonly score: number | null;
  readonly centeredLogRelative: number | null;
  /** Set when answering about an already recorded price. */
  readonly priceRecordId?: string | null;
}

/** "Was it on sale?": the manual answer always wins over the detector. */
export class AnswerPromotionQuestionUseCase {
  constructor(
    private readonly priceRepo: PriceRecordRepository,
    private readonly answers: PromotionAnswerStore,
    private readonly probable: ProbablePromotionStore,
    private readonly invalidator: PriceModelInvalidator,
  ) {}

  async execute(dto: PromotionAnswerDto): Promise<void> {
    if (dto.score !== null && dto.centeredLogRelative !== null) {
      await this.answers.add({ score: dto.score, centeredLogRelative: dto.centeredLogRelative, wasPromotion: dto.wasPromotion });
    }
    if (dto.priceRecordId) {
      await this.priceRepo.updatePromotionFlag(dto.priceRecordId, dto.wasPromotion);
      const pending = await this.probable.getAll();
      await this.probable.replaceAll(pending.filter((entry) => entry.recordId !== dto.priceRecordId));
      this.invalidator.invalidate();
    }
  }
}

/**
 * V filter for monthly shopping. Low prices flagged as probable promotions
 * wait for the next price of the same product at the same market: back near
 * the reference confirms the promotion, staying low makes it the new regular
 * price, and after 4 months without news it stays unconfirmed.
 */
export class ResolveProbablePromotionsUseCase {
  constructor(
    private readonly priceRepo: PriceRecordRepository,
    private readonly probable: ProbablePromotionStore,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  /** Remembers new probable promotions (unanswered, recorded at a market). */
  async remember(entries: ReadonlyArray<ProbablePromotion>): Promise<void> {
    if (entries.length === 0) return;
    const pending = await this.probable.getAll();
    const ids = new Set(entries.map((entry) => entry.recordId));
    await this.probable.replaceAll([...pending.filter((entry) => !ids.has(entry.recordId)), ...entries]);
  }

  async execute(): Promise<void> {
    const pending = await this.probable.getAll();
    if (pending.length === 0) return;
    const currentMonth = monthIndex(this.clock.today().toString());
    const kept: ProbablePromotion[] = [];
    let changed = false;
    for (const entry of pending) {
      const next = (await this.priceRepo.getByProductId(entry.productId))
        .filter((record) => record.marketId === entry.marketId && record.id !== entry.recordId && record.recordedOn > entry.recordedOn && record.priceCondition === null)
        .sort((a, b) => a.recordedOn.localeCompare(b.recordedOn))[0];
      const outcome = confirmPromotion(entry.lowLogPrice, entry.referenceLogPrice, next ? Math.log(next.normalizedPriceInMinorUnits) : null);
      if (outcome === 'confirmed' || outcome === 'new_regular_price') {
        await this.priceRepo.updatePromotionFlag(entry.recordId, outcome === 'confirmed');
        changed = true;
      } else if (!next && currentMonth - monthIndex(entry.recordedOn) <= PRICING_CONFIG.promotion.vFilterMaxMonths) {
        kept.push(entry);
      }
    }
    if (kept.length !== pending.length) await this.probable.replaceAll(kept);
    if (changed) this.invalidator.invalidate();
  }
}

/**
 * Follow-up after a purchase is saved: resolve older probable promotions with
 * the new prices (V filter), remember the new unanswered ones, learn the
 * market position and refresh the price model.
 */
export class AfterPurchaseFinalizedUseCase implements PurchaseFinalizedListener {
  constructor(
    private readonly probablePromotions: ResolveProbablePromotionsUseCase,
    private readonly learnLocation: LearnMarketLocation,
    private readonly invalidator: PriceModelInvalidator,
  ) {}

  async onPurchaseFinalized(event: Parameters<PurchaseFinalizedListener['onPurchaseFinalized']>[0]): Promise<void> {
    this.invalidator.invalidate();
    await this.probablePromotions.execute();
    const marketId = event.purchase.marketId;
    if (marketId) {
      await this.probablePromotions.remember(event.priceRecords.flatMap((record) => {
        const reference = event.probablePromotions.get(record.productId);
        return reference === undefined || record.promotionFlag !== null
          ? []
          : [{ recordId: record.id, productId: record.productId, marketId, recordedOn: record.recordedOn, lowLogPrice: Math.log(record.normalizedPriceInMinorUnits), referenceLogPrice: reference }];
      }));
      if (event.purchase.latitude != null) await this.learnLocation.execute(marketId);
    }
  }
}
