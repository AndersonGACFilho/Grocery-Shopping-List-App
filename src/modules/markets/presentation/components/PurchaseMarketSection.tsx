import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Product } from '../../../../core/domain/entities';
import { CurrencyCode } from '../../../../core/money/Money';
import { AppButton } from '../../../../shared/components/AppButton';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { theme } from '../../../../shared/theme/theme';
import { MarketQuestions } from '../hooks/useMarketQuestions';
import { SessionMarket } from '../hooks/useSessionMarket';
import { MarketChip } from './MarketChip';
import { MarketQuestionsCard } from './MarketQuestionsCard';
import { ShelfCheckModal } from './ShelfCheckModal';

export interface PurchaseMarketSectionProps {
  readonly market: SessionMarket;
  readonly questions: MarketQuestions;
  readonly currency: CurrencyCode;
  readonly productsById: ReadonlyMap<string, Product>;
  readonly productsInCart: ReadonlySet<string>;
  /** A shelf price was recorded (price hints change). */
  readonly onPricesRecorded: () => void;
}

/** Top of the purchase screen: the market chip, pending market questions and shelf checks. */
export const PurchaseMarketSection: React.FC<PurchaseMarketSectionProps> = ({
  market,
  questions,
  currency,
  productsById,
  productsInCart,
  onPricesRecorded,
}) => {
  const { t } = useTranslation('markets');
  const showSnackbar = useSnackbarStore((state) => state.show);
  const [isShelfCheckOpen, setIsShelfCheckOpen] = useState(false);
  const question = questions.questions[0];
  const suggestion = market.ranking?.suggestion ?? null;

  return (
    <View>
      {question && (
        <MarketQuestionsCard
          question={question}
          onAnswer={(lookupId, answer) => {
            void questions.answer(lookupId, answer).then(() => {
              if (answer.kind === 'market' || answer.kind === 'osm') showSnackbar({ text: t('questions.answered') });
            });
          }}
        />
      )}
      <MarketChip
        marketName={market.marketId ? market.marketName ?? t('unknownMarket') : null}
        suggestionName={suggestion?.name ?? null}
        isLocating={market.isLocating}
        onOpen={() => market.openSheet()}
        onConfirmSuggestion={() => {
          if (suggestion) void market.choose(suggestion);
        }}
      />
      {market.marketId && (
        <>
          <AppButton
            title={t('shelfCheck.action')}
            variant="ghost"
            size="sm"
            onPress={() => setIsShelfCheckOpen(true)}
            style={styles.shelfCheck}
          />
          <ShelfCheckModal
            visible={isShelfCheckOpen}
            marketId={market.marketId}
            currency={currency}
            productsById={productsById}
            excludedProductIds={productsInCart}
            onClose={() => setIsShelfCheckOpen(false)}
            onSaved={(count) => {
              setIsShelfCheckOpen(false);
              if (count > 0) showSnackbar({ text: t('shelfCheck.saved', { count }) });
              onPricesRecorded();
            }}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  shelfCheck: {
    alignSelf: 'flex-start',
    minHeight: 48,
    marginBottom: theme.spacing.sm,
  },
});
