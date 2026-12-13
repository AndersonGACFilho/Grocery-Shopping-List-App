import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ChevronRightIcon from 'react-native-bootstrap-icons/icons/chevron-right';
import { useTranslation } from 'react-i18next';
import { ComparisonArea } from '../../../../core/domain/MarketProximity';
import { CurrencyCode } from '../../../../core/money/Money';
import { MarketListTotal } from '../../../../core/pricing/StoreComparison';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppCard } from '../../../../shared/components/AppCard';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { theme } from '../../../../shared/theme/theme';
import { formatDistance } from '../../../../shared/utils/formatDistance';
import { describeComparisonArea } from '../../../markets/presentation/comparisonAreaText';
import { describeComparison } from '../../../markets/presentation/priceVerdict';
import { ListTotalsByProximity } from '../../application/ShoppingListUseCases';

export interface MarketTotalsCardProps {
  readonly totals: ListTotalsByProximity;
  /** Null while loading. */
  readonly area: ComparisonArea | null;
  readonly marketNames: ReadonlyMap<string, string>;
  readonly currency: CurrencyCode;
  readonly onStartAt: (marketId: string) => void;
}

const TONE_COLOR = { good: theme.colors.success, bad: theme.colors.danger, neutral: theme.colors.textSecondary } as const;

/**
 * Expected list total at each nearby market, cheapest first, with how sure the
 * comparison is. Markets outside the comparison radius follow under "Other
 * places", with their distance, never compared nor offered to start shopping.
 */
export const MarketTotalsCard: React.FC<MarketTotalsCardProps> = ({ totals, area, marketNames, currency, onStartAt }) => {
  const { t, i18n } = useTranslation(['lists', 'markets']);
  const breakdown = (total: Pick<MarketListTotal, 'observedCount' | 'estimatedCount' | 'missingCount'>) => (
    <Text style={styles.detail}>
      {t('priceBreakdown', { observed: total.observedCount, estimated: total.estimatedCount })}
      {total.missingCount > 0 ? ` · ${t('missingPrices', { count: total.missingCount })}` : ''}
    </Text>
  );

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t('pricesByMarket')}</Text>
      <Text style={styles.hint}>{t('pricesByMarketHint')}</Text>
      {totals.nearby.length > 0 && <Text style={styles.hint}>{t('tapMarketToStart')}</Text>}
      {area && <Text style={styles.hint}>{describeComparisonArea(area, t)}</Text>}
      {totals.nearby.length === 0 ? (
        <Text style={styles.hint}>{t('noMarketData')}</Text>
      ) : totals.nearby.map((total) => {
        const name = marketNames.get(total.marketId) ?? '—';
        const verdict = total.versusCheapest ? describeComparison(total.versusCheapest, t) : null;
        return (
          <Pressable
            key={total.marketId}
            onPress={() => onStartAt(total.marketId)}
            accessibilityRole="button"
            accessibilityLabel={t('startShoppingAt', { market: name })}
            style={({ pressed }) => [styles.row, styles.pressableRow, pressed && styles.rowPressed]}
          >
            <View style={styles.rowContent}>
              <View style={styles.rowHeader}>
                <Text style={styles.market}>{name}</Text>
                <MoneyText cents={total.totalInMinorUnits} currency={currency} variant="neutral" style={styles.total} />
              </View>
              {breakdown(total)}
              <View style={styles.badges}>
                {verdict ? (
                  <Text style={[styles.verdict, { color: TONE_COLOR[verdict.tone] }]}>{verdict.label}</Text>
                ) : (
                  <AppBadge label={t('cheapest')} variant="success" />
                )}
                {total.mostlyEstimated && <AppBadge label={t('mostlyEstimated')} variant="warning" />}
              </View>
            </View>
            <ChevronRightIcon width={16} height={16} fill={theme.colors.textSecondary} pointerEvents="none" />
          </Pressable>
        );
      })}
      {totals.elsewhere.length > 0 && (
        <View style={styles.elsewhere}>
          <Text style={styles.subtitle} accessibilityRole="header">{t('proximity.elsewhere', { ns: 'markets' })}</Text>
          <Text style={styles.hint}>{t('proximity.elsewhereHint', { ns: 'markets' })}</Text>
          {totals.elsewhere.map((total) => (
            <View key={total.marketId} style={styles.row}>
              <View style={styles.rowHeader}>
                <Text style={styles.market}>{marketNames.get(total.marketId) ?? '—'}</Text>
                <MoneyText cents={total.totalInMinorUnits} currency={currency} variant="neutral" style={styles.total} />
              </View>
              <Text style={styles.detail}>{t('list.distance', { ns: 'markets', distance: formatDistance(total.distanceMeters, i18n.language) })}</Text>
              {breakdown(total)}
            </View>
          ))}
        </View>
      )}
    </AppCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.sm,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.h3,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  elsewhere: {
    gap: theme.spacing.xs,
    marginTop: theme.spacing.sm,
  },
  subtitle: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  row: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  pressableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    minHeight: 56,
    paddingBottom: theme.spacing.sm,
  },
  rowPressed: {
    opacity: 0.6,
  },
  rowContent: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  rowHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  market: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  total: {
    ...theme.typography.bodyBold,
  },
  detail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  verdict: {
    ...theme.typography.captionMedium,
  },
});
