import React from 'react';
import { Text, View, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { AppLanguageSelector } from './AppLanguageSelector';
import { OverflowText } from './OverflowText';

export interface AppHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly leftAction?: React.ReactNode;
  readonly rightAction?: React.ReactNode;
  readonly showLanguageSelector?: boolean;
  readonly safeAreaEdges?: Edge[];
  readonly titleOverflow?: boolean;
  readonly titleStyle?: TextStyle;
  readonly subtitleStyle?: TextStyle;
  readonly style?: ViewStyle;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  leftAction,
  rightAction,
  showLanguageSelector = false,
  safeAreaEdges = ['top'],
  titleOverflow = true,
  titleStyle,
  subtitleStyle,
  style,
}) => {
  return (
    <SafeAreaView edges={safeAreaEdges} style={styles.safeArea}>
      <View style={[styles.header, style]}>
        {leftAction && <View style={styles.leftActionContainer}>{leftAction}</View>}
        <View style={styles.titleContainer}>
          {titleOverflow ? (
            <OverflowText style={[styles.title, titleStyle]}>{title}</OverflowText>
          ) : (
            <Text style={[styles.title, titleStyle]}>{title}</Text>
          )}
          {subtitle && <OverflowText style={[styles.subtitle, subtitleStyle]}>{subtitle}</OverflowText>}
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
