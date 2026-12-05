import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { theme } from '../theme/theme';

export interface AppSwitchRowProps {
  readonly label: string;
  readonly hint?: string;
  readonly value: boolean;
  readonly onValueChange: (value: boolean) => void;
  readonly disabled?: boolean;
}

/** A labeled on/off setting with an optional explanation, at least 48 dp tall. */
export const AppSwitchRow: React.FC<AppSwitchRowProps> = ({ label, hint, value, onValueChange, disabled }) => (
  <View style={styles.row}>
    <View style={styles.text}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={hint}
      trackColor={{ false: theme.colors.border, true: theme.colors.primaryLight }}
      thumbColor={value ? theme.colors.primary : theme.colors.surface}
    />
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 48,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
