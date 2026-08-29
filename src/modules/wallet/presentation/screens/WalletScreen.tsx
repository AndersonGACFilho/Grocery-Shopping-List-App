import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useWalletStore } from '../useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { AppActionCard } from '../../../../shared/components/AppActionCard';
import { LocalDate } from '../../../../core/date/LocalDate';
import { formatMoney } from '../../../../core/money/Money';
import Cart3Icon from 'react-native-bootstrap-icons/icons/cart3';
import { WalletCycleOverviewCard } from '../components/WalletCycleOverviewCard';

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
  const isExceeded = summary?.isExceeded ?? false;
  const appCurrency = currentCycle?.currencyCode ?? wallet?.currencyCode ?? 'BRL';
  const orderedCategories = [...(summary?.categories ?? [])].sort((a, b) => {
    const aIsAppCurrency = a.currencyCode === appCurrency;
    const bIsAppCurrency = b.currencyCode === appCurrency;
    if (aIsAppCurrency !== bIsAppCurrency) return aIsAppCurrency ? -1 : 1;
    if (a.currencyCode !== b.currencyCode) return (a.currencyCode ?? '').localeCompare(b.currencyCode ?? '');
    return a.categoryName.localeCompare(b.categoryName, i18n.language);
  });
  const cycleCurrency = currentCycle?.currencyCode ?? 'BRL';
  const formatCycleMoney = (cents: number) => formatMoney(cents, i18n.language, cycleCurrency);
  const foreignTotals = (summary?.currencyTotals ?? [])
    .filter((total) => total.currencyCode !== cycleCurrency)
    .map((total) => ({
      currencyCode: total.currencyCode,
      formattedValue: formatMoney(total.totalSpentInCents, i18n.language, total.currencyCode),
    }));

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
        <WalletCycleOverviewCard
          cycleLabel={t('currentCycle', { ns: 'wallet' })}
          period={`${formatCycleDate(currentCycle?.startDate)} → ${formatCycleDate(currentCycle?.endDate)}`}
          percentage={percentage}
          percentageLabel={t('percentageUsed', { ns: 'wallet' })}
          spentLabel={t('spent', { ns: 'wallet' })}
          spentValue={formatCycleMoney(summary?.totalSpentInCents ?? 0)}
          budgetLabel={t('budget', { ns: 'wallet' })}
          budgetValue={formatCycleMoney(currentCycle?.budgetInCents ?? 0)}
          balanceLabel={t(isExceeded ? 'exceeded' : 'remaining', { ns: 'wallet' })}
          balanceValue={formatCycleMoney(
            isExceeded ? summary?.exceededAmountInCents ?? 0 : summary?.remainingBudgetInCents ?? 0,
          )}
          isExceeded={isExceeded}
          foreignTotals={foreignTotals}
        />

        {/* Quick Actions */}
        {onNavigateToPurchase && (
          <AppActionCard
            title={t('startPurchase', { ns: 'wallet' })}
            subtitle={t('startPurchaseSubtitle', { ns: 'wallet' })}
            onPress={onNavigateToPurchase}
            icon={(
              <Cart3Icon
                width={22}
                height={22}
                viewBox="0 0 16 16"
                fill={theme.colors.primaryDark}
                pointerEvents="none"
              />
            )}
          />
        )}

        {/* Categories summary in current cycle */}
        {summary && summary.categories.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>{t('categorySubtotal', { ns: 'history' })}</Text>
            {orderedCategories.map((cat, index) => {
              const startsCurrencySection = index === 0 || orderedCategories[index - 1]?.currencyCode !== cat.currencyCode;
              return (
                <React.Fragment key={`${cat.categoryId}-${cat.currencyCode ?? 'BRL'}`}>
                  {startsCurrencySection && (
                    <Text style={styles.currencySectionTitle}>
                      {cat.currencyCode === appCurrency
                        ? t('appCurrencyCategories', { ns: 'history' })
                        : t('foreignCurrencyCategories', { ns: 'history' })}
                    </Text>
                  )}
                  <View style={styles.categoryRow}>
                    <Text style={styles.categoryName}>{cat.categoryName}</Text>
                    <MoneyText cents={cat.totalSpentInCents} variant="spent" currency={cat.currencyCode} />
                  </View>
                </React.Fragment>
              );
            })}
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
    paddingBottom: theme.layout.tabBarClearance,
  },
  sectionContainer: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.xl,
    padding: theme.spacing.md,
    ...theme.shadows.subtle,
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
  currencySectionTitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  categoryName: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
});
