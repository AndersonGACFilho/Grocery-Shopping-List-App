import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Product, ShoppingList } from '../../../../core/domain/entities';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { PurchaseStackParamList } from '../../../../app/navigation/types';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppQuantityStepper } from '../../../../shared/components/AppQuantityStepper';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { SwipeableRow } from '../../../../shared/components/SwipeableRow';
import { offerUndo } from '../../../../shared/presentation/undo';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { theme } from '../../../../shared/theme/theme';
import { findUncategorizedCategory } from '../../../categories/application/CategoryUseCases';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { matchesPurchaseCatalogSearch } from '../../../purchases/application/PurchaseCatalogSearch';
import { ListTotalsByProximity, ShoppingListItemInput } from '../../application/ShoppingListUseCases';
import { MarketTotalsCard } from '../components/MarketTotalsCard';
import { BestMarketLine } from '../../../markets/presentation/components/BestMarketLine';
import { useComparisonArea } from '../../../markets/presentation/hooks/useComparisonArea';
import { useMarketNames } from '../../../markets/presentation/hooks/useMarketNames';
import { useProductPriceInsights } from '../../../markets/presentation/hooks/useProductPriceInsights';
import { useStartShoppingWithList } from '../hooks/useStartShoppingWithList';

const MAX_SEARCH_RESULTS = 8;
const NO_TOTALS: ListTotalsByProximity = { nearby: [], elsewhere: [] };

const itemsOf = (list: ShoppingList): ShoppingListItemInput[] =>
  [...list.items].sort((a, b) => a.position - b.position).map(({ productId, quantity }) => ({ productId, quantity }));

