import { useEffect, useState } from 'react';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { ComparisonArea } from '../../../../core/domain/MarketProximity';
import { useComparisonArea } from '../../../markets/presentation/hooks/useComparisonArea';
import { ListTotalsByProximity, ShoppingListItemInput } from '../../application/ShoppingListUseCases';

export const NO_LIST_TOTALS: ListTotalsByProximity = { nearby: [], elsewhere: [] };

export interface ListMarketTotals {
  readonly totals: ListTotalsByProximity;
  /** Null while the comparison area loads. */
  readonly area: ComparisonArea | null;
  readonly isLoading: boolean;
}

/** Expected total of these items at each market, nearby ones cheapest first. */
export function useListMarketTotals(items: ReadonlyArray<ShoppingListItemInput>): ListMarketTotals {
  const services = useAppServices();
  const { currency } = useCurrency();
  const area = useComparisonArea();
  const [totals, setTotals] = useState<ListTotalsByProximity>(NO_LIST_TOTALS);
  const [isLoading, setIsLoading] = useState(true);
  // Recompute only when the items really change, not on every new array.
  const key = items.map((item) => `${item.productId}:${item.quantity}`).join('|');

  useEffect(() => {
    let active = true;
    if (items.length === 0) {
      setTotals(NO_LIST_TOTALS);
      setIsLoading(false);
      return undefined;
    }
    if (!area) return undefined;
    setIsLoading(true);
    void services.shoppingLists.compareListAcrossMarkets.execute(items, currency, area)
      .then((result) => active && setTotals(result))
      .catch(() => active && setTotals(NO_LIST_TOTALS))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
    // `key` stands for `items`.
  }, [area, currency, key, services]);

  return { totals, area, isLoading };
}
