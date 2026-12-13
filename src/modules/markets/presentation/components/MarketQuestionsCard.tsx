import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { theme } from '../../../../shared/theme/theme';
import { MarketAnswer, MarketQuestion } from '../../application/MarketLookupUseCases';

const MAX_OPTIONS = 3;
const MAX_MANUAL_OPTIONS = 6;

export interface MarketQuestionsCardProps {
  readonly question: MarketQuestion;
  readonly onAnswer: (lookupId: string, answer: MarketAnswer) => void;
}

/** "Your purchase on 12/03 was at: [A] [B] [Other]" once a queued lookup is ready. */
export const MarketQuestionsCard: React.FC<MarketQuestionsCardProps> = ({ question, onAnswer }) => {
  const { t, i18n } = useTranslation('markets');
  const date = LocalDate.parse(question.purchase.purchaseDate).formatDisplay(i18n.language);
  const options = question.ranking.candidates.slice(0, question.manual ? MAX_MANUAL_OPTIONS : MAX_OPTIONS);

  const answerWith = (index: number) => {
    const candidate = options[index];
    if (!candidate) return;
    if (candidate.marketId) onAnswer(question.lookupId, { kind: 'market', marketId: candidate.marketId });
    else if (candidate.osmId) onAnswer(question.lookupId, { kind: 'osm', osmId: candidate.osmId });
  };

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t(question.manual ? 'questions.manualTitle' : 'questions.title', { date })}</Text>
      <View style={styles.options}>
        {options.map((candidate, index) => (
          <AppButton key={candidate.key} title={candidate.name} size="sm" variant="secondary" onPress={() => answerWith(index)} style={styles.option} />
        ))}
        {!question.manual && (
          <AppButton title={t('questions.notListed')} size="sm" variant="ghost" onPress={() => onAnswer(question.lookupId, { kind: 'not_listed' })} style={styles.option} />
        )}
        <AppButton title={t('questions.dismiss')} size="sm" variant="ghost" onPress={() => onAnswer(question.lookupId, { kind: 'dismiss' })} style={styles.option} />
      </View>
    </AppCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  option: {
    flexGrow: 1,
    flexBasis: 110,
    minHeight: 48,
  },
});
