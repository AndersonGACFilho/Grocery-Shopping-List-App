import React, { useCallback, useEffect, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { theme } from '../../../../shared/theme/theme';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { MarketPriceHistory } from '../../application/PriceInsightUseCases';
import { useMarketNames } from '../hooks/useMarketNames';

/** One product's prices grouped by market (purchases and shelf checks). */
export const ProductPriceHistoryScreen: React.FC = () => {
  const { t, i18n } = useTranslation('markets');
  const services = useAppServices();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<ProductsStackParamList, 'ProductPriceHistory'>>();
  const product = useProductsStore((state) => state.products.find((candidate) => candidate.id === params.productId));
  const { names } = useMarketNames();
  const [history, setHistory] = useState<ReadonlyArray<MarketPriceHistory>>([]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void services.markets.getProductMarketPriceHistory.execute(params.productId)
      .then((groups) => active && setHistory(groups))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [params.productId, services]));

  useEffect(() => {
    if (product) navigation.setOptions({ title: product.name });
  }, [navigation, product]);

  const sections = history.map((group) => ({
    key: group.marketId ?? 'none',
    title: group.marketId ? names.get(group.marketId) ?? t('unknownMarket') : t('history.noMarket'),
    data: [...group.records],
  }));

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(record) => record.id}
      ListEmptyComponent={<EmptyStateView message={t('history.empty')} />}
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item: record }) => (
        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.date}>{LocalDate.parse(record.recordedOn).formatDisplay(i18n.language)}</Text>
            <View style={styles.badges}>
              {record.source === 'purchase' && <Text style={styles.detail}>{t('history.quantity', { quantity: record.quantity })}</Text>}
              {record.source === 'shelf_check' && <AppBadge label={t('history.shelfCheck')} variant="neutral" />}
              {record.promotionFlag === true && <AppBadge label={t('promotion.chip')} variant="accent" />}
              {record.priceCondition && <AppBadge label={t(`history.condition.${record.priceCondition}`)} variant="warning" />}
            </View>
          </View>
          <MoneyText cents={record.unitPriceInMinorUnits} currency={record.currencyCode} variant="spent" />
        </View>
      )}
    />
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
  section: {
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    minHeight: 48,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  info: {
    flexShrink: 1,
    gap: theme.spacing.xs,
  },
  date: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  detail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
