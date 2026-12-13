import { useEffect, useState } from 'react';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { CurrencyCode } from '../../../../core/money/Money';
import { ProductPriceInsight } from '../../application/PriceInsightUseCases';
import { useComparisonArea } from './useComparisonArea';

/** Product id → last prices, reference and best nearby market. */
export function useProductPriceInsights(input: {
  readonly productIds: ReadonlyArray<string>;
  /** Market of the purchase in progress, if any. */
  readonly marketId: string | null;
  readonly currency: CurrencyCode;
  /** Change it to reload after a price was recorded. */
  readonly version?: number;
}): ReadonlyMap<string, ProductPriceInsight> {
  const services = useAppServices();
  const area = useComparisonArea();
  const { marketId, currency, version = 0 } = input;
  const [insights, setInsights] = useState<ReadonlyMap<string, ProductPriceInsight>>(new Map());
  const productKey = input.productIds.join('|');

  useEffect(() => {
    let active = true;
    const ids = productKey ? productKey.split('|') : [];
    if (ids.length === 0) {
      setInsights(new Map());
      return undefined;
    }
    // Waits for the area: a far market must never flash as the best price.
    if (!area) return undefined;
    void services.markets.getProductPriceInsights.execute({ productIds: ids, marketId, currency, area })
      .then((result) => active && setInsights(result))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [area, currency, marketId, productKey, services, version]);

  return insights;
}
