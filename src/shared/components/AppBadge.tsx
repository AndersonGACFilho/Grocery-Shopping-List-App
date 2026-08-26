import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { theme } from '../theme/theme';

export interface AppBadgeProps {
  readonly label: string;
  readonly variant?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'accent';
  readonly style?: ViewStyle;
  readonly textStyle?: TextStyle;
}

export const AppBadge: React.FC<AppBadgeProps> = ({
  label,
  variant = 'neutral',
  style,
  textStyle,
}) => {
  const getBadgeStyle = (): { container: ViewStyle; text: TextStyle } => {
    switch (variant) {
      case 'primary':
      case 'success':
        return {
          container: { backgroundColor: theme.colors.primaryLight },
          text: { color: theme.colors.primaryDark },
        };
      case 'warning':
        return {
          container: { backgroundColor: '#FEF3C7' },
          text: { color: '#B45309' },
        };
      case 'danger':
        return {
          container: { backgroundColor: theme.colors.dangerLight },
          text: { color: theme.colors.danger },
        };
      case 'accent':
        return {
          container: { backgroundColor: theme.colors.accentLight },
          text: { color: theme.colors.accent },
        };
      default:
        return {
          container: { backgroundColor: theme.colors.borderLight },
          text: { color: theme.colors.textSecondary },
        };
    }
  };

  const current = getBadgeStyle();

  return (
    <View style={[styles.badge, current.container, style]}>
      <Text style={[styles.text, current.text, textStyle]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    alignSelf: 'flex-start',
  },
  text: {
    ...theme.typography.badge,
  },
});
