import {
  PurchaseRepository,
  ProductRepository,
  CycleRepository,
  WalletRepository,
  PlannedPurchaseRepository,
  PriceRecordRepository,
  ShoppingListRepository,
  CartRepository,
  MarketLookupQueueRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';
import { GeoFix, PriceCondition, PriceRecord, PurchaseWithItems, PurchaseItem, Product } from '../../../core/domain/entities';
import { priceRecordFromPurchaseItem } from '../../../core/domain/PriceRecordFactory';
import { AppClock } from '../../../core/date/AppClock';
import { LocalDate } from '../../../core/date/LocalDate';
import { resolveBillingCycleDates, generateCycleId } from '../../../core/domain/CycleResolver';
import { generateUuid } from '../../../core/uuid/uuid';
import { calculateItemTotal, calculatePurchaseTotal } from '../../../core/domain/Calculators';
import { InvalidQuantityError, ProductNotFoundError } from '../../../core/errors/DomainErrors';
import { CurrencyCode, DEFAULT_CURRENCY, MoneyInCents } from '../../../core/money/Money';
import { CurrencyConverter, ResolveExchangeRateUseCase } from '../../exchange/application/ExchangeRateUseCases';

export interface FinalizePurchaseItemDto {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceInCents: MoneyInCents;
  /** Manual promotion flag: null = not informed. */
  readonly promotionFlag?: boolean | null;
  readonly priceCondition?: PriceCondition | null;
  /** Normalized log reference when the price was flagged as a probable promotion and not answered. */
  readonly probablePromotionReferenceLog?: number | null;
}

export interface FinalizePurchaseDto {
  readonly purchaseDate?: string; // YYYY-MM-DD (defaults to clock.today())
  readonly purchaseTime?: string; // HH:MM:SS (defaults to clock.now())
  readonly items: ReadonlyArray<FinalizePurchaseItemDto>;
  readonly sourceInstanceId?: string;
  readonly currencyCode?: CurrencyCode;
  /** List in use; items outside it are recorded as unplanned. */
  readonly shoppingListId?: string | null;
  /** Market confirmed by the user. */
  readonly marketId?: string | null;
  /** Position read during the session, kept to learn market positions. */
  readonly position?: GeoFix | null;
  /** Shop lookup queued during the session; it now belongs to this purchase. */
  readonly lookupId?: string | null;
}

/** Runs after a purchase and its prices are saved (model refresh, market learning...). */
export interface PurchaseFinalizedListener {
  onPurchaseFinalized(event: {
    readonly purchase: PurchaseWithItems;
    readonly priceRecords: ReadonlyArray<PriceRecord>;
    /** Product id → normalized log reference of an unanswered probable promotion. */
    readonly probablePromotions: ReadonlyMap<string, number>;
  }): Promise<void>;
}

/** Optional collaborators for lists, prices and the persistent cart. */
export interface FinalizePurchaseExtensions {
  readonly priceRecordRepository?: PriceRecordRepository;
  readonly shoppingListRepository?: ShoppingListRepository;
  readonly cartRepository?: CartRepository;
  readonly marketLookupRepository?: MarketLookupQueueRepository;
  readonly listener?: PurchaseFinalizedListener;
}

export class FinalizePurchaseUseCase {
  constructor(
    private dbDriver: DatabaseDriver,
    private purchaseRepo: PurchaseRepository,
    private productRepo: ProductRepository,
    private cycleRepo: CycleRepository,
    private walletRepo: WalletRepository,
    private clock: AppClock,
    private readonly resolveExchangeRate?: ResolveExchangeRateUseCase,
    private readonly currencyConverter: CurrencyConverter = new CurrencyConverter(),
    private readonly plannedPurchaseRepository?: PlannedPurchaseRepository,
    private readonly extensions: FinalizePurchaseExtensions = {},
  ) {}

  async execute(dto: FinalizePurchaseDto): Promise<PurchaseWithItems> {
    if (dto.items.length === 0) {
      throw new Error('Cannot finalize purchase with no selected items.');
    }

    for (const item of dto.items) {
      if (item.quantity <= 0) {
        throw new InvalidQuantityError(item.quantity);
      }
    }

    const today = this.clock.today();
    const purchaseLocalDate = dto.purchaseDate ? LocalDate.parse(dto.purchaseDate) : today;
    const now = this.clock.now();
    const purchaseDate = purchaseLocalDate.toString();
    const purchaseTime =
      dto.purchaseTime ??
      `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

    // Get wallet configuration
    let wallet = await this.walletRepo.getWallet();
    if (!wallet) {
      wallet = {
        id: 'default_wallet',
        name: 'Groceries',
        defaultBudgetInCents: 120000,
        cycleStartDay: 10,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      await this.walletRepo.saveWallet(wallet);
    }

    // Resolve Cycle for this purchase date
    const { startDate, endDate } = resolveBillingCycleDates(purchaseLocalDate, wallet.cycleStartDay);
    const cycleId = generateCycleId(startDate, endDate);

    let cycle = await this.cycleRepo.getCycleById(cycleId);
    if (!cycle) {
      cycle = {
        id: cycleId,
        walletId: wallet.id,
        startDate: startDate.toString(),
        endDate: endDate.toString(),
        budgetInCents: wallet.defaultBudgetInCents,
        createdAt: now.toISOString(),
        currencyCode: wallet.currencyCode ?? DEFAULT_CURRENCY,
      };
      await this.cycleRepo.createCycle(cycle);
    }

    const purchaseId = generateUuid();
    const purchaseItems: PurchaseItem[] = [];
    const products = new Map<string, Product>();
    const list = dto.shoppingListId && this.extensions.shoppingListRepository
      ? await this.extensions.shoppingListRepository.getById(dto.shoppingListId)
      : null;
    const listedProducts = list ? new Set(list.items.map((item) => item.productId)) : null;

    // Verify products and calculate item totals
    for (const itemDto of dto.items) {
      const product = await this.productRepo.getProductById(itemDto.productId);
      if (!product) {
        throw new ProductNotFoundError(itemDto.productId);
      }
      products.set(product.id, product);

      const totalInCents = calculateItemTotal(itemDto.quantity, itemDto.unitPriceInCents);

      purchaseItems.push({
        id: generateUuid(),
        purchaseId,
        productId: itemDto.productId,
        quantity: itemDto.quantity,
        unitPriceInCents: itemDto.unitPriceInCents,
        totalInCents,
        ...(listedProducts ? { isUnplanned: !listedProducts.has(itemDto.productId) } : {}),
      });
    }

    const totalInCents = calculatePurchaseTotal(purchaseItems);

    const purchase: PurchaseWithItems = {
      id: purchaseId,
      cycleId,
      purchaseDate,
      purchaseTime,
      sourceInstanceId: dto.sourceInstanceId ?? null,
      totalInCents,
      currencyCode: dto.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY,
      originalCurrency: dto.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY,
      originalTotalInMinorUnits: totalInCents,
      cycleCurrency: cycle.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY,
      convertedTotalInMinorUnits: null,
      exchangeConversionStatus: (dto.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY) === (cycle.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY) ? 'not_required' : 'unavailable',
      exchangeUnavailableReason: (dto.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY) === (cycle.currencyCode ?? wallet.currencyCode ?? DEFAULT_CURRENCY) ? null : 'rate_unavailable',
      exchangeRateSnapshot: null,
      shoppingListId: list?.id ?? null,
      marketId: dto.marketId ?? null,
      latitude: dto.position?.latitude ?? null,
      longitude: dto.position?.longitude ?? null,
      createdAt: now.toISOString(),
      items: purchaseItems,
    };

    const detailsByProduct = new Map(dto.items.map((item) => [item.productId, item]));
    const priceRecords = purchaseItems
      .filter((item) => item.unitPriceInCents > 0)
      .map((item) => priceRecordFromPurchaseItem(purchase, item, products.get(item.productId) ?? null, {
        promotionFlag: detailsByProduct.get(item.productId)?.promotionFlag ?? null,
        priceCondition: detailsByProduct.get(item.productId)?.priceCondition ?? null,
      }));

    // Execute atomic transaction
    await this.dbDriver.transaction(async () => {
      // 1. Save purchase and items
      await this.purchaseRepo.savePurchaseWithItems(purchase);

      // 2. Update product last paid prices and purchase dates
      for (const item of purchase.items) {
        const product = await this.productRepo.getProductById(item.productId);
        if (product) {
          if (!product.lastPurchaseDate || purchaseDate >= product.lastPurchaseDate) {
            await this.productRepo.updateLastPrice(
              item.productId,
              item.unitPriceInCents,
              purchaseDate,
              purchase.currencyCode
            );
          }
        }
      }
      if (this.plannedPurchaseRepository) {
        await this.plannedPurchaseRepository.deleteAll();
      }
      const { priceRecordRepository, shoppingListRepository, cartRepository, marketLookupRepository } = this.extensions;
      if (priceRecordRepository && priceRecords.length > 0) await priceRecordRepository.saveMany(priceRecords);
      if (list && shoppingListRepository) {
        await shoppingListRepository.save({
          ...list,
          status: 'completed',
          timesUsed: list.timesUsed + 1,
          lastUsedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
      }
      const lookup = dto.lookupId && marketLookupRepository ? await marketLookupRepository.getById(dto.lookupId) : null;
      if (lookup && marketLookupRepository) {
        // A market chosen in the store makes the lookup pointless.
        if (purchase.marketId) await marketLookupRepository.delete(lookup.id);
        else await marketLookupRepository.save({ ...lookup, purchaseId: purchase.id });
      }
      if (cartRepository) await cartRepository.clear();
    });

    if (this.extensions.listener && this.extensions.priceRecordRepository) {
      const probablePromotions = new Map<string, number>();
      for (const item of dto.items) {
        if (item.probablePromotionReferenceLog != null && item.promotionFlag == null) probablePromotions.set(item.productId, item.probablePromotionReferenceLog);
      }
      // Follow-ups never undo a saved purchase.
      await this.extensions.listener.onPurchaseFinalized({ purchase, priceRecords, probablePromotions }).catch(() => undefined);
    }

    // Exchange is best-effort and intentionally happens after the original
    // transaction. A network problem can never prevent the purchase itself.
    if (!this.resolveExchangeRate) return purchase;
    const resolution = await this.resolveExchangeRate.execute(
      purchase.originalCurrency ?? DEFAULT_CURRENCY,
      purchase.cycleCurrency ?? DEFAULT_CURRENCY,
    );
    const conversion = this.currencyConverter.convert(
      { minorUnits: purchase.originalTotalInMinorUnits ?? purchase.totalInCents, currency: purchase.originalCurrency ?? DEFAULT_CURRENCY },
      purchase.cycleCurrency ?? DEFAULT_CURRENCY,
      resolution,
    );
    const finalized: PurchaseWithItems = {
      ...purchase,
      convertedTotalInMinorUnits: conversion.converted?.minorUnits ?? null,
      exchangeConversionStatus: conversion.status,
      exchangeUnavailableReason: conversion.unavailableReason,
      exchangeRateSnapshot: conversion.snapshot,
    };
    await this.purchaseRepo.updateExchangeConversion(finalized.id, finalized).catch(() => undefined);
    return finalized;
  }
}
