import React, { useCallback, useEffect, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { ProximityGroups } from '../../../../core/domain/MarketProximity';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { theme } from '../../../../shared/theme/theme';
import { formatDistance } from '../../../../shared/utils/formatDistance';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { MarketPriceHistory } from '../../application/PriceInsightUseCases';
import { BestMarketLine } from '../components/BestMarketLine';
import { useComparisonArea } from '../hooks/useComparisonArea';
import { useMarketNames } from '../hooks/useMarketNames';
import { useProductPriceInsights } from '../hooks/useProductPriceInsights';

/**
 * One product's prices grouped by market (purchases and shelf checks), with
 * the best nearby price. Markets outside the comparison radius come last,
 * under "Other places".
 */
export const ProductPriceHistoryScreen: React.FC = () => {
  const { t, i18n } = useTranslation('markets');
  const services = useAppServices();
  const { currency } = useCurrency();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<ProductsStackParamList, 'ProductPriceHistory'>>();
  const product = useProductsStore((state) => state.products.find((candidate) => candidate.id === params.productId));
  const { names } = useMarketNames();
  const area = useComparisonArea();
  const insight = useProductPriceInsights({ productIds: [params.productId], marketId: null, currency }).get(params.productId) ?? null;
  const [history, setHistory] = useState<ProximityGroups<MarketPriceHistory>>({ nearby: [], elsewhere: [] });

  useFocusEffect(useCallback(() => {
    let active = true;
    if (area) {
      void services.markets.getProductMarketPriceHistory.execute(params.productId, area)
        .then((groups) => active && setHistory(groups))
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [area, params.productId, services]));

  useEffect(() => {
    if (product) navigation.setOptions({ title: product.name });
  }, [navigation, product]);

  const marketTitle = (marketId: string | null) => (marketId ? names.get(marketId) ?? t('unknownMarket') : t('history.noMarket'));
  const sections = [
    ...history.nearby.map((group) => ({ key: group.marketId ?? 'none', title: marketTitle(group.marketId), elsewhereStart: false, data: [...group.records] })),
    ...history.elsewhere.map((group, index) => ({
      key: group.marketId ?? 'none',
      title: `${marketTitle(group.marketId)} · ${t('list.distance', { distance: formatDistance(group.distanceMeters, i18n.language) })}`,
      elsewhereStart: index === 0,
      data: [...group.records],
    })),
  ];

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(record) => record.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={insight?.best ? (
        <View style={styles.best}>
          <Text style={styles.bestTitle}>{t('proximity.bestNearby')}</Text>
          <BestMarketLine insight={insight} marketNames={names} currency={currency} />
        </View>
      ) : null}
      ListEmptyComponent={<EmptyStateView message={t('history.empty')} />}
      renderSectionHeader={({ section }) => (
        <>
          {section.elsewhereStart && (
            <View style={styles.elsewhere}>
              <Text style={styles.elsewhereTitle} accessibilityRole="header">{t('proximity.elsewhere')}</Text>
              <Text style={styles.detail}>{t('proximity.elsewhereHint')}</Text>
            </View>
          )}
          <Text style={styles.section}>{section.title}</Text>
        </>
      )}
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
  best: {
    gap: theme.spacing.xs,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  bestTitle: {
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  elsewhere: {
    gap: 2,
    marginTop: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  elsewhereTitle: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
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
