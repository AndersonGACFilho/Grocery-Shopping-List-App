import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme } from '../theme/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useSnackbarStore } from '../presentation/useSnackbarStore';

export interface AppSnackbarProps {
  /** Distance from the bottom of the screen, e.g. above the tab bar. */
  readonly bottomOffset: number;
}

/** Host for {@link useSnackbarStore}: render once, above the navigators. */
export const AppSnackbar: React.FC<AppSnackbarProps> = ({ bottomOffset }) => {
  const { t } = useTranslation('common');
  const message = useSnackbarStore((state) => state.current);
  const dismiss = useSnackbarStore((state) => state.dismiss);
  const reduceMotion = useReduceMotion();
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return undefined;
    AccessibilityInfo.announceForAccessibility(message.text);
    appear.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) Animated.timing(appear, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(() => dismiss(message.id), message.durationMs);
    return () => clearTimeout(timer);
  }, [appear, dismiss, message, reduceMotion]);

  if (!message) return null;

  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: bottomOffset }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[styles.bar, { opacity: appear, transform: [{ translateY }] }]}
      >
        <Text style={styles.text}>{message.text}</Text>
        {message.actionLabel && message.onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={message.actionLabel}
            hitSlop={8}
            onPress={() => {
              message.onAction?.();
              dismiss(message.id);
            }}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Text style={styles.actionText}>{message.actionLabel}</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('snackbar.dismiss')}
            hitSlop={8}
            onPress={() => dismiss(message.id)}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Text style={styles.actionText}>{t('actions.close')}</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: theme.spacing.md,
    right: theme.spacing.md,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.textPrimary,
    ...theme.shadows.floating,
  },
  text: {
    flex: 1,
    minWidth: 160,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.surface,
    ...theme.typography.body,
  },
  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.sm,
  },
  actionPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  actionText: {
    color: theme.colors.primaryLight,
    ...theme.typography.bodyBold,
  },
});
