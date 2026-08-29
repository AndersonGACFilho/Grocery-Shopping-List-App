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
        <View style={styles.topRow}>
          {leftAction && <View style={styles.leftActionContainer}>{leftAction}</View>}
          <View style={styles.titleContainer}>
            {titleOverflow ? (
              <OverflowText style={[styles.title, titleStyle]}>{title}</OverflowText>
            ) : (
              <Text style={[styles.title, titleStyle]}>{title}</Text>
            )}
          </View>
          {rightAction && <View style={styles.actionContainer}>{rightAction}</View>}
          {showLanguageSelector && (
            <View style={styles.languageContainer}>
              <AppLanguageSelector />
            </View>
          )}
        </View>
        {subtitle ? <Text style={[styles.subtitle, subtitleStyle]}>{subtitle}</Text> : null}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...theme.typography.h1,
    color: theme.colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    ...theme.typography.body,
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
