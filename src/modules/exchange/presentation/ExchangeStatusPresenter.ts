import { ExchangeConversionStatus, ExchangeUnavailableReason } from '../../../core/exchange/ExchangeRate';

export type ExchangeStatusTranslationKey =
  | 'conversionPendingOffline'
  | 'conversionPending'
  | 'conversionUnavailableUnsupportedPair';

/**
 * Presentation policy only: turns domain status into a localized message key.
 * Every failure but an unsupported pair is retried later with the quote of
 * the purchase date, so it is shown as pending.
 */
export function presentExchangeStatus(
  status: ExchangeConversionStatus | undefined,
  reason: ExchangeUnavailableReason | null | undefined,
): ExchangeStatusTranslationKey | null {
  if (status !== 'unavailable') return null;
  if (reason === 'unsupported_pair') return 'conversionUnavailableUnsupportedPair';
  if (reason === 'offline') return 'conversionPendingOffline';
  return 'conversionPending';
}
