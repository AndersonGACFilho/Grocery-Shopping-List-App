import {
  ExchangeProviderError,
  ExchangeRateSnapshot,
  ExchangeUnavailableReason,
  HistoricalExchangeRateProvider,
  isRetryableExchangeFailure,
} from '../../../core/exchange/ExchangeRate';
import { PurchaseWithItems } from '../../../core/domain/entities';
import { PurchaseRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { CurrencyCode, DEFAULT_CURRENCY } from '../../../core/money/Money';
import { CurrencyConverter } from './ExchangeRateUseCases';

export interface ReconversionResult {
  /** Purchases that received a conversion in this run. */
  readonly converted: number;
  /** Purchases still waiting for a quote after this run. */
  readonly pending: number;
  /** The run stopped early because the device is offline. */
  readonly stoppedOffline: boolean;
}

interface PendingGroup {
  readonly date: string;
  readonly source: CurrencyCode;
  readonly target: CurrencyCode;
  readonly purchases: PurchaseWithItems[];
}

const sourceCurrencyOf = (purchase: PurchaseWithItems): CurrencyCode => purchase.originalCurrency ?? purchase.currencyCode ?? DEFAULT_CURRENCY;
const targetCurrencyOf = (purchase: PurchaseWithItems): CurrencyCode => purchase.cycleCurrency ?? DEFAULT_CURRENCY;

/** A foreign-currency purchase that was never converted and can still be. */
export function isPendingConversion(purchase: PurchaseWithItems): boolean {
  return purchase.exchangeConversionStatus === 'unavailable'
    && !purchase.exchangeRateSnapshot
    && sourceCurrencyOf(purchase) !== targetCurrencyOf(purchase)
    && isRetryableExchangeFailure(purchase.exchangeUnavailableReason);
}

function groupPending(purchases: ReadonlyArray<PurchaseWithItems>): PendingGroup[] {
  const groups = new Map<string, PendingGroup>();
  for (const purchase of purchases) {
    if (!isPendingConversion(purchase)) continue;
    const source = sourceCurrencyOf(purchase);
    const target = targetCurrencyOf(purchase);
    const key = `${purchase.purchaseDate}|${source}|${target}`;
    const group = groups.get(key) ?? { date: purchase.purchaseDate, source, target, purchases: [] };
    group.purchases.push(purchase);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Converts purchases saved while the quote was unavailable, using the quote
 * of the purchase date. The derived queue is every `unavailable` purchase
 * without a snapshot whose failure is worth retrying: no extra table.
 *
 * - One request per (date, source, target), oldest first.
 * - Stops at the first `offline` failure; an `unsupported_pair` answer is
 *   recorded and takes the purchase out of the queue; other failures leave it
 *   untouched for the next run.
 * - Only the converted total and its snapshot are filled: the original
 *   currency and total never change, and an existing snapshot is never redone.
 * - Concurrent calls share the run in progress.
 */
export class ReconvertPendingPurchasesUseCase {
  private running: Promise<ReconversionResult> | null = null;

  constructor(
    private readonly purchaseRepo: PurchaseRepository,
    private readonly provider: HistoricalExchangeRateProvider,
    private readonly converter: CurrencyConverter = new CurrencyConverter(),
  ) {}

  execute(): Promise<ReconversionResult> {
    if (!this.running) {
      this.running = this.run().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async run(): Promise<ReconversionResult> {
    const groups = groupPending(await this.purchaseRepo.getAllPurchases());
    let converted = 0;
    let pending = groups.reduce((total, group) => total + group.purchases.length, 0);
    for (const group of groups) {
      let snapshot: ExchangeRateSnapshot;
      try {
        snapshot = await this.provider.getHistoricalRate(group.source, group.target, group.date);
      } catch (error) {
        const reason: ExchangeUnavailableReason = error instanceof ExchangeProviderError ? error.reason : 'provider_unavailable';
        if (reason === 'offline') return { converted, pending, stoppedOffline: true };
        if (!isRetryableExchangeFailure(reason)) {
          for (const purchase of group.purchases) {
            await this.purchaseRepo.updateExchangeConversion(purchase.id, { ...purchase, exchangeUnavailableReason: reason });
          }
          pending -= group.purchases.length;
        }
        continue;
      }
      for (const purchase of group.purchases) {
        const conversion = this.converter.convert(
          { minorUnits: purchase.originalTotalInMinorUnits ?? purchase.totalInCents, currency: group.source },
          group.target,
          { status: 'resolved', snapshot, reason: null },
        );
        if (conversion.status !== 'converted' || !conversion.converted) continue;
        await this.purchaseRepo.updateExchangeConversion(purchase.id, {
          ...purchase,
          convertedTotalInMinorUnits: conversion.converted.minorUnits,
          exchangeConversionStatus: 'converted',
          exchangeUnavailableReason: null,
          exchangeRateSnapshot: conversion.snapshot,
        });
        converted += 1;
        pending -= 1;
      }
    }
    return { converted, pending, stoppedOffline: false };
  }
}
