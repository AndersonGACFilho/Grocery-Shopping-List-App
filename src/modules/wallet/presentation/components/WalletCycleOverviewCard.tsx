import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppCard } from '../../../../shared/components/AppCard';
import { OverflowText } from '../../../../shared/components/OverflowText';
import { theme } from '../../../../shared/theme/theme';

export interface WalletForeignTotal {
  readonly currencyCode: string;
  readonly formattedValue: string;
}

export interface WalletCycleOverviewCardProps {
  readonly cycleLabel: string;
  readonly period: string;
  readonly percentage: number;
  readonly percentageLabel: string;
  readonly spentLabel: string;
  readonly spentValue: string;
  readonly budgetLabel: string;
  readonly budgetValue: string;
  readonly balanceLabel: string;
  readonly balanceValue: string;
  readonly isExceeded: boolean;
  readonly foreignTotals?: readonly WalletForeignTotal[];
}

/** Pure presentation for the active cycle; business formatting stays in the screen. */
export const WalletCycleOverviewCard: React.FC<WalletCycleOverviewCardProps> = ({
  cycleLabel,
  period,
  percentage,
  percentageLabel,
  spentLabel,
  spentValue,
  budgetLabel,
  budgetValue,
  balanceLabel,
  balanceValue,
  isExceeded,
  foreignTotals = [],
}) => {
  const progress = Math.min(100, Math.max(0, percentage));
  const warning = !isExceeded && percentage > 80;
  const statusColor = isExceeded
    ? theme.colors.danger
    : warning
      ? theme.colors.warning
      : theme.colors.primary;

  return (
    <AppCard variant="elevated" style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{cycleLabel}</Text>
          <Text style={styles.period}>{period}</Text>
        </View>
        <AppBadge
          label={`${percentage}% ${percentageLabel}`}
          variant={isExceeded ? 'danger' : warning ? 'warning' : 'primary'}
        />
      </View>

      <Text style={styles.heroLabel}>{spentLabel}</Text>
      <OverflowText style={[styles.heroValue, { color: statusColor }]}>{spentValue}</OverflowText>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: statusColor }]} />
      </View>

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>{budgetLabel}</Text>
          <OverflowText style={styles.metricValue}>{budgetValue}</OverflowText>
        </View>
        <View style={[styles.metric, isExceeded ? styles.metricDanger : styles.metricPositive]}>
          <Text style={[styles.metricLabel, isExceeded && styles.dangerText]}>{balanceLabel}</Text>
          <OverflowText style={[styles.metricValue, isExceeded ? styles.dangerText : styles.positiveText]}>
            {balanceValue}
          </OverflowText>
        </View>
      </View>

      {foreignTotals.map((total) => (
        <View style={styles.foreignTotal} key={total.currencyCode}>
          <Text style={styles.foreignCode}>{total.currencyCode}</Text>
          <Text style={styles.foreignValue}>{total.formattedValue}</Text>
        </View>
      ))}
    </AppCard>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: theme.spacing.lg,
    borderRadius: theme.radius.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  heading: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    ...theme.typography.badge,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  period: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    marginTop: theme.spacing.xs,
  },
  heroLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  heroValue: {
    ...theme.typography.display,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
  },
  progressTrack: {
    height: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    overflow: 'hidden',
    marginBottom: theme.spacing.lg,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  metrics: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  metric: {
    flex: 1,
    minWidth: 0,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  metricPositive: {
    backgroundColor: theme.colors.primaryLight,
  },
  metricDanger: {
    backgroundColor: theme.colors.dangerLight,
  },
  metricLabel: {
    ...theme.typography.badge,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
  },
  metricValue: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  positiveText: {
    color: theme.colors.primaryDark,
  },
  dangerText: {
    color: theme.colors.danger,
  },
  foreignTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: theme.spacing.md,
    paddingTop: theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  foreignCode: {
    ...theme.typography.badge,
    color: theme.colors.textSecondary,
  },
  foreignValue: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
});
