import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useForegroundTask } from '../../../../shared/hooks/useForegroundTask';

const FIVE_MINUTES_MS = 5 * 60_000;

/** Keeps working through queued shop lookups while the app is open. */
export function useMarketLookupQueue(): void {
  const services = useAppServices();
  useForegroundTask(() => {
    void services.markets.processLookupQueue.execute().catch(() => undefined);
  }, FIVE_MINUTES_MS);
}
