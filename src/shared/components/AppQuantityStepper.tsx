import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme } from '../theme/theme';
import { normalizeQuantityInput } from '../utils/quantity';

interface AppQuantityStepperProps {
  readonly value: number;
  readonly onDecrement: () => void;
  readonly onIncrement: () => void;
  readonly onPressValue?: () => void;
  readonly onChangeValue?: (value: number) => void;
  readonly minimum?: number;
  readonly maximum?: number;
}

/** Compact quantity control with optional exact decimal entry through the value. */
export const AppQuantityStepper: React.FC<AppQuantityStepperProps> = ({
  value,
  onDecrement,
  onIncrement,
  onPressValue,
  onChangeValue,
  minimum = 1,
  maximum = 999,
}) => {
  const { t } = useTranslation('common');
  const formatDraft = (quantity: number) => String(quantity).replace('.', ',');
  const [draft, setDraft] = React.useState(formatDraft(value));
  const [isEditing, setIsEditing] = React.useState(false);
  const canDecrement = value > minimum;
  const canIncrement = value < maximum;
  const formattedValue = String(value).replace('.', ',');

  React.useEffect(() => {
    if (!isEditing) setDraft(formatDraft(value));
  }, [isEditing, value]);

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

      {onChangeValue ? (
        <TextInput
          value={draft}
          keyboardType="decimal-pad"
          selectTextOnFocus
          maxLength={7}
          onFocus={() => {
            setIsEditing(true);
            setDraft(formatDraft(value));
          }}
          onChangeText={(text) => {
            const filtered = text.replace(/[^\d,.]/g, '');
            const separatorIndex = filtered.search(/[,.]/);
            const separator = separatorIndex >= 0 ? filtered[separatorIndex] : '';
            const whole = (separatorIndex >= 0 ? filtered.slice(0, separatorIndex) : filtered)
              .replace(/\D/g, '')
              .slice(0, 3);
            const decimals = separatorIndex >= 0
              ? filtered.slice(separatorIndex + 1).replace(/\D/g, '').slice(0, 3)
              : '';
            const next = `${whole || (separator ? '0' : '')}${separator}${decimals}`;
            setDraft(next);

            const parsed = normalizeQuantityInput(next);
            if (parsed !== null && parsed >= minimum && parsed <= maximum) onChangeValue(parsed);
          }}
          onBlur={() => {
            setIsEditing(false);
            setDraft(formatDraft(value));
          }}
          accessibilityLabel={t('actions.editQuantity')}
          style={styles.valueInput}
        />
      ) : (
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
      )}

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
  valueInput: {
    flex: 1,
    minWidth: 46,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 0,
    textAlign: 'center',
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surface,
  },
});
