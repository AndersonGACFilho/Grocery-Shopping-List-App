import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme } from '../theme/theme';

interface AppQuantityStepperProps {
  readonly value: number;
  readonly onDecrement: () => void;
  readonly onIncrement: () => void;
  readonly onPressValue?: () => void;
  readonly minimum?: number;
  readonly maximum?: number;
}

/** Compact quantity control with optional exact decimal entry through the value. */
export const AppQuantityStepper: React.FC<AppQuantityStepperProps> = ({
  value,
  onDecrement,
  onIncrement,
  onPressValue,
  minimum = 1,
  maximum = 999,
}) => {
  const { t } = useTranslation('common');
  const canDecrement = value > minimum;
  const canIncrement = value < maximum;
  const formattedValue = String(value).replace('.', ',');

  return (
    <View style={styles.container} accessibilityLabel={`${t('labels.quantity')}: ${formattedValue}`}>
      <TouchableOpacity
        style={[styles.action, !canDecrement && styles.actionDisabled]}
        onPress={onDecrement}
        disabled={!canDecrement}
        accessibilityRole="button"
        accessibilityLabel={t('actions.decreaseQuantity')}
        accessibilityState={{ disabled: !canDecrement }}
      >
        <Text style={[styles.actionText, !canDecrement && styles.actionTextDisabled]}>−</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.valueButton}
        onPress={onPressValue}
        disabled={!onPressValue}
        accessibilityRole={onPressValue ? 'button' : 'text'}
        accessibilityLabel={`${t('labels.quantity')}: ${formattedValue}`}
        accessibilityHint={onPressValue ? t('actions.editQuantity') : undefined}
      >
        <Text style={styles.value}>{formattedValue}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.action, !canIncrement && styles.actionDisabled]}
        onPress={onIncrement}
        disabled={!canIncrement}
        accessibilityRole="button"
        accessibilityLabel={t('actions.increaseQuantity')}
        accessibilityState={{ disabled: !canIncrement }}
      >
        <Text style={[styles.actionText, !canIncrement && styles.actionTextDisabled]}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    overflow: 'hidden',
  },
  action: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryLight,
  },
  actionDisabled: {
    backgroundColor: theme.colors.borderLight,
  },
  actionText: {
    ...theme.typography.h2,
    color: theme.colors.primaryDark,
  },
  actionTextDisabled: {
    color: theme.colors.textMuted,
  },
  valueButton: {
    flex: 1,
    minWidth: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xs,
  },
  value: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
});
