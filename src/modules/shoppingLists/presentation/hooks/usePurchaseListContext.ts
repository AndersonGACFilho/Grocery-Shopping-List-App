import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ShoppingList } from '../../../../core/domain/entities';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { PurchaseRecommendations } from '../../application/ShoppingListUseCases';

export interface PurchaseListContext {
  /** The list attached to the purchase in progress. */
  readonly listInUse: ShoppingList | null;
  /** Offered while the cart is empty and no list is in use. */
  readonly recommendations: PurchaseRecommendations | null;
  readonly reload: () => void;
}

export function usePurchaseListContext(shoppingListId: string | null, isCartEmpty: boolean): PurchaseListContext {
  const services = useAppServices();
  const [listInUse, setListInUse] = useState<ShoppingList | null>(null);
  const [recommendations, setRecommendations] = useState<PurchaseRecommendations | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useFocusEffect(reload);

  useEffect(() => {
    let active = true;
    if (shoppingListId) {
      void services.shoppingLists.getList.execute(shoppingListId).then((list) => active && setListInUse(list)).catch(() => undefined);
    } else {
      setListInUse(null);
    }
    if (!shoppingListId && isCartEmpty) {
      void services.shoppingLists.getRecommendations.execute().then((result) => active && setRecommendations(result)).catch(() => undefined);
    } else {
      setRecommendations(null);
    }
    return () => {
      active = false;
    };
  }, [isCartEmpty, services, shoppingListId, version]);

  return { listInUse, recommendations, reload };
}
