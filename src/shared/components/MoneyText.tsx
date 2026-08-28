import React from 'react';
import { Text, TextStyle, ViewStyle } from 'react-native';
import { CurrencyCode, DEFAULT_CURRENCY, MoneyInCents, formatMoney } from '../../core/money/Money';
import { theme } from '../theme/theme';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../app/providers/CurrencyProvider';
import { OverflowText } from './OverflowText';

export interface MoneyTextProps {
  readonly cents: MoneyInCents;
  readonly variant?: 'default' | 'spent' | 'remaining' | 'exceeded' | 'neutral';
  readonly style?: TextStyle;
  readonly currency?: CurrencyCode;
  readonly locale?: string;
  readonly numberOfLines?: number;
  readonly ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip';
  readonly adjustsFontSizeToFit?: boolean;
  readonly minimumFontScale?: number;
  readonly overflow?: boolean;
  readonly overflowContainerStyle?: ViewStyle;
}

export const MoneyText: React.FC<MoneyTextProps> = ({
  cents,
  variant = 'default',
  style,
  currency,
  locale,
  numberOfLines,
  ellipsizeMode,
  adjustsFontSizeToFit,
  minimumFontScale,
  overflow = false,
  overflowContainerStyle,
}) => {
  const { i18n } = useTranslation();
  const configured = useCurrency();
  const formatted = formatMoney(cents, locale ?? i18n.language ?? configured.locale, currency ?? configured.currency ?? DEFAULT_CURRENCY);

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

  const textStyle = [{ color: getColor(), ...theme.typography.bodyBold }, style];

  if (overflow) {
    return (
      <OverflowText containerStyle={overflowContainerStyle} style={textStyle}>
        {formatted}
      </OverflowText>
    );
  }

  return (
    <Text
      style={textStyle}
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={minimumFontScale}
    >
      {formatted}
    </Text>
  );
};
