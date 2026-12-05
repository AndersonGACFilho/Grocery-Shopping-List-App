import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MarketListTotal } from '../../../../core/pricing/StoreComparison';
import { CurrencyCode } from '../../../../core/money/Money';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { theme } from '../../../../shared/theme/theme';
import { describeComparison } from '../../../markets/presentation/priceVerdict';

export interface MarketTotalsCardProps {
  readonly totals: ReadonlyArray<MarketListTotal>;
  readonly marketNames: ReadonlyMap<string, string>;
  readonly currency: CurrencyCode;
  readonly onStartAt: (marketId: string) => void;
}

const TONE_COLOR = { good: theme.colors.success, bad: theme.colors.danger, neutral: theme.colors.textSecondary } as const;

/** Expected list total at each market, cheapest first, with how sure the comparison is. */
export const MarketTotalsCard: React.FC<MarketTotalsCardProps> = ({ totals, marketNames, currency, onStartAt }) => {
  const { t } = useTranslation(['lists', 'markets']);

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t('pricesByMarket')}</Text>
      <Text style={styles.hint}>{t('pricesByMarketHint')}</Text>
      {totals.length === 0 ? (
        <Text style={styles.hint}>{t('noMarketData')}</Text>
      ) : totals.map((total) => {
        const name = marketNames.get(total.marketId) ?? '—';
        const verdict = total.versusCheapest ? describeComparison(total.versusCheapest, t) : null;
        return (
          <View key={total.marketId} style={styles.row}>
            <View style={styles.rowHeader}>
              <Text style={styles.market}>{name}</Text>
              <MoneyText cents={total.totalInMinorUnits} currency={currency} variant="neutral" style={styles.total} />
            </View>
            <Text style={styles.detail}>
              {t('priceBreakdown', { observed: total.observedCount, estimated: total.estimatedCount })}
              {total.missingCount > 0 ? ` · ${t('missingPrices', { count: total.missingCount })}` : ''}
            </Text>
            <View style={styles.badges}>
              {verdict ? (
                <Text style={[styles.verdict, { color: TONE_COLOR[verdict.tone] }]}>{verdict.label}</Text>
              ) : (
                <AppBadge label={t('cheapest')} variant="success" />
              )}
              {total.mostlyEstimated && <AppBadge label={t('mostlyEstimated')} variant="warning" />}
            </View>
            <AppButton
              title={t('startShoppingAt', { market: name })}
              size="sm"
              variant="secondary"
              onPress={() => onStartAt(total.marketId)}
              style={styles.start}
            />
          </View>
        );
      })}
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
  row: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  rowHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  start: {
    alignSelf: 'flex-start',
    minHeight: 48,
  },
});
