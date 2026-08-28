import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { AppLanguageSelector } from './AppLanguageSelector';

export interface AppHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly leftAction?: React.ReactNode;
  readonly rightAction?: React.ReactNode;
  readonly showLanguageSelector?: boolean;
  readonly style?: ViewStyle;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  leftAction,
  rightAction,
  showLanguageSelector = false,
  style,
}) => {
  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={[styles.header, style]}>
        {leftAction && <View style={styles.leftActionContainer}>{leftAction}</View>}
        <View style={styles.titleContainer}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.title}>{title}</Text>
          {subtitle && <Text numberOfLines={1} ellipsizeMode="tail" style={styles.subtitle}>{subtitle}</Text>}
        </View>
        {rightAction && <View style={styles.actionContainer}>{rightAction}</View>}
        {showLanguageSelector && (
          <View style={styles.languageContainer}>
            <AppLanguageSelector />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    backgroundColor: theme.colors.background,
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...theme.typography.h1,
    color: theme.colors.textPrimary,
  },
  subtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
  actionContainer: {
    marginLeft: theme.spacing.sm,
    flexShrink: 0,
  },
  languageContainer: {
    marginLeft: theme.spacing.xs,
  },
  leftActionContainer: {
    marginRight: theme.spacing.sm,
  },
});
