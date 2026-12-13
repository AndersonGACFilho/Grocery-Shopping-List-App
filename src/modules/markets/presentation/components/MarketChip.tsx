import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton } from '../../../../shared/components/AppButton';
import { theme } from '../../../../shared/theme/theme';

export interface MarketChipProps {
  readonly marketName: string | null;
  /** One-tap suggestion for a live purchase (never applied without a tap). */
  readonly suggestionName: string | null;
  readonly isLocating: boolean;
  readonly onOpen: () => void;
  readonly onConfirmSuggestion: () => void;
}

export const MarketChip: React.FC<MarketChipProps> = ({ marketName, suggestionName, isLocating, onOpen, onConfirmSuggestion }) => {
  const { t } = useTranslation('markets');

  if (!marketName && suggestionName) {
    return (
      <View style={[styles.chip, styles.suggestion]}>
        <Text style={styles.suggestionText}>{t('chip.suggestion', { name: suggestionName })}</Text>
        <View style={styles.actions}>
          <AppButton title={t('chip.confirm')} size="sm" onPress={onConfirmSuggestion} style={styles.action} />
          <AppButton title={t('chip.change')} size="sm" variant="secondary" onPress={onOpen} style={styles.action} />
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={marketName ? t('chip.accessibility', { name: marketName }) : t('chip.choose')}
      style={({ pressed }) => [styles.chip, styles.row, pressed && styles.pressed]}
    >
      <Text style={[styles.label, marketName ? styles.chosen : null]}>
        {marketName ? t('chip.label', { name: marketName }) : t('chip.choose')}
      </Text>
      {isLocating && !marketName ? (
        <View style={styles.locating}>
          <ActivityIndicator size="small" color={theme.colors.textSecondary} />
          <Text style={styles.hint}>{t('chip.locating')}</Text>
        </View>
      ) : (
        <Text style={styles.change}>{marketName ? t('chip.change') : '›'}</Text>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    minHeight: 48,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    flexShrink: 1,
    color: theme.colors.textSecondary,
    ...theme.typography.bodyMedium,
  },
  chosen: {
    color: theme.colors.textPrimary,
  },
  change: {
    color: theme.colors.primaryDark,
    ...theme.typography.captionMedium,
  },
  locating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  suggestion: {
    gap: theme.spacing.sm,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryLight,
  },
  suggestionText: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: 48,
  },
});
