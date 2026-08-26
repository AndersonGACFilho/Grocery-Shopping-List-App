import React from 'react';
import { Text, TextStyle } from 'react-native';
import { MoneyInCents, formatMoneyBRL } from '../../core/money/Money';
import { theme } from '../theme/theme';
import { useTranslation } from 'react-i18next';

export interface MoneyTextProps {
  readonly cents: MoneyInCents;
  readonly variant?: 'default' | 'spent' | 'remaining' | 'exceeded' | 'neutral';
  readonly style?: TextStyle;
}

export const MoneyText: React.FC<MoneyTextProps> = ({
  cents,
  variant = 'default',
  style,
}) => {
  const { i18n } = useTranslation();
  const formatted = formatMoneyBRL(cents, i18n.language);

  const getColor = (): string => {
    switch (variant) {
      case 'remaining':
        return cents >= 0 ? theme.colors.primary : theme.colors.danger;
      case 'exceeded':
        return theme.colors.danger;
      case 'spent':
        return theme.colors.accent;
      case 'neutral':
        return theme.colors.textSecondary;
      default:
        return theme.colors.textPrimary;
    }
  };

  return (
    <Text style={[{ color: getColor(), ...theme.typography.bodyBold }, style]}>
      {formatted}
    </Text>
  );
};
