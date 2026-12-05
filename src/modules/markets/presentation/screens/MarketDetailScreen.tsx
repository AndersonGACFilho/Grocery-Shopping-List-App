import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { Market } from '../../../../core/domain/entities';
import { formatMoney } from '../../../../core/money/Money';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { NameInputModal } from '../../../../shared/components/NameInputModal';
import { theme } from '../../../../shared/theme/theme';
import { formatDistance } from '../../../../shared/utils/formatDistance';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { MarketPrices } from '../../application/PriceInsightUseCases';
import { useComparisonArea } from '../hooks/useComparisonArea';

export const MarketDetailScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['markets', 'common']);
  const services = useAppServices();
  const { currency } = useCurrency();
  const navigation = useNavigation<NativeStackNavigationProp<ProductsStackParamList>>();
  const { params } = useRoute<RouteProp<ProductsStackParamList, 'MarketDetail'>>();
  const { products, loadProducts } = useProductsStore();
  const [market, setMarket] = useState<Market | null>(null);
  const area = useComparisonArea();
  const [marketPrices, setMarketPrices] = useState<MarketPrices | null>(null);
  const [query, setQuery] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (area) {
      void Promise.all([services.markets.getMarkets.execute(), services.markets.getMarketPrices.execute(params.marketId, currency, area)])
        .then(([markets, loaded]) => {
          if (!active) return;
          setMarket(markets.find((summary) => summary.market.id === params.marketId)?.market ?? null);
          setMarketPrices(loaded);
        })
        .catch(() => undefined);
    }
    if (products.length === 0) void loadProducts(services);
    return () => {
      active = false;
    };
  }, [area, currency, loadProducts, params.marketId, products.length, services]));

  useEffect(() => {
    if (market) navigation.setOptions({ title: market.name });
  }, [market, navigation]);

  const names = new Map(products.map((product) => [product.id, product.name]));
  const search = query.trim().toLocaleLowerCase();
  const visible = (marketPrices?.prices ?? [])
    .map((price) => ({ price, name: names.get(price.productId) ?? '' }))
    .filter(({ name }) => name && (!search || name.toLocaleLowerCase().includes(search)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const money = (value: number) => formatMoney(value, i18n.language, currency);

  const rename = async (name: string) => {
    const renamed = await services.markets.renameMarket.execute(params.marketId, name);
    setMarket(renamed);
    setIsRenaming(false);
  };

  const remove = async () => {
    await services.markets.deleteMarket.execute(params.marketId);
    setIsDeleting(false);
    navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={visible}
        keyExtractor={({ price }) => price.productId}
        contentContainerStyle={styles.content}
        ListHeaderComponent={(
          <View style={styles.header}>
            <View style={styles.actions}>
              <AppButton title={t('detail.rename')} variant="secondary" size="sm" onPress={() => setIsRenaming(true)} style={styles.action} />
              <AppButton title={t('detail.delete')} variant="ghost" size="sm" onPress={() => setIsDeleting(true)} style={styles.action} />
            </View>
            {marketPrices && !marketPrices.nearby && marketPrices.distanceMeters !== null && (
              <Text style={styles.notice}>{t('proximity.outsideArea', { distance: formatDistance(marketPrices.distanceMeters, i18n.language) })}</Text>
            )}
            <AppInput value={query} onChangeText={setQuery} placeholder={t('detail.searchPlaceholder')} clearable />
          </View>
        )}
        ListEmptyComponent={<EmptyStateView message={t('detail.empty')} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item: { price, name } }) => (
          <View style={styles.row}>
            <View style={styles.titleRow}>
              <Text style={styles.name}>{name}</Text>
              {price.isBestPrice && <AppBadge label={t('detail.bestPrice')} variant="success" />}
              {price.lastHere?.promotionFlag === true && <AppBadge label={t('promotion.chip')} variant="accent" />}
            </View>
            {price.lastHere && (
              <Text style={styles.detail}>
                {t('detail.lastHere', { price: money(price.lastHere.unitPriceInMinorUnits), date: LocalDate.parse(price.lastHere.recordedOn).formatDisplay(i18n.language) })}
              </Text>
            )}
            {price.shelfPriceInMinorUnits !== null && (
              <View style={styles.titleRow}>
                <Text style={styles.detail}>{t('detail.expected', { price: money(price.shelfPriceInMinorUnits) })}</Text>
                {price.prediction?.estimated && <AppBadge label={t('detail.estimated')} variant="neutral" />}
              </View>
            )}
          </View>
        )}
      />
      <NameInputModal
        visible={isRenaming}
        title={t('detail.renameTitle')}
        label={t('sheet.nameLabel')}
        initialName={market?.name ?? ''}
        submitLabel={t('actions.save', { ns: 'common' })}
        onClose={() => setIsRenaming(false)}
        onSubmit={rename}
      />
      <AppModal
        visible={isDeleting}
        title={t('detail.deleteConfirm', { name: market?.name ?? '' })}
        onClose={() => setIsDeleting(false)}
        footer={(
          <View style={styles.actions}>
            <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={() => setIsDeleting(false)} style={styles.action} />
            <AppButton title={t('actions.delete', { ns: 'common' })} variant="danger" onPress={() => void remove()} style={styles.action} />
          </View>
        )}
      >
        <Text style={styles.detail}>{t('detail.deleteHint')}</Text>
      </AppModal>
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
  },
  header: {
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 120,
    minHeight: 48,
  },
  separator: {
    height: theme.spacing.sm,
  },
  row: {
    gap: theme.spacing.xs,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  name: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  detail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  notice: {
    padding: theme.spacing.sm,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceMuted,
    color: theme.colors.textPrimary,
    ...theme.typography.caption,
  },
});
