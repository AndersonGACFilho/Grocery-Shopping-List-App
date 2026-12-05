import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Product, PurchaseWithItems, ShoppingList } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { PurchaseStackParamList } from '../../../../app/navigation/types';
import { AppButton } from '../../../../shared/components/AppButton';
import { NameInputModal } from '../../../../shared/components/NameInputModal';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { theme } from '../../../../shared/theme/theme';
import { usePurchaseDraftStore } from '../../../purchases/presentation/usePurchaseDraftStore';
import { PurchaseRecommendations } from '../../application/ShoppingListUseCases';
import { useOpenListCopy } from '../hooks/useOpenListCopy';
import { useStartShoppingWithList } from '../hooks/useStartShoppingWithList';
import { PurchaseRecommendationsPanel } from './PurchaseRecommendationsPanel';
import { ShoppingListInUseBanner } from './ShoppingListInUseBanner';

export interface PurchaseListSectionProps {
  readonly listInUse: ShoppingList | null;
  readonly recommendations: PurchaseRecommendations | null;
  readonly productsById: ReadonlyMap<string, Product>;
  readonly productsInCart: ReadonlySet<string>;
  readonly onAddProduct: (product: Product) => void;
  /** The list in use or the planned items changed. */
  readonly onChanged: () => void;
}

/** Top of the purchase screen: the list in use, recommendations and "Save as list". */
export const PurchaseListSection: React.FC<PurchaseListSectionProps> = ({
  listInUse,
  recommendations,
  productsById,
  productsInCart,
  onAddProduct,
  onChanged,
}) => {
  const { t, i18n } = useTranslation('lists');
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<PurchaseStackParamList>>();
  const setSession = usePurchaseDraftStore((state) => state.setSession);
  const whenSaved = usePurchaseDraftStore((state) => state.whenSaved);
  const showSnackbar = useSnackbarStore((state) => state.show);
  const startShopping = useStartShoppingWithList();
  const openCopy = useOpenListCopy();
  const [isDismissed, setIsDismissed] = useState(false);
  const [isSavingList, setIsSavingList] = useState(false);

  const useList = async (list: ShoppingList) => {
    await startShopping(list.id);
    onChanged();
  };

  const repeatPurchase = async (purchase: PurchaseWithItems) => {
    const date = LocalDate.parse(purchase.purchaseDate).formatDisplay(i18n.language);
    const list = await services.shoppingLists.createListFromPurchase.execute(purchase.id, t('recommendations.repeatListName', { date }));
    await useList(list);
  };

  const stopUsing = async () => {
    await whenSaved();
    await services.shoppingLists.stopUsingList.execute();
    setSession({ shoppingListId: null });
    onChanged();
  };

  const saveCartAsList = async (name: string) => {
    await whenSaved();
    const list = await services.shoppingLists.saveCartAsList.execute(name);
    setIsSavingList(false);
    showSnackbar({ text: t('listSaved', { name: list.name }) });
  };

  const showRecommendations = !listInUse && recommendations !== null && !isDismissed && productsInCart.size === 0;

  return (
    <View>
      {listInUse && (
        <ShoppingListInUseBanner
          list={listInUse}
          productsInCart={productsInCart}
          onView={() => navigation.navigate('ShoppingListEditor', { listId: listInUse.id })}
          onStop={() => void stopUsing()}
        />
      )}
      {showRecommendations && recommendations && (
        <PurchaseRecommendationsPanel
          recommendations={recommendations}
          productsById={productsById}
          onStartWithoutList={() => setIsDismissed(true)}
          onUseList={(list) => void useList(list)}
          onUseAsBase={(list) => void openCopy(list)}
          onRepeatPurchase={(purchase) => void repeatPurchase(purchase)}
          onAddProduct={onAddProduct}
          onSeeAllLists={() => navigation.navigate('ShoppingLists')}
        />
      )}
      {productsInCart.size > 0 && (
        <AppButton title={t('saveCartAsList')} variant="ghost" size="sm" onPress={() => setIsSavingList(true)} style={styles.saveButton} />
      )}
      <NameInputModal
        visible={isSavingList}
        title={t('saveCartTitle')}
        label={t('nameLabel')}
        placeholder={t('namePlaceholder')}
        submitLabel={t('create')}
        onClose={() => setIsSavingList(false)}
        onSubmit={saveCartAsList}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  saveButton: {
    alignSelf: 'flex-start',
    minHeight: 48,
    marginBottom: theme.spacing.sm,
  },
});
