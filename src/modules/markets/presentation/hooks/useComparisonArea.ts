import { useEffect, useState } from 'react';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { ComparisonArea, UNRESTRICTED_AREA } from '../../../../core/domain/MarketProximity';
import { usePurchaseDraftStore } from '../../../purchases/presentation/usePurchaseDraftStore';
import { useComparisonAreaStore } from '../useComparisonAreaStore';

/**
 * The markets that may be recommended right now; null while loading. Follows
 * the purchase in progress (its position) and the settings (radius, Home).
 * Never reads the location itself.
 */
export function useComparisonArea(): ComparisonArea | null {
  const services = useAppServices();
  const sessionPosition = usePurchaseDraftStore((state) => state.session.position);
  const revision = useComparisonAreaStore((state) => state.revision);
  const [area, setArea] = useState<ComparisonArea | null>(null);

  useEffect(() => {
    let active = true;
    void services.markets.getComparisonArea.execute({ sessionPosition })
      .then((next) => active && setArea(next))
      .catch(() => active && setArea(UNRESTRICTED_AREA));
    return () => {
      active = false;
    };
  }, [revision, services, sessionPosition]);

  return area;
}
