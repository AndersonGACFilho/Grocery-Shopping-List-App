import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import ChevronRightIcon from 'react-native-bootstrap-icons/icons/chevron-right';
import { theme } from '../theme/theme';

export interface AppActionCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly icon: React.ReactNode;
  readonly onPress: () => void;
  readonly style?: StyleProp<ViewStyle>;
  readonly accessibilityLabel?: string;
}

/** A single, reusable navigation action with premium card feedback. */
export const AppActionCard: React.FC<AppActionCardProps> = ({
  title,
  subtitle,
  icon,
  onPress,
  style,
  accessibilityLabel,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? title}
    onPress={onPress}
    style={({ pressed }) => [styles.container, pressed && styles.pressed, style]}
  >
    <View style={styles.iconContainer}>{icon}</View>
    <View style={styles.content}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
    <View style={styles.chevronContainer}>
      <ChevronRightIcon
        width={16}
        height={16}
        viewBox="0 0 16 16"
        fill={theme.colors.textSecondary}
        pointerEvents="none"
      />
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  container: {
    minHeight: 76,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
    ...theme.shadows.subtle,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  iconContainer: {
    width: 46,
    height: 46,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.md,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  subtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  chevronContainer: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: theme.spacing.sm,
  },
});
