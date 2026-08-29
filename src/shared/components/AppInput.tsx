import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TextInputProps,
  TextStyle,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { theme } from '../theme/theme';

export interface AppInputProps extends TextInputProps {
  readonly label?: string;
  readonly labelRight?: React.ReactNode;
  readonly error?: string | null;
  readonly helperText?: string;
  readonly helperTextStyle?: TextStyle;
  readonly containerStyle?: ViewStyle;
  readonly clearable?: boolean;
  readonly clearAccessibilityLabel?: string;
}

export const AppInput = React.forwardRef<TextInput, AppInputProps>(({
  label,
  labelRight,
  error,
  helperText,
  helperTextStyle,
  containerStyle,
  style,
  clearable = false,
  clearAccessibilityLabel = 'Clear',
  value,
  onChangeText,
  ...rest
}, ref) => {
  const showClearButton = clearable && typeof value === 'string' && value.length > 0;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {labelRight}
        </View>
      )}
      <View style={styles.inputShell}>
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          placeholderTextColor={theme.colors.textMuted}
          style={[styles.input, showClearButton && styles.inputWithClearButton, error && styles.inputError, style]}
          {...rest}
        />
        {showClearButton ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={clearAccessibilityLabel}
            hitSlop={8}
            onPress={() => onChangeText?.('')}
            style={styles.clearButton}
          >
            <Text style={styles.clearButtonText}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helperText, helperTextStyle]}>{helperText}</Text>
      ) : null}
    </View>
  );
});

AppInput.displayName = 'AppInput';

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.md,
  },
  label: {
    ...theme.typography.captionMedium,
    color: theme.colors.textPrimary,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  inputShell: {
    position: 'relative',
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
    color: theme.colors.textPrimary,
    ...theme.typography.body,
    minHeight: 48,
  },
  inputWithClearButton: {
    paddingRight: 48,
  },
  clearButton: {
    position: 'absolute',
    right: theme.spacing.sm,
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearButtonText: {
    color: theme.colors.textSecondary,
    fontSize: 26,
    fontWeight: '300',
    lineHeight: 30,
  },
  inputError: {
    borderColor: theme.colors.danger,
  },
  errorText: {
    ...theme.typography.caption,
    color: theme.colors.danger,
    marginTop: theme.spacing.xs,
  },
  helperText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
});
