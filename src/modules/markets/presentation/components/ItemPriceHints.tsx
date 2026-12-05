import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { PriceRecord } from '../../../../core/domain/entities';
import { CurrencyCode, formatMoney } from '../../../../core/money/Money';
import { PriceSignal } from '../../../../core/pricing/PromotionDetector';
import { AppBadge, AppBadgeProps } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { theme } from '../../../../shared/theme/theme';
import { ProductPriceInsight, TripPriceCheck } from '../../application/PriceInsightUseCases';
import { describeComparison } from '../priceVerdict';

const SIGNAL_BADGES: Partial<Record<PriceSignal, { readonly key: string; readonly variant: NonNullable<AppBadgeProps['variant']> }>> = {
  probable_promotion: { key: 'promotion.probable', variant: 'accent' },
  below_normal: { key: 'promotion.belowNormal', variant: 'success' },
  above_normal: { key: 'promotion.aboveNormal', variant: 'warning' },
};

export interface ItemPriceHintsProps {
  readonly productName: string;
  readonly insight: ProductPriceInsight | null;
  /** Check of the price typed in the cart (selected items only). */
  readonly check: TripPriceCheck | null;
  readonly currency: CurrencyCode;
  readonly currentMarketId: string | null;
  readonly marketNames: ReadonlyMap<string, string>;
  /** Shows the price history lines (expanded row). */
  readonly showDetails: boolean;
  readonly isInCart: boolean;
  readonly promotionFlag: boolean | null;
  readonly onTogglePromotion: () => void;
  readonly onAnswerPromotion: (wasPromotion: boolean) => void;
}

/** Last prices, today's reference, best market, promotion and typing checks for one item. */
export const ItemPriceHints: React.FC<ItemPriceHintsProps> = ({
  productName,
  insight,
  check,
  currency,
  currentMarketId,
  marketNames,
  showDetails,
  isInCart,
  promotionFlag,
  onTogglePromotion,
  onAnswerPromotion,
}) => {
  const { t, i18n } = useTranslation('markets');
  const money = (value: number) => formatMoney(value, i18n.language, currency);
  const date = (value: string) => LocalDate.parse(value).formatDisplay(i18n.language);
  const marketName = (marketId: string | null) => (marketId ? marketNames.get(marketId) : null) ?? t('unknownMarket');
  const signal = check?.signal ? SIGNAL_BADGES[check.signal] : undefined;
  const askPromotion = isInCart && check?.askPromotion === true && promotionFlag === null;

  const lastLine = (record: PriceRecord, here: boolean) => (
    <View style={styles.line}>
      <Text style={styles.text}>
        {t(here ? 'insights.lastHere' : 'insights.lastAnywhere', { price: money(record.unitPriceInMinorUnits), date: date(record.recordedOn) })}
      </Text>
      {record.promotionFlag === true && <AppBadge label={t('promotion.chip')} variant="accent" />}
    </View>
  );

  const best = insight?.best ?? null;
  const last = insight?.lastHere ?? insight?.lastAnywhere ?? null;
  const lastPromotion = insight?.lastPromotion && insight.lastPromotion.id !== last?.id ? insight.lastPromotion : null;
  const verdict = best?.versusCurrent ? describeComparison(best.versusCurrent, t) : null;

  return (
    <View style={styles.container}>
      {check?.entryWarning && (
        <Text style={styles.warning} accessibilityRole="alert">{t(`entryWarning.${check.entryWarning}`)}</Text>
      )}

      {(isInCart || signal) && (
        <View style={styles.line}>
          {isInCart && (
            <Pressable
              onPress={onTogglePromotion}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: promotionFlag === true }}
              accessibilityLabel={t('promotion.chipAccessibility', { name: productName })}
              hitSlop={8}
              style={[styles.chip, promotionFlag === true && styles.chipActive]}
            >
              <Text style={[styles.chipText, promotionFlag === true && styles.chipTextActive]}>{t('promotion.chip')}</Text>
            </Pressable>
          )}
          {signal && <AppBadge label={t(signal.key)} variant={signal.variant} />}
        </View>
      )}

      {askPromotion && (
        <View style={styles.question}>
          <Text style={styles.questionText}>{t('promotion.question')}</Text>
          <View style={styles.answers}>
            <AppButton title={t('promotion.yes')} size="sm" variant="secondary" onPress={() => onAnswerPromotion(true)} style={styles.answer} />
            <AppButton title={t('promotion.no')} size="sm" variant="secondary" onPress={() => onAnswerPromotion(false)} style={styles.answer} />
          </View>
        </View>
      )}

      {showDetails && insight && (
        <>
          {last && lastLine(last, insight.lastHere !== null)}
          {insight.referenceShelfPriceInMinorUnits !== null && (
            <Text style={styles.text}>
              {t('insights.reference', { price: money(insight.referenceShelfPriceInMinorUnits) })}
              {insight.reference?.estimated ? ` · ${t('insights.estimated')}` : ''}
            </Text>
          )}
          {best && best.marketId === currentMarketId && <Text style={styles.good}>{t('insights.bestHere')}</Text>}
          {best && best.marketId !== currentMarketId && (
            <Text style={styles.text}>
              {t('insights.best', { market: marketName(best.marketId), price: money(best.shelfPriceInMinorUnits) })}
              {insight.otherMarketsCount > 1 ? ` · ${t('insights.otherMarkets', { count: insight.otherMarketsCount - 1 })}` : ''}
              {verdict ? ` · ${verdict.label}` : ''}
            </Text>
          )}
          {lastPromotion && (
            <Text style={styles.text}>
              {t('insights.lastPromotion', {
                price: money(lastPromotion.unitPriceInMinorUnits),
                market: marketName(lastPromotion.marketId),
                date: date(lastPromotion.recordedOn),
              })}
            </Text>
          )}
          {insight.possibleShrinkflation && <Text style={styles.warning}>{t('insights.shrinkflation')}</Text>}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  text: {
    flexShrink: 1,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  good: {
    color: theme.colors.primaryDark,
    ...theme.typography.captionMedium,
  },
  warning: {
    alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.warningLight,
    color: theme.colors.textPrimary,
    ...theme.typography.caption,
  },
  chip: {
    minHeight: 32,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  chipActive: {
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.accentLight,
  },
  chipText: {
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
  },
  chipTextActive: {
    color: theme.colors.accent,
  },
  question: {
    gap: theme.spacing.xs,
  },
  questionText: {
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  answers: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  answer: {
    flexGrow: 1,
    flexBasis: 80,
    minHeight: 48,
  },
});
