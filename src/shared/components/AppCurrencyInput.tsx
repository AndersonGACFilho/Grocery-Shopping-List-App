import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextStyle, View, ViewStyle } from 'react-native';
import { CurrencyCode, DEFAULT_CURRENCY, formatMoney, MoneyInCents, parseCentsInput } from '../../core/money/Money';
import { theme } from '../theme/theme';

export interface AppCurrencyInputProps {
  readonly label?: string;
  readonly valueInCents: MoneyInCents;
  readonly onChangeCents: (cents: MoneyInCents) => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
  readonly containerStyle?: StyleProp<ViewStyle>;
  readonly currency?: CurrencyCode;
  readonly locale?: string;
  readonly error?: string | null;
  readonly inputStyle?: StyleProp<TextStyle>;
}

/** A reusable calculator-style BRL input: 2795 becomes 27,95 without entering punctuation. */
export const AppCurrencyInput = React.forwardRef<TextInput, AppCurrencyInputProps>(({
  label,
  valueInCents,
  onChangeCents,
  onFocus,
  onBlur,
  containerStyle,
  currency = DEFAULT_CURRENCY,
  locale = 'pt-BR',
  error,
  inputStyle,
}, ref) => {
  const [isFocused, setIsFocused] = useState(false);
  const [rawCents, setRawCents] = useState(String(valueInCents));

  useEffect(() => {
    if (!isFocused) setRawCents(String(valueInCents));
  }, [isFocused, valueInCents]);

  const finishEditing = () => {
    setIsFocused(false);
    onBlur?.();
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        ref={ref}
        value={formatMoney(parseCentsInput(rawCents), locale, currency)}
        onFocus={() => {
          setIsFocused(true);
          setRawCents(String(valueInCents));
          onFocus?.();
        }}
        onBlur={finishEditing}
        onEndEditing={finishEditing}
        onSubmitEditing={finishEditing}
        onChangeText={(value) => {
          const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
          setRawCents(digits);
          onChangeCents(parseCentsInput(digits));
        }}
        keyboardType="number-pad"
        placeholder="0,00"
        placeholderTextColor={theme.colors.textMuted}
        style={[styles.input, isFocused && styles.inputFocused, error && styles.inputError, inputStyle]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
});

AppCurrencyInput.displayName = 'AppCurrencyInput';

const styles = StyleSheet.create({
  container: { marginBottom: theme.spacing.md },
  label: {
    ...theme.typography.captionMedium,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xs,
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
    minHeight: 48,
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  inputFocused: {
    backgroundColor: '#ECFDF5',
    borderColor: theme.colors.primary,
    borderWidth: 2,
    color: theme.colors.primaryDark,
  },
  inputError: { borderColor: theme.colors.danger },
  errorText: {
    ...theme.typography.caption,
    color: theme.colors.danger,
    marginTop: theme.spacing.xs,
  },
});
