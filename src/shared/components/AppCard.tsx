import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { theme } from '../theme/theme';

export interface AppCardProps {
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly variant?: 'default' | 'elevated' | 'muted';
}

export const AppCard: React.FC<AppCardProps> = ({ children, style, variant = 'default' }) => {
  return <View style={[styles.card, styles[variant], style]}>{children}</View>;
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  default: {
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  elevated: {
    ...theme.shadows.subtle,
  },
  muted: {
    backgroundColor: theme.colors.surfaceMuted,
  },
});
