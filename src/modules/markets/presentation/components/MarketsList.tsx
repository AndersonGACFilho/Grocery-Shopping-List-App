import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { CurrencyCode } from '../../../../core/money/Money';
import { PRICING_CONFIG } from '../../../../core/pricing/pricingConfig';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { theme } from '../../../../shared/theme/theme';
import { formatDistance } from '../../../../shared/utils/formatDistance';
import { MarketLevel, MarketOverview, MarketsOverview } from '../../application/PriceInsightUseCases';
import { describeComparisonArea } from '../comparisonAreaText';
import { useComparisonArea } from '../hooks/useComparisonArea';
import { describeComparison, marginPercent, VerdictTone } from '../priceVerdict';

const TONE_COLORS: Record<VerdictTone, string> = {
  good: theme.colors.primaryDark,
  bad: theme.colors.danger,
  neutral: theme.colors.textSecondary,
};

export interface MarketsListProps {
  readonly currency: CurrencyCode;
  readonly header?: React.ReactElement;
}

/**
 * Nearby markets with their price level against the cheapest nearby one, then
 * "Other places" (outside the comparison radius), which are never ranked.
 * This screen never reads the location itself.
 */
export const MarketsList: React.FC<MarketsListProps> = ({ currency, header }) => {
  const { t, i18n } = useTranslation('markets');
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<ProductsStackParamList>>();
  const area = useComparisonArea();
  const [overview, setOverview] = useState<MarketsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!area) return;
    setError(null);
    void services.markets.getMarketsOverview.execute(currency, area)
      .then(setOverview)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, [area, currency, services]);

  useFocusEffect(load);

  const markets = overview ? [...overview.nearby, ...overview.elsewhere] : null;
  const names = new Map((markets ?? []).map(({ market }) => [market.id, market.name]));

  const levelLine = (level: MarketLevel | undefined) => {
    if (!level) return null;
    if (!level.comparable) {
      return (
        <View style={styles.level}>
          <Text style={styles.detail}>{t('list.notComparable')}</Text>
          <Text style={styles.hint}>{t('list.notComparableHint', { count: level.linkingProducts, minimum: PRICING_CONFIG.cpd.minLinkingProducts })}</Text>
        </View>
      );
    }
    if (level.isCheapest) return <AppBadge label={t('list.cheapest')} variant="success" />;
    if (!level.versusCheapest) return null;
    const { label, tone } = describeComparison(level.versusCheapest, t);
    return (
      <Text style={[styles.detail, { color: TONE_COLORS[tone] }]}>
        {t('list.versus', { market: names.get(level.versusCheapest.marketB) ?? t('unknownMarket'), verdict: label, margin: marginPercent(level.versusCheapest) })}
      </Text>
    );
  };

  if (markets === null && !error) {
    return <ActivityIndicator style={styles.loading} color={theme.colors.primary} />;
  }
  if (error && !markets) {
    return (
      <EmptyStateView
        message={t('list.loadError')}
        description={error}
        action={<AppButton title={t('retry', { ns: 'lists' })} variant="secondary" onPress={load} />}
      />
    );
  }

  // Empty sections are left out so the empty state still shows.
  const sections = [
    { key: 'nearby', data: [...(overview?.nearby ?? [])] },
    { key: 'elsewhere', data: [...(overview?.elsewhere ?? [])] },
  ].filter((section) => section.data.length > 0);

  const renderMarket = ({ market, visitCount, lastVisit, distanceMeters, level }: MarketOverview) => {
    const details = [
      t('list.visits', { count: visitCount }),
      lastVisit ? t('list.lastVisit', { date: LocalDate.parse(lastVisit).formatDisplay(i18n.language) }) : null,
      distanceMeters !== null ? t('list.distance', { distance: formatDistance(distanceMeters, i18n.language) }) : null,
    ].filter((part): part is string => part !== null);
    return (
      <Pressable
        onPress={() => navigation.navigate('MarketDetail', { marketId: market.id })}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <Text style={styles.name}>{market.name}</Text>
        <Text style={styles.detail}>{details.join(' · ')}</Text>
        {levelLine(level ?? undefined)}
      </Pressable>
    );
  };

  return (
    <SectionList
      sections={sections}
      keyExtractor={({ market }) => market.id}
      contentContainerStyle={styles.content}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={(
        <>
          {header}
          {overview && (markets?.length ?? 0) > 1 && (
            <>
              <Text style={styles.note}>{describeComparisonArea(overview.area, t)}</Text>
              <Text style={styles.note}>{t('list.honestNote')}</Text>
            </>
          )}
        </>
      )}
      ListEmptyComponent={<EmptyStateView message={t('list.empty')} description={t('list.emptyHint')} />}
      renderSectionHeader={({ section }) => (section.key === 'elsewhere' ? (
        <View style={styles.sectionHeader}>
          <Text style={styles.section} accessibilityRole="header">{t('proximity.elsewhere')}</Text>
          <Text style={styles.hint}>{t('proximity.elsewhereHint')}</Text>
        </View>
      ) : null)}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item }) => renderMarket(item)}
    />
  );
};

const styles = StyleSheet.create({
  loading: {
    marginTop: theme.spacing.xl,
  },
  content: {
    padding: theme.layout.screenGutter,
    paddingBottom: theme.spacing.xxl * 2,
  },
  note: {
    marginBottom: theme.spacing.sm,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  sectionHeader: {
    gap: 2,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  section: {
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
    textTransform: 'uppercase',
  },
  separator: {
    height: theme.spacing.sm,
  },
  card: {
    gap: theme.spacing.xs,
    minHeight: 48,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  name: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  detail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  level: {
    gap: 2,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
