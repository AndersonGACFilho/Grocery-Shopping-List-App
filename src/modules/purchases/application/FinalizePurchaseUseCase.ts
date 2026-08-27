import {
  PurchaseRepository,
  ProductRepository,
  CycleRepository,
  WalletRepository,
  PlannedPurchaseRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { DatabaseDriver } from '../../../infrastructure/database/driver/DatabaseDriver';
import { PurchaseWithItems, PurchaseItem } from '../../../core/domain/entities';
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
}

export interface FinalizePurchaseDto {
  readonly purchaseDate?: string; // YYYY-MM-DD (defaults to clock.today())
  readonly purchaseTime?: string; // HH:MM:SS (defaults to clock.now())
  readonly items: ReadonlyArray<FinalizePurchaseItemDto>;
  readonly sourceInstanceId?: string;
  readonly currencyCode?: CurrencyCode;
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
      await this.cycleRepo.saveCycle(cycle);
    }

    const purchaseId = generateUuid();
    const purchaseItems: PurchaseItem[] = [];

    // Verify products and calculate item totals
    for (const itemDto of dto.items) {
      const product = await this.productRepo.getProductById(itemDto.productId);
      if (!product) {
        throw new ProductNotFoundError(itemDto.productId);
      }

      const totalInCents = calculateItemTotal(itemDto.quantity, itemDto.unitPriceInCents);

      purchaseItems.push({
        id: generateUuid(),
        purchaseId,
        productId: itemDto.productId,
        quantity: itemDto.quantity,
        unitPriceInCents: itemDto.unitPriceInCents,
        totalInCents,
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
      createdAt: now.toISOString(),
      items: purchaseItems,
    };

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
        await this.plannedPurchaseRepository.deleteByProductIds(purchase.items.map((item) => item.productId));
      }
    });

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
