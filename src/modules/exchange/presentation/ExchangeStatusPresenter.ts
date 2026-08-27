import { ExchangeConversionStatus, ExchangeUnavailableReason } from '../../../core/exchange/ExchangeRate';

export type ExchangeStatusTranslationKey =
  | 'conversionUnavailableOffline'
  | 'conversionUnavailableUnsupportedPair'
  | 'conversionUnavailable';

/** Presentation policy only: turns domain status into a localized message key. */
export function presentExchangeStatus(
  status: ExchangeConversionStatus | undefined,
  reason: ExchangeUnavailableReason | null | undefined,
): ExchangeStatusTranslationKey | null {
  if (status !== 'unavailable') return null;
  if (reason === 'offline') return 'conversionUnavailableOffline';
  if (reason === 'unsupported_pair') return 'conversionUnavailableUnsupportedPair';
  return 'conversionUnavailable';
}
