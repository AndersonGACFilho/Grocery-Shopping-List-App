import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ShoppingList } from '../../../../core/domain/entities';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { PurchaseStackParamList } from '../../../../app/navigation/types';

/** "Use as a base": copies the list and opens the copy for editing. */
export function useOpenListCopy(): (list: ShoppingList) => Promise<void> {
  const { t } = useTranslation('lists');
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<PurchaseStackParamList>>();

  return async (list) => {
    const copy = await services.shoppingLists.duplicateList.execute(list.id, t('copyName', { name: list.name }));
    navigation.navigate('ShoppingListEditor', { listId: copy.id, isNew: true });
  };
}
