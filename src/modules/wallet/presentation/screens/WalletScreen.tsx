import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useWalletStore } from '../useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { LocalDate } from '../../../../core/date/LocalDate';

export interface WalletScreenProps {
  readonly onNavigateToPurchase?: () => void;
  readonly onNavigateToHistory?: () => void;
}

export const WalletScreen: React.FC<WalletScreenProps> = ({
  onNavigateToPurchase,
}) => {
  const { t, i18n } = useTranslation(['wallet', 'common']);
  const services = useAppServices();
  const { wallet, currentCycle, summary, isLoading, loadWallet } = useWalletStore();

  useEffect(() => {
    loadWallet(services);
  }, [services, loadWallet]);

  useFocusEffect(React.useCallback(() => {
    void loadWallet(services);
  }, [loadWallet, services]));

  const onRefresh = () => {
    loadWallet(services);
  };

  const formatCycleDate = (isoDate?: string): string => {
    if (!isoDate) return '';
    try {
      return LocalDate.parse(isoDate).formatDisplay(i18n.language);
    } catch {
      return isoDate;
    }
  };

  const percentage = summary?.percentageUsed ?? 0;
  const progressClamped = Math.min(100, Math.max(0, percentage));
  const isExceeded = summary?.isExceeded ?? false;

  return (
    <View style={styles.container}>
      <AppHeader
        title={wallet?.name || t('title', { ns: 'wallet' })}
        subtitle={`${t('cycleStartDay', { ns: 'wallet' })}: ${t('day', { ns: 'wallet' })} ${wallet?.cycleStartDay || 10}`}
        showLanguageSelector
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* Current Cycle Banner */}
        <AppCard style={styles.cycleCard}>
          <View style={styles.cycleHeader}>
            <Text style={styles.cycleBadgeTitle}>{t('currentCycle', { ns: 'wallet' })}</Text>
            <AppBadge
              label={`${percentage}% ${t('percentageUsed', { ns: 'wallet' })}`}
              variant={isExceeded ? 'danger' : percentage > 80 ? 'warning' : 'primary'}
            />
          </View>

          <Text style={styles.cycleDates}>
            {formatCycleDate(currentCycle?.startDate)} → {formatCycleDate(currentCycle?.endDate)}
          </Text>

          {/* Progress Bar */}
          <View style={styles.progressBarBackground}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${progressClamped}%`,
                  backgroundColor: isExceeded
                    ? theme.colors.danger
                    : percentage > 80
                    ? theme.colors.warning
                    : theme.colors.primary,
                },
              ]}
            />
          </View>

          {/* Financial Breakdown */}
          <View style={styles.metricsGrid}>
            <View style={styles.metricColumn}>
              <Text style={styles.metricLabel}>{t('spent', { ns: 'wallet' })}</Text>
              <MoneyText
                cents={summary?.totalSpentInCents ?? 0}
                variant="spent"
                currency={currentCycle?.currencyCode}
                style={styles.metricValue}
              />
            </View>

            <View style={styles.metricColumn}>
              <Text style={styles.metricLabel}>{t('budget', { ns: 'wallet' })}</Text>
              <MoneyText
                cents={currentCycle?.budgetInCents ?? 0}
                variant="default"
                currency={currentCycle?.currencyCode}
                style={styles.metricValue}
              />
            </View>
          </View>

          {/* Remaining or Exceeded Status */}
          <View
            style={[
              styles.statusBanner,
              isExceeded ? styles.statusBannerExceeded : styles.statusBannerAvailable,
            ]}
          >
            <Text
              style={[
                styles.statusBannerText,
                isExceeded ? styles.statusTextExceeded : styles.statusTextAvailable,
              ]}
            >
              {isExceeded
                ? `${t('exceeded', { ns: 'wallet' })}: `
                : `${t('remaining', { ns: 'wallet' })}: `}
            </Text>
            <MoneyText
              cents={isExceeded ? summary?.exceededAmountInCents ?? 0 : summary?.remainingBudgetInCents ?? 0}
              variant={isExceeded ? 'exceeded' : 'remaining'}
              currency={currentCycle?.currencyCode}
              style={styles.statusValue}
            />
          </View>
          {(summary?.currencyTotals ?? [])
            .filter((total) => total.currencyCode !== (currentCycle?.currencyCode ?? 'BRL'))
            .map((total) => (
              <View style={styles.foreignCurrencyRow} key={total.currencyCode}>
                <Text style={styles.metricLabel}>{total.currencyCode}</Text>
                <MoneyText cents={total.totalSpentInCents} variant="spent" currency={total.currencyCode} />
              </View>
            ))}
        </AppCard>

        {/* Quick Actions */}
        {onNavigateToPurchase && (
          <TouchableOpacity
            style={styles.actionCard}
            onPress={onNavigateToPurchase}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <View style={styles.actionIconContainer}>
              <Text style={styles.actionIcon}>🛒</Text>
            </View>
            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>{t('nav.purchase', { ns: 'common' })}</Text>
              <Text style={styles.actionSubtitle}>
                {t('checklistSubtitle', { ns: 'purchase' })}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        )}

        {/* Categories summary in current cycle */}
        {summary && summary.categories.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>{t('categorySubtotal', { ns: 'history' })}</Text>
            {summary.categories.map((cat) => (
              <View key={`${cat.categoryId}-${cat.currencyCode ?? 'BRL'}`} style={styles.categoryRow}>
                <Text style={styles.categoryName}>{cat.categoryName}</Text>
                <MoneyText cents={cat.totalSpentInCents} variant="spent" currency={cat.currencyCode} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.xxl,
  },
  cycleCard: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
  },
  cycleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  cycleBadgeTitle: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  cycleDates: {
    ...theme.typography.h2,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.md,
  },
  progressBarBackground: {
    height: 10,
    backgroundColor: theme.colors.borderLight,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: theme.spacing.lg,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.md,
  },
  metricColumn: {
    flex: 1,
  },
  metricLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
  },
  metricValue: {
    ...theme.typography.h2,
  },
  statusBanner: {
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBannerAvailable: {
    backgroundColor: theme.colors.primaryLight,
  },
  statusBannerExceeded: {
    backgroundColor: theme.colors.dangerLight,
  },
  statusBannerText: {
    ...theme.typography.bodyBold,
  },
  statusTextAvailable: {
    color: theme.colors.primaryDark,
  },
  statusTextExceeded: {
    color: theme.colors.danger,
  },
  statusValue: {
    ...theme.typography.h3,
  },
  foreignCurrencyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  actionCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
  },
  actionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  actionIcon: {
    fontSize: 24,
  },
  actionTextContainer: {
    flex: 1,
  },
  actionTitle: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  actionSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  chevron: {
    fontSize: 24,
    color: theme.colors.textMuted,
  },
  sectionContainer: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  categoryName: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
});
