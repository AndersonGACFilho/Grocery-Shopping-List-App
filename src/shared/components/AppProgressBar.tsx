import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { theme } from '../theme/theme';

export interface AppProgressBarProps {
  /** Completed percentage, clamped to 0–100. */
  readonly percent: number;
  readonly color?: string;
  readonly style?: StyleProp<ViewStyle>;
  /** When set, the bar is announced as a progress bar with its value. */
  readonly accessibilityLabel?: string;
}

/** Thin horizontal progress bar. */
export const AppProgressBar: React.FC<AppProgressBarProps> = ({ percent, color = theme.colors.primary, style, accessibilityLabel }) => {
  const value = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  return (
    <View
      style={[styles.track, style]}
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel !== undefined ? 'progressbar' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityLabel !== undefined ? { min: 0, max: 100, now: Math.round(value) } : undefined}
    >
      <View style={[styles.fill, { width: `${value}%`, backgroundColor: color }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    height: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
});