export const ShoppingListEditorScreen: React.FC = () => {
  const { t } = useTranslation(['lists', 'common']);
  const services = useAppServices();
  const { currency } = useCurrency();
  const { params } = useRoute<RouteProp<PurchaseStackParamList, 'ShoppingListEditor'>>();
  const navigation = useNavigation();
  const { products, loadProducts, createProduct } = useProductsStore();
  const { categories, loadCategories } = useCategoriesStore();
  const startShopping = useStartShoppingWithList();
  const { names: marketNames } = useMarketNames();
  const area = useComparisonArea();
  const showSnackbar = useSnackbarStore((state) => state.show);

  const [list, setList] = useState<ShoppingList | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<ShoppingListItemInput[]>([]);
  const [query, setQuery] = useState('');
  const [totals, setTotals] = useState<ListTotalsByProximity>(NO_TOTALS);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    void services.shoppingLists.getList.execute(params.listId).then((loaded) => {
      if (!active) return;
      setList(loaded);
      setName(loaded?.name ?? '');
      setItems(loaded ? itemsOf(loaded) : []);
    }).catch((err: unknown) => active && setError(err instanceof Error ? err.message : String(err)));
    if (products.length === 0) void loadProducts(services);
    if (categories.length === 0) void loadCategories(services);
    return () => {
      active = false;
    };
  }, [categories.length, loadCategories, loadProducts, params.listId, products.length, services]));

  useEffect(() => {
    if (list) navigation.setOptions({ title: list.name });
  }, [list, navigation]);

  useEffect(() => {
    let active = true;
    if (items.length === 0) {
      setTotals(NO_TOTALS);
      return undefined;
    }
    if (!area) return undefined;
    void services.shoppingLists.compareListAcrossMarkets.execute(items, currency, area)
      .then((result) => active && setTotals(result))
      .catch(() => active && setTotals(NO_TOTALS));
    return () => {
      active = false;
    };
  }, [area, currency, items, services]);

  const insights = useProductPriceInsights({ productIds: items.map((item) => item.productId), marketId: null, currency });

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const inList = useMemo(() => new Set(items.map((item) => item.productId)), [items]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const results = normalizedQuery
    ? products.filter((product) => !inList.has(product.id) && matchesPurchaseCatalogSearch(product.name, undefined, normalizedQuery)).slice(0, MAX_SEARCH_RESULTS)
    : [];
  const hasExactMatch = products.some((product) => product.name.trim().toLocaleLowerCase() === normalizedQuery);

  const save = (next: ShoppingListItemInput[]) => {
    setItems(next);
    void services.shoppingLists.updateList.execute({ id: params.listId, items: next })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  };

  /** Saves a changed name; resolves false when it could not be saved. */
  const persistName = async (): Promise<boolean> => {
    if (!list || !name.trim() || name.trim() === list.name) return true;
    try {
      setList(await services.shoppingLists.updateList.execute({ id: list.id, name }));
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const saveName = () => {
    void persistName();
  };

  // Leaving by the header or the system back button keeps a typed name too.
  const persistNameRef = useRef(persistName);
  persistNameRef.current = persistName;
  const isDiscardingRef = useRef(false);
  useEffect(() => navigation.addListener('beforeRemove', () => {
    if (!isDiscardingRef.current) void persistNameRef.current();
  }), [navigation]);

  /** Items are saved as they change: this keeps the name and goes back to the lists. */
  const saveAndClose = async () => {
    if (!(await persistName())) return;
    showSnackbar({ text: t('saved', { name: name.trim() || list?.name || '' }) });
    navigation.goBack();
  };

  const discard = async () => {
    isDiscardingRef.current = true;
    try {
      await services.shoppingLists.deleteList.execute(params.listId);
      navigation.goBack();
    } catch (err: unknown) {
      isDiscardingRef.current = false;
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const add = (product: Product) => {
    save([...items, { productId: product.id, quantity: 1 }]);
    setQuery('');
  };

  const createAndAdd = async () => {
    const categoryId = findUncategorizedCategory(categories)?.id ?? categories[0]?.id;
    if (!categoryId) return;
    add(await createProduct(services, { name: query.trim(), categoryId }));
  };

  const changeQuantity = (productId: string, quantity: number) => {
    const safe = Math.min(999, Math.max(0.001, Math.round(quantity * 1000) / 1000));
    save(items.map((item) => (item.productId === productId ? { ...item, quantity: safe } : item)));
  };

  const remove = (index: number) => {
    const removed = items[index];
    if (!removed) return;
    const next = items.filter((_, position) => position !== index);
    save(next);
    offerUndo(
      t('itemRemoved', { name: productsById.get(removed.productId)?.name ?? '' }),
      t('actions.undo', { ns: 'common' }),
      () => save([...next.slice(0, index), removed, ...next.slice(index)]),
    );
  };

  if (!list) {
    return (
      <View style={styles.centered}>
        {error ? <EmptyStateView message={error} /> : <ActivityIndicator color={theme.colors.primary} />}
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <AppInput label={t('nameLabel')} value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} maxLength={80} />

      <AppInput
        label={t('addProduct')}
        placeholder={t('searchProducts')}
        value={query}
        onChangeText={setQuery}
        clearable
        clearAccessibilityLabel={t('actions.clearSearch', { ns: 'common' })}
      />
      {normalizedQuery.length > 0 && (
        <View style={styles.results}>
          {results.map((product) => (
            <Pressable key={product.id} onPress={() => add(product)} accessibilityRole="button" style={styles.result}>
              <Text style={styles.resultText}>{product.name}</Text>
              <Text style={styles.resultAdd}>+</Text>
            </Pressable>
          ))}
          {!hasExactMatch && (
            <Pressable onPress={() => void createAndAdd()} accessibilityRole="button" style={styles.result}>
              <Text style={styles.resultCreate}>{t('createProduct', { name: query.trim() })}</Text>
            </Pressable>
          )}
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {items.length === 0 ? (
        <EmptyStateView message={t('noItems')} description={t('noItemsHint')} />
      ) : (
        <View style={styles.items}>
          {items.map((item, index) => (
            <SwipeableRow key={item.productId} onRemove={() => remove(index)} removeLabel={t('actions.remove', { ns: 'common' })}>
              <View style={styles.item}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{productsById.get(item.productId)?.name ?? '—'}</Text>
                  <BestMarketLine insight={insights.get(item.productId) ?? null} marketNames={marketNames} currency={currency} />
                </View>
                <AppQuantityStepper
                  value={item.quantity}
                  minimum={0.001}
                  onDecrement={() => changeQuantity(item.productId, item.quantity - 1)}
                  onIncrement={() => changeQuantity(item.productId, item.quantity + 1)}
                  onChangeValue={(value) => changeQuantity(item.productId, value)}
                />
              </View>
            </SwipeableRow>
          ))}
        </View>
      )}

      {items.length > 0 && (
        <>
          <MarketTotalsCard
            totals={totals}
            area={area}
            marketNames={marketNames}
            currency={currency}
            onStartAt={(marketId) => void startShopping(list.id, marketId)}
          />
          <AppButton title={t('startShopping')} onPress={() => void startShopping(list.id)} style={styles.start} />
        </>
      )}

      <View style={styles.actions}>
        {params.isNew && (
          <AppButton title={t('discardList')} variant="ghost" onPress={() => void discard()} style={styles.action} />
        )}
        <AppButton title={t('saveList')} variant="secondary" onPress={() => void saveAndClose()} style={styles.action} />
      </View>
    </ScrollView>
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
  results: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  result: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  resultText: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    ...theme.typography.body,
  },
  resultAdd: {
    color: theme.colors.primary,
    ...theme.typography.h3,
  },
  resultCreate: {
    color: theme.colors.primaryDark,
    ...theme.typography.bodyBold,
  },
  error: {
    color: theme.colors.danger,
    ...theme.typography.caption,
  },
  items: {
    gap: theme.spacing.sm,
  },
  item: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    minHeight: 56,
    padding: theme.spacing.sm,
    paddingLeft: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  itemInfo: {
    flexShrink: 1,
    flexBasis: 140,
    flexGrow: 1,
    gap: 2,
  },
  itemName: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  start: {
    minHeight: 48,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
  },
});
