import { useCallback, useEffect, useState } from 'react';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { CurrencyCode } from '../../../../core/money/Money';
import { ProductPriceInsight, TripPriceCheck, TripPriceInput } from '../../application/PriceInsightUseCases';
import { useProductPriceInsights } from './useProductPriceInsights';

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
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const insights = useProductPriceInsights({ productIds, marketId, currency, version });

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
