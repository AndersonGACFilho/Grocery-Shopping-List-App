import {
  ExchangeConversion,
  ExchangeProviderError,
  ExchangeRateProvider,
  ExchangeRateRepository,
  ExchangeResolution,
  ExchangeUnavailableReason,
} from '../../../core/exchange/ExchangeRate';
import { CurrencyCode, Money, SUPPORTED_CURRENCIES, convertMoney } from '../../../core/money/Money';
import { LocalDate } from '../../../core/date/LocalDate';

function wasFetchedToday(fetchedAt: string, now: Date): boolean {
  const fetchedDate = new Date(fetchedAt);
  if (Number.isNaN(fetchedDate.getTime())) return false;
  return LocalDate.fromDate(fetchedDate).toString() === LocalDate.fromDate(now).toString();
}

const KNOWN_REASONS: ReadonlySet<string> = new Set<ExchangeUnavailableReason>([
  'offline', 'provider_unavailable', 'unsupported_pair', 'rate_unavailable', 'invalid_response', 'unknown',
]);

function reasonFromError(error: unknown): ExchangeUnavailableReason {
  if (error instanceof ExchangeProviderError) return error.reason;
  // Legacy providers signal the reason through the error message.
  if (error instanceof Error && KNOWN_REASONS.has(error.message)) {
    return error.message as ExchangeUnavailableReason;
  }
  return 'provider_unavailable';
}

/** Remote-first resolver. It never throws exchange-only failures. */
export class ResolveExchangeRateUseCase {
  constructor(
    private readonly provider: ExchangeRateProvider,
    private readonly repository: ExchangeRateRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeResolution> {
    if (sourceCurrency === targetCurrency) return { status: 'resolved', snapshot: null, reason: null };
    try {
      const remote = await this.provider.getRate(sourceCurrency, targetCurrency);
      await this.repository.save(remote);
      return { status: 'resolved', snapshot: remote, reason: null };
    } catch (error) {
      const cached = await this.repository.getLatest(sourceCurrency, targetCurrency).catch(() => null);
      if (cached && wasFetchedToday(cached.fetchedAt, this.now())) {
        return { status: 'resolved', snapshot: { ...cached, source: 'cache' }, reason: null };
      }
      return { status: 'unavailable', snapshot: null, reason: reasonFromError(error) };
    }
  }

  async resolveFromCache(sourceCurrency: CurrencyCode, targetCurrency: CurrencyCode): Promise<ExchangeResolution> {
    if (sourceCurrency === targetCurrency) return { status: 'resolved', snapshot: null, reason: null };
    const cached = await this.repository.getLatest(sourceCurrency, targetCurrency).catch(() => null);
    if (cached && wasFetchedToday(cached.fetchedAt, this.now())) {
      return { status: 'resolved', snapshot: { ...cached, source: 'cache' }, reason: null };
    }
    return { status: 'unavailable', snapshot: null, reason: 'rate_unavailable' };
  }

  /** Refreshes every directed currency pair without making exchange failures block the app. */
  async refreshAll(currencies: readonly CurrencyCode[] = SUPPORTED_CURRENCIES): Promise<void> {
    const sources = currencies.filter((currency, index) => currencies.indexOf(currency) === index);
    if (this.provider.getRates) {
      await Promise.all(sources.map(async (sourceCurrency) => {
        const targets = sources.filter((targetCurrency) => targetCurrency !== sourceCurrency);
        try {
          const snapshots = await this.provider.getRates!(sourceCurrency, targets);
          await Promise.all(snapshots.map((snapshot) => this.repository.save(snapshot)));
        } catch {
          // A single unavailable base currency must not prevent the remaining bases from refreshing.
        }
      }));
      return;
    }

    await Promise.all(sources.flatMap((sourceCurrency) =>
      sources
        .filter((targetCurrency) => targetCurrency !== sourceCurrency)
        .map((targetCurrency) => this.execute(sourceCurrency, targetCurrency)),
    ));
  }
}

/** Owns financial conversion only; no IO or formatting. */
export class CurrencyConverter {
  convert(original: Money, targetCurrency: CurrencyCode, resolution: ExchangeResolution): ExchangeConversion {
    if (original.currency === targetCurrency) {
      return { original, converted: { ...original }, status: 'not_required', unavailableReason: null, snapshot: null };
    }
    if (resolution.status !== 'resolved' || !resolution.snapshot) {
      return { original, converted: null, status: 'unavailable', unavailableReason: resolution.reason ?? 'unknown', snapshot: null };
    }
    try {
      return {
        original,
        converted: convertMoney(original, targetCurrency, resolution.snapshot.rate),
        status: 'converted',
        unavailableReason: null,
        snapshot: resolution.snapshot,
      };
    } catch {
      return { original, converted: null, status: 'unavailable', unavailableReason: 'invalid_response', snapshot: null };
    }
  }
}
