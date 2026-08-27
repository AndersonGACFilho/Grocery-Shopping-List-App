import { CurrencyCode, MoneyInMinorUnits } from '../../../core/money/Money';
import { CurrencyConverter, ResolveExchangeRateUseCase } from '../../exchange/application/ExchangeRateUseCases';

export interface DraftPriceToConvert { readonly productId: string; readonly unitPriceInCents: MoneyInMinorUnits; }

/** Converts a draft exclusively from a recent local cache; it never performs HTTP. */
export class ChangePurchaseCurrencyUseCase {
  constructor(private readonly resolver: ResolveExchangeRateUseCase, private readonly converter: CurrencyConverter) {}

  async execute(items: ReadonlyArray<DraftPriceToConvert>, source: CurrencyCode, target: CurrencyCode): Promise<ReadonlyMap<string, MoneyInMinorUnits> | null> {
    if (source === target) return new Map(items.map((item) => [item.productId, item.unitPriceInCents]));
    const resolution = await this.resolver.resolveFromCache(source, target);
    if (resolution.status !== 'resolved') return null;
    const values = new Map<string, MoneyInMinorUnits>();
    for (const item of items) {
      const converted = this.converter.convert({ minorUnits: item.unitPriceInCents, currency: source }, target, resolution);
      if (!converted.converted) return null;
      values.set(item.productId, converted.converted.minorUnits);
    }
    return values;
  }
}
