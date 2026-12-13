import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CurrencyCode, formatMoney } from '../../../../core/money/Money';
import { theme } from '../../../../shared/theme/theme';
import { ProductPriceInsight } from '../../application/PriceInsightUseCases';
import { describeComparison } from '../priceVerdict';

export interface BestMarketLineProps {
  readonly insight: ProductPriceInsight | null;
  readonly marketNames: ReadonlyMap<string, string>;
  readonly currency: CurrencyCode;
  /** Market of the purchase in progress, if any. */
  readonly currentMarketId?: string | null;
}

/** "Best: Market Z ≈ R$ Y · +N markets", among the nearby markets only. */
export const BestMarketLine: React.FC<BestMarketLineProps> = ({ insight, marketNames, currency, currentMarketId = null }) => {
  const { t, i18n } = useTranslation('markets');
  const best = insight?.best ?? null;
  if (!insight || !best) return null;
  if (best.marketId === currentMarketId) return <Text style={styles.good}>{t('insights.bestHere')}</Text>;

  const verdict = best.versusCurrent ? describeComparison(best.versusCurrent, t) : null;
  return (
    <Text style={styles.text}>
      {t('insights.best', {
        market: marketNames.get(best.marketId) ?? t('unknownMarket'),
        price: formatMoney(best.shelfPriceInMinorUnits, i18n.language, currency),
      })}
      {insight.otherMarketsCount > 1 ? ` · ${t('insights.otherMarkets', { count: insight.otherMarketsCount - 1 })}` : ''}
      {verdict ? ` · ${verdict.label}` : ''}
    </Text>
  );
};

const styles = StyleSheet.create({
  text: {
    flexShrink: 1,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  good: {
    color: theme.colors.primaryDark,
    ...theme.typography.captionMedium,
  },
});
