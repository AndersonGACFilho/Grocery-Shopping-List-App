import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { theme } from '../../../../shared/theme/theme';
import { describeComparison } from '../../../markets/presentation/priceVerdict';
import { ListTotalsByProximity } from '../../application/ShoppingListUseCases';

export interface ListBestMarketProps {
  readonly totals: ListTotalsByProximity;
  readonly isLoading: boolean;
  readonly marketNames: ReadonlyMap<string, string>;
}

/**
 * Where to buy this list: the nearby market with the lowest expected total,
 * and how the next one compares. Says so when the prices are not enough yet.
 */
export const ListBestMarket: React.FC<ListBestMarketProps> = ({ totals, isLoading, marketNames }) => {
  const { t } = useTranslation(['lists', 'markets']);
  const { currency } = useCurrency();
  if (isLoading) return null;

  const [best, next] = totals.nearby;
  if (!best) {
    return <Text style={styles.none}>{t('bestMarketNone')}</Text>;
  }
  const nextVerdict = next?.versusCheapest ? describeComparison(next.versusCheapest, t) : null;

  return (
    <View style={styles.container} accessibilityRole="summary">
      <Text style={styles.label}>{t('bestMarket')}</Text>
      <View style={styles.row}>
        <Text style={styles.market}>{marketNames.get(best.marketId) ?? '—'}</Text>
        <MoneyText cents={best.totalInMinorUnits} currency={currency} variant="neutral" style={styles.total} />
      </View>
      {best.mostlyEstimated && <Text style={styles.detail}>{t('bestMarketEstimated')}</Text>}
      {next && nextVerdict && (
        <Text style={styles.detail}>{t('bestMarketNext', { market: marketNames.get(next.marketId) ?? '—', verdict: nextVerdict.label })}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 2,
    padding: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primaryLight,
  },
  label: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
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
  none: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
