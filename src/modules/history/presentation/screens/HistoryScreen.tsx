import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useHistoryStore } from '../useHistoryStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { CycleSummary } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';

export const HistoryScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['history', 'common', 'wallet']);
  const services = useAppServices();

  const {
    cycles,
    isLoading,
    expandedCategoryIds,
    expandedProductIds,
    loadHistory,
    toggleCategoryExpand,
    toggleProductExpand,
    exportCycleToXlsx,
  } = useHistoryStore();

  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [purchaseToDelete, setPurchaseToDelete] = useState<string | null>(null);
  const [isDeletingPurchase, setIsDeletingPurchase] = useState(false);
  const [feedback, setFeedback] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    loadHistory(services);
  }, [services, loadHistory]);

  useEffect(() => {
    if (cycles.length > 0 && !selectedCycleId) {
      setSelectedCycleId(cycles[0]?.cycle.id ?? null);
    }
  }, [cycles, selectedCycleId]);

  const activeSummary = cycles.find((c) => c.cycle.id === selectedCycleId) || cycles[0];

  const handleExportXlsx = async (cycleSummary: CycleSummary) => {
    try {
      const result = await exportCycleToXlsx(services, cycleSummary.cycle.id, i18n.language);
      setFeedback({
        title: t('exportSuccess', { ns: 'history' }),
        message: `${result.filename}\n(${result.binaryData.length} bytes gerados com sucesso)`,
        variant: 'success',
      });
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : 'Failed to export XLSX',
        variant: 'error',
      });
    }
  };

  const handleDeletePurchase = async () => {
    if (!purchaseToDelete) return;

    setIsDeletingPurchase(true);
    try {
      await services.deletePurchaseUseCase.execute(purchaseToDelete);
      setPurchaseToDelete(null);
      await loadHistory(services);
      setFeedback({
        title: t('purchaseDeletedTitle', { ns: 'history' }),
        message: t('purchaseDeletedMessage', { ns: 'history' }),
        variant: 'success',
      });
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : t('purchaseDeleteError', { ns: 'history' }),
        variant: 'error',
      });
    } finally {
      setIsDeletingPurchase(false);
    }
  };

  const formatCycleDate = (iso?: string): string => {
    if (!iso) return '';
    try {
      return LocalDate.parse(iso).formatDisplay(i18n.language);
    } catch {
      return iso;
    }
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'history' })}
        subtitle={t('cycleHeader', { ns: 'history' })}
      />

      {cycles.length === 0 ? (
        <EmptyStateView message={t('noHistory', { ns: 'history' })} />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isLoading}
              onRefresh={() => loadHistory(services)}
              colors={[theme.colors.primary]}
            />
          }
        >
          {/* Cycle Selector Horizontal Scroll */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cycleTabsContainer}
          >
            {cycles.map((item, idx) => {
              const isSelected = activeSummary?.cycle.id === item.cycle.id;
              const isCurrent = idx === 0;

              return (
                <TouchableOpacity
                  key={item.cycle.id}
                  style={[styles.cycleTab, isSelected && styles.cycleTabSelected]}
                  onPress={() => setSelectedCycleId(item.cycle.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cycleTabHeader}>
                    <Text style={[styles.cycleTabTitle, isSelected && styles.cycleTabTitleSelected]}>
                      {isCurrent ? `${t('currentCycle', { ns: 'wallet' })}` : `Ciclo`}
                    </Text>
                    {isCurrent && <AppBadge label="Ativo" variant="primary" />}
                  </View>
                  <Text style={[styles.cycleTabDates, isSelected && styles.cycleTabDatesSelected]}>
                    {formatCycleDate(item.cycle.startDate)} → {formatCycleDate(item.cycle.endDate)}
                  </Text>
                  <MoneyText
                    cents={item.totalSpentInCents}
                    variant={isSelected ? 'spent' : 'neutral'}
                    style={styles.cycleTabMoney}
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Active Cycle Summary Card */}
          {activeSummary && (
            <AppCard style={styles.summaryCard}>
              <View style={styles.summaryCardHeader}>
                <View>
                  <Text style={styles.summaryTitle}>{t('cycleSummary', { ns: 'history' })}</Text>
                  <Text style={styles.summaryDates}>
                    {formatCycleDate(activeSummary.cycle.startDate)} →{' '}
                    {formatCycleDate(activeSummary.cycle.endDate)}
                  </Text>
                </View>
                <AppButton
                  title={t('exportXlsx', { ns: 'history' })}
                  size="sm"
                  variant="outline"
                  onPress={() => handleExportXlsx(activeSummary)}
                />
              </View>

              <View style={styles.summaryRows}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('spent', { ns: 'wallet' })}</Text>
                  <MoneyText cents={activeSummary.totalSpentInCents} variant="spent" />
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('budget', { ns: 'wallet' })}</Text>
                  <MoneyText cents={activeSummary.cycle.budgetInCents} variant="default" />
                </View>
                <View style={[styles.summaryRow, styles.summaryRowLast]}>
                  <Text style={styles.summaryLabel}>
                    {activeSummary.isExceeded
                      ? t('exceeded', { ns: 'wallet' })
                      : t('remaining', { ns: 'wallet' })}
                  </Text>
                  <MoneyText
                    cents={
                      activeSummary.isExceeded
                        ? activeSummary.exceededAmountInCents
                        : activeSummary.remainingBudgetInCents
                    }
                    variant={activeSummary.isExceeded ? 'exceeded' : 'remaining'}
                  />
                </View>
              </View>
            </AppCard>
          )}

          {/* Category Hierarchy Accordion */}
          {activeSummary?.categories.map((category) => {
            const isCatExpanded = expandedCategoryIds.has(category.categoryId);

            return (
              <AppCard key={category.categoryId} style={styles.categoryCard}>
                {/* Category Accordion Header */}
                <TouchableOpacity
                  style={styles.categoryHeader}
                  onPress={() => toggleCategoryExpand(category.categoryId)}
                  activeOpacity={0.7}
                >
                  <View style={styles.categoryTitleRow}>
                    <Text style={styles.expandIcon}>{isCatExpanded ? '▼' : '▶'}</Text>
                    <Text style={styles.categoryName}>{category.categoryName}</Text>
                  </View>
                  <MoneyText cents={category.totalSpentInCents} variant="spent" />
                </TouchableOpacity>

                {/* Expanded Products under Category */}
                {isCatExpanded && (
                  <View style={styles.productsList}>
                    {category.products.map((product) => {
                      const isProdExpanded = expandedProductIds.has(product.productId);

                      return (
                        <View key={product.productId} style={styles.productBlock}>
                          <TouchableOpacity
                            style={styles.productHeader}
                            onPress={() => toggleProductExpand(product.productId)}
                            activeOpacity={0.7}
                          >
                            <View style={styles.productTitleRow}>
                              <Text style={styles.expandSubIcon}>
                                {isProdExpanded ? '▾' : '▸'}
                              </Text>
                              <View>
                                <Text style={styles.productName}>{product.productName}</Text>
                                <Text style={styles.productQty}>
                                  {t('totalQty', { ns: 'history' })}: {product.totalQuantity} •{' '}
                                  {product.occurrences.length} {t('occurrences', { ns: 'history' })}
                                </Text>
                              </View>
                            </View>
                            <MoneyText cents={product.totalSpentInCents} variant="default" />
                          </TouchableOpacity>

                          {/* Expanded Individual Purchase Occurrences */}
                          {isProdExpanded && (
                            <View style={styles.occurrencesContainer}>
                              {product.occurrences.map((occ, occIdx) => (
                                <View key={occIdx} style={styles.occurrenceRow}>
                                  <View>
                                    <Text style={styles.occurrenceDate}>
                                      {LocalDate.parse(occ.purchaseDate).formatDisplay(i18n.language)}{' '}
                                      - {occ.purchaseTime}
                                    </Text>
                                    <Text style={styles.occurrenceDetails}>
                                      {occ.quantity} × {(occ.unitPriceInCents / 100).toFixed(2)}
                                    </Text>
                                  </View>
                                  <View style={styles.occurrenceActions}>
                                    <MoneyText cents={occ.itemTotalInCents} variant="spent" />
                                    <TouchableOpacity
                                      onPress={() => setPurchaseToDelete(occ.purchaseId)}
                                      accessibilityRole="button"
                                      accessibilityLabel={t('deletePurchase', { ns: 'history' })}
                                      style={styles.deletePurchaseButton}
                                    >
                                      <Text style={styles.deletePurchaseIcon}>×</Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </AppCard>
            );
          })}
        </ScrollView>
      )}

      <AppModal
        visible={purchaseToDelete !== null}
        title={t('deletePurchase', { ns: 'history' })}
        onClose={() => !isDeletingPurchase && setPurchaseToDelete(null)}
      >
        <Text style={styles.confirmMessage}>{t('deletePurchaseConfirm', { ns: 'history' })}</Text>
        <View style={styles.confirmActions}>
          <AppButton
            title={t('actions.cancel', { ns: 'common' })}
            variant="secondary"
            disabled={isDeletingPurchase}
            onPress={() => setPurchaseToDelete(null)}
            style={styles.confirmButton}
          />
          <AppButton
            title={t('actions.delete', { ns: 'common' })}
            variant="danger"
            loading={isDeletingPurchase}
            onPress={handleDeletePurchase}
            style={styles.confirmButton}
          />
        </View>
      </AppModal>

      <AppFeedbackModal
        visible={feedback !== null}
        title={feedback?.title ?? ''}
        message={feedback?.message ?? ''}
        variant={feedback?.variant ?? 'success'}
        closeLabel={t('actions.close', { ns: 'common' })}
        onClose={() => setFeedback(null)}
      />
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
  cycleTabsContainer: {
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  cycleTab: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    minWidth: 190,
  },
  cycleTabSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: '#F0FDF4',
  },
  cycleTabHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cycleTabTitle: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
  },
  cycleTabTitleSelected: {
    color: theme.colors.primaryDark,
  },
  cycleTabDates: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  cycleTabDatesSelected: {
    color: theme.colors.primaryDark,
  },
  cycleTabMoney: {
    ...theme.typography.captionMedium,
  },
  summaryCard: {
    padding: theme.spacing.lg,
  },
  summaryCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  summaryTitle: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  summaryDates: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  summaryRows: {
    backgroundColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    overflow: 'hidden',
  },
  summaryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  summaryRowLast: {
    borderBottomWidth: 0,
  },
  summaryLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  categoryCard: {
    padding: 0,
    overflow: 'hidden',
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
  },
  categoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expandIcon: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginRight: theme.spacing.sm,
  },
  categoryName: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  productsList: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
    paddingLeft: theme.spacing.md,
    backgroundColor: '#FAFAFA',
  },
  productBlock: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  productHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    paddingLeft: 0,
  },
  productTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expandSubIcon: {
    fontSize: 14,
    color: theme.colors.textMuted,
    marginRight: theme.spacing.sm,
  },
  productName: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  productQty: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  occurrencesContainer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  occurrenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  occurrenceActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  deletePurchaseButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.dangerLight,
  },
  deletePurchaseIcon: {
    color: theme.colors.danger,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 24,
  },
  occurrenceDate: {
    ...theme.typography.captionMedium,
    color: theme.colors.textPrimary,
  },
  occurrenceDetails: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  confirmMessage: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    lineHeight: 22,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  confirmButton: {
    flex: 1,
  },
});
