import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MarketCandidateGroup, MarketRanking, RankedMarket } from '../../../../core/domain/MarketRanker';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppModal } from '../../../../shared/components/AppModal';
import { NameInputModal } from '../../../../shared/components/NameInputModal';
import { theme } from '../../../../shared/theme/theme';

export interface MarketPickerSheetProps {
  readonly visible: boolean;
  readonly ranking: MarketRanking | null;
  readonly isLivePurchase: boolean;
  readonly hasPendingLookup: boolean;
  readonly onChoose: (candidate: RankedMarket) => Promise<void>;
  readonly onRegister: (name: string) => Promise<void>;
  readonly onClose: () => void;
}

const GROUPS: ReadonlyArray<MarketCandidateGroup> = ['nearby', 'osm', 'frequent'];

/** Ordered candidates with nothing preselected: the user always picks. */
export const MarketPickerSheet: React.FC<MarketPickerSheetProps> = ({
  visible,
  ranking,
  isLivePurchase,
  hasPendingLookup,
  onChoose,
  onRegister,
  onClose,
}) => {
  const { t } = useTranslation('markets');
  const [isRegistering, setIsRegistering] = useState(false);
  const candidates = ranking?.candidates ?? [];

  const detailOf = (candidate: RankedMarket): string | null => {
    if (candidate.distanceMeters !== null && candidate.group !== 'frequent') {
      return t('sheet.distance', { distance: Math.round(candidate.distanceMeters) });
    }
    return candidate.visitDates.length > 0 ? t('sheet.visits', { count: candidate.visitDates.length }) : null;
  };

  return (
    <>
      <AppModal
        visible={visible && !isRegistering}
        title={t('sheet.title')}
        onClose={onClose}
        footer={(
          <View style={styles.footer}>
            <AppButton title={t('sheet.registerNew')} variant="secondary" onPress={() => setIsRegistering(true)} style={styles.footerButton} />
            <AppButton title={t('sheet.skip')} variant="ghost" onPress={onClose} style={styles.footerButton} />
          </View>
        )}
      >
        {!isLivePurchase && <Text style={styles.hint}>{t('sheet.pastDateHint')}</Text>}
        {isLivePurchase && ranking?.atHome && <Text style={styles.hint}>{t('sheet.atHome')}</Text>}
        {isLivePurchase && hasPendingLookup && <Text style={styles.hint}>{t('sheet.pendingLookup')}</Text>}
        {candidates.length === 0 && <Text style={styles.hint}>{t('sheet.noCandidates')}</Text>}
        {GROUPS.map((group) => {
          const members = candidates.filter((candidate) => candidate.group === group);
          if (members.length === 0) return null;
          return (
            <View key={group} style={styles.group}>
              <Text style={styles.groupTitle}>{t(`sheet.${group}`)}</Text>
              {members.map((candidate) => {
                const detail = detailOf(candidate);
                return (
                  <Pressable
                    key={candidate.key}
                    onPress={() => void onChoose(candidate)}
                    accessibilityRole="button"
                    accessibilityLabel={detail ? `${candidate.name}, ${detail}` : candidate.name}
                    style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                  >
                    <Text style={styles.optionName}>{candidate.name}</Text>
                    {detail && <Text style={styles.optionDetail}>{detail}</Text>}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </AppModal>
      <NameInputModal
        visible={visible && isRegistering}
        title={t('sheet.newMarketTitle')}
        label={t('sheet.nameLabel')}
        placeholder={t('sheet.namePlaceholder')}
        submitLabel={t('actions.save', { ns: 'common' })}
        onClose={() => setIsRegistering(false)}
        onSubmit={async (name) => {
          await onRegister(name);
          setIsRegistering(false);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  hint: {
    marginBottom: theme.spacing.sm,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  group: {
    marginBottom: theme.spacing.md,
  },
  groupTitle: {
    marginBottom: theme.spacing.xs,
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
    textTransform: 'uppercase',
  },
  option: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  pressed: {
    opacity: 0.6,
  },
  optionName: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  optionDetail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  footerButton: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
  },
});
