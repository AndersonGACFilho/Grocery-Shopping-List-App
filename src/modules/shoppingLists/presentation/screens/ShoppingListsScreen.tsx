import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ShoppingList } from '../../../../core/domain/entities';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { PurchaseStackParamList } from '../../../../app/navigation/types';
import { AppButton } from '../../../../shared/components/AppButton';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { NameInputModal } from '../../../../shared/components/NameInputModal';
import { SwipeableRow } from '../../../../shared/components/SwipeableRow';
import { deferWithUndo } from '../../../../shared/presentation/undo';
import { theme } from '../../../../shared/theme/theme';
import { ShoppingListRow } from '../components/ShoppingListRow';
import { useOpenListCopy } from '../hooks/useOpenListCopy';
import { useStartShoppingWithList } from '../hooks/useStartShoppingWithList';
import { useShoppingListsStore } from '../useShoppingListsStore';
import { useMarketNames } from '../../../markets/presentation/hooks/useMarketNames';

export const ShoppingListsScreen: React.FC = () => {
  const { t } = useTranslation(['lists', 'common']);
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<PurchaseStackParamList>>();
  const { lists, isLoading, error, hiddenIds, load, hide, unhide } = useShoppingListsStore();
  const startShopping = useStartShoppingWithList();
  const openCopy = useOpenListCopy();
  const { names: marketNames } = useMarketNames();
  const [isCreating, setIsCreating] = useState(false);

  useFocusEffect(useCallback(() => {
    void load(services);
  }, [load, services]));

  const visible = lists.filter((list) => !hiddenIds.has(list.id));

  const createList = async (name: string) => {
    const list = await services.shoppingLists.createList.execute({ name });
    setIsCreating(false);
    navigation.navigate('ShoppingListEditor', { listId: list.id, isNew: true });
  };

  const remove = (list: ShoppingList) => {
    hide(list.id);
    deferWithUndo(
      t('deleted', { name: list.name }),
      t('actions.undo', { ns: 'common' }),
      () => {
        void services.shoppingLists.deleteList.execute(list.id).finally(() => {
          unhide(list.id);
          void load(services);
        });
      },
      () => unhide(list.id),
    );
  };

  const header = (
    <AppButton title={t('newList')} onPress={() => setIsCreating(true)} style={styles.newButton} />
  );

  let body: React.ReactNode;
  if (isLoading && lists.length === 0) {
    body = <ActivityIndicator style={styles.loading} color={theme.colors.primary} accessibilityLabel={t('labels.loading', { ns: 'common' })} />;
  } else if (error && lists.length === 0) {
    body = (
      <EmptyStateView
        message={t('loadError')}
        description={error}
        action={<AppButton title={t('retry')} variant="secondary" onPress={() => void load(services)} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={visible}
        keyExtractor={(list) => list.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyStateView message={t('empty')} description={t('emptyHint')} />}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <SwipeableRow onRemove={() => remove(item)} removeLabel={t('actions.delete', { ns: 'common' })}>
            <ShoppingListRow
              list={item}
              onOpen={() => navigation.navigate('ShoppingListEditor', { listId: item.id })}
              onUse={() => void startShopping(item.id)}
              onUseAsBase={() => void openCopy(item)}
              marketNames={marketNames}
            />
          </SwipeableRow>
        )}
      />
    );
  }

  return (
    <View style={styles.container}>
      {body}
      <NameInputModal
        visible={isCreating}
        title={t('newListTitle')}
        label={t('nameLabel')}
        placeholder={t('namePlaceholder')}
        submitLabel={t('create')}
        onClose={() => setIsCreating(false)}
        onSubmit={createList}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    padding: theme.layout.screenGutter,
    paddingBottom: theme.spacing.xxl * 2,
    gap: theme.spacing.md,
  },
  newButton: {
    minHeight: 48,
  },
  separator: {
    height: theme.spacing.sm,
  },
  loading: {
    marginTop: theme.spacing.xl,
  },
});
