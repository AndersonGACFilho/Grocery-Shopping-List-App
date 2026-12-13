import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';

export interface MarketNames {
  readonly names: ReadonlyMap<string, string>;
  readonly reload: () => void;
}

/** Market id → name, reloaded whenever the screen gains focus. */
export function useMarketNames(): MarketNames {
  const services = useAppServices();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());

  const reload = useCallback(() => {
    void services.markets.getMarkets.execute()
      .then((markets) => setNames(new Map(markets.map(({ market }) => [market.id, market.name]))))
      .catch(() => undefined);
  }, [services]);

  useFocusEffect(reload);
  return { names, reload };
}
