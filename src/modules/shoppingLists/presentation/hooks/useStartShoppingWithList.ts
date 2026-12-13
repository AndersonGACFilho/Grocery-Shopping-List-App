import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { PurchaseStackParamList } from '../../../../app/navigation/types';
import { usePurchaseDraftStore } from '../../../purchases/presentation/usePurchaseDraftStore';

/** Attaches a list (and optionally a market) to the purchase in progress and opens it. */
export function useStartShoppingWithList(): (listId: string, marketId?: string) => Promise<void> {
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<PurchaseStackParamList>>();
  const setSession = usePurchaseDraftStore((state) => state.setSession);
  const whenSaved = usePurchaseDraftStore((state) => state.whenSaved);

  return async (listId, marketId) => {
    // The use case rewrites the saved session: pending cart writes go first.
    await whenSaved();
    await services.shoppingLists.useListForShopping.execute(listId);
    setSession(marketId ? { shoppingListId: listId, marketId } : { shoppingListId: listId });
    navigation.navigate('PurchaseHome');
  };
}
