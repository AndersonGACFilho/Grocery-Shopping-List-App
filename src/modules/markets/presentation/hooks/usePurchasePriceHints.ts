import { useCallback, useEffect, useState } from 'react';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { CurrencyCode } from '../../../../core/money/Money';
import { ProductPriceInsight, TripPriceCheck, TripPriceInput } from '../../application/PriceInsightUseCases';

/** Typed prices are checked once typing pauses. */
const CHECK_DELAY_MS = 400;

export interface PurchasePriceHints {
  /** Product id → check of the price typed in the cart. */
  readonly checks: ReadonlyMap<string, TripPriceCheck>;
  /** Product id → last prices, reference and best market. */
  readonly insights: ReadonlyMap<string, ProductPriceInsight>;
  /** Recomputes after a price was recorded or a promotion answered. */
  readonly refresh: () => void;
}

export function usePurchasePriceHints(input: {
  readonly cartItems: ReadonlyArray<TripPriceInput>;
  readonly productIds: ReadonlyArray<string>;
  readonly marketId: string | null;
  readonly currency: CurrencyCode;
}): PurchasePriceHints {
  const services = useAppServices();
  const { cartItems, productIds, marketId, currency } = input;
  const [checks, setChecks] = useState<ReadonlyMap<string, TripPriceCheck>>(new Map());
  const [insights, setInsights] = useState<ReadonlyMap<string, ProductPriceInsight>>(new Map());
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const productKey = productIds.join('|');

  useEffect(() => {
    let active = true;
    const ids = productKey ? productKey.split('|') : [];
    if (ids.length === 0) {
      setInsights(new Map());
      return undefined;
    }
    void services.markets.getProductPriceInsights.execute({ productIds: ids, marketId, currency })
      .then((result) => active && setInsights(result))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currency, marketId, productKey, services, version]);

  useEffect(() => {
    let active = true;
    if (cartItems.length === 0) {
      setChecks(new Map());
      return undefined;
    }
    const timer = setTimeout(() => {
      void services.markets.checkTripPrices.execute({ marketId, currency, items: cartItems })
        .then((result) => active && setChecks(result))
        .catch(() => undefined);
    }, CHECK_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cartItems, currency, marketId, services, version]);

  return { checks, insights, refresh };
}
