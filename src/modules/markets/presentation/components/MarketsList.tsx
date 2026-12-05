import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { haversineMeters } from '../../../../core/domain/Geo';
import { CurrencyCode } from '../../../../core/money/Money';
import { PRICING_CONFIG } from '../../../../core/pricing/pricingConfig';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { theme } from '../../../../shared/theme/theme';
import { usePurchaseDraftStore } from '../../../purchases/presentation/usePurchaseDraftStore';
import { MarketLevel } from '../../application/PriceInsightUseCases';
import { MarketSummary } from '../../application/MarketUseCases';
import { describeComparison, marginPercent, VerdictTone } from '../priceVerdict';

const TONE_COLORS: Record<VerdictTone, string> = {
  good: theme.colors.primaryDark,
  bad: theme.colors.danger,
  neutral: theme.colors.textSecondary,
};

function formatDistance(meters: number, locale: string): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
}

export interface MarketsListProps {
  readonly currency: CurrencyCode;
  readonly header?: React.ReactElement;
}

/** Markets with their price level against the cheapest comparable one. */
export const MarketsList: React.FC<MarketsListProps> = ({ currency, header }) => {
  const { t, i18n } = useTranslation('markets');
  const services = useAppServices();
  const navigation = useNavigation<NativeStackNavigationProp<ProductsStackParamList>>();
  // Distances only while a purchase is in progress: this screen never reads the location.
  const position = usePurchaseDraftStore((state) => state.session.position);
  const [markets, setMarkets] = useState<ReadonlyArray<MarketSummary> | null>(null);
  const [levels, setLevels] = useState<ReadonlyMap<string, MarketLevel>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    void Promise.all([services.markets.getMarkets.execute(), services.markets.getMarketLevels.execute(currency)])
      .then(([summaries, marketLevels]) => {
        setMarkets([...summaries].sort((a, b) => (b.lastVisit ?? '').localeCompare(a.lastVisit ?? '') || a.market.name.localeCompare(b.market.name)));
        setLevels(new Map(marketLevels.map((level) => [level.marketId, level])));
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, [currency, services]);

  useFocusEffect(load);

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

  return (
    <FlatList
      data={markets ?? []}
      keyExtractor={({ market }) => market.id}
      contentContainerStyle={styles.content}
      ListHeaderComponent={(
        <>
          {header}
          {(markets?.length ?? 0) > 1 && <Text style={styles.note}>{t('list.honestNote')}</Text>}
        </>
      )}
      ListEmptyComponent={<EmptyStateView message={t('list.empty')} description={t('list.emptyHint')} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item: { market, visitCount, lastVisit } }) => {
        const distance = position && market.latitude !== null && market.longitude !== null
          ? haversineMeters(position, { latitude: market.latitude, longitude: market.longitude })
          : null;
        const details = [
          t('list.visits', { count: visitCount }),
          lastVisit ? t('list.lastVisit', { date: LocalDate.parse(lastVisit).formatDisplay(i18n.language) }) : null,
          distance !== null ? t('list.distance', { distance: formatDistance(distance, i18n.language) }) : null,
        ].filter((part): part is string => part !== null);
        return (
          <Pressable
            onPress={() => navigation.navigate('MarketDetail', { marketId: market.id })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Text style={styles.name}>{market.name}</Text>
            <Text style={styles.detail}>{details.join(' · ')}</Text>
            {levelLine(levels.get(market.id))}
          </Pressable>
        );
      }}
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
