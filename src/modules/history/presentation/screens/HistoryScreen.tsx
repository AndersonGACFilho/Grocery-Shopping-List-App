import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import FileEarmarkSpreadsheetIcon from 'react-native-bootstrap-icons/icons/file-earmark-spreadsheet';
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
import { OverflowText } from '../../../../shared/components/OverflowText';
import { trimDisplayText } from '../../../../shared/utils/displayText';
import { CycleSummary } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';
import { XlsxExportResult } from '../../../../infrastructure/spreadsheet/XlsxCycleExporter';
import { CurrencyCode } from '../../../../core/money/Money';
import { ExchangeUnavailableReason } from '../../../../core/exchange/ExchangeRate';
import { presentExchangeStatus } from '../../../exchange/presentation/ExchangeStatusPresenter';
import {
  downloadSpreadsheet,
  shareSpreadsheet,
} from '../../../../shared/services/SpreadsheetFileTransfer';

type HistoryAggregation = 'category' | 'purchase';

interface PurchaseGroup {
  readonly id: string;
  readonly date: string;
  readonly time: string;
  readonly totalInCents: number;
  readonly currencyCode: CurrencyCode;
  readonly convertedTotalInMinorUnits?: number | null;
  readonly cycleCurrency?: CurrencyCode;
  readonly conversionStatus?: 'not_required' | 'converted' | 'unavailable';
  readonly conversionUnavailableReason?: ExchangeUnavailableReason | null;
  readonly items: ReadonlyArray<{
    readonly productName: string;
    readonly categoryName: string;
    readonly quantity: number;
          readonly itemTotalInCents: number;
    readonly currencyCode: CurrencyCode;
  }>;
}

function categoryExpansionKey(categoryId: string, currencyCode?: CurrencyCode): string {
  return `${categoryId}-${currencyCode ?? 'BRL'}`;
}

function productExpansionKey(productId: string, currencyCode?: CurrencyCode): string {
  return `${productId}-${currencyCode ?? 'BRL'}`;
}

function groupByPurchase(summary: CycleSummary): ReadonlyArray<PurchaseGroup> {
  if (summary.purchases) {
    const products = new Map(summary.categories.flatMap((category) => category.products.map((product) => [product.productId, { name: product.productName, category: category.categoryName }] as const)));
    return summary.purchases.map((purchase) => ({
      id: purchase.id,
      date: purchase.purchaseDate,
      time: purchase.purchaseTime,
      totalInCents: purchase.originalTotalInMinorUnits ?? purchase.totalInCents,
      currencyCode: (purchase.originalCurrency ?? purchase.currencyCode ?? 'BRL') as CurrencyCode,
      convertedTotalInMinorUnits: purchase.convertedTotalInMinorUnits,
      cycleCurrency: purchase.cycleCurrency,
      conversionStatus: purchase.exchangeConversionStatus,
      conversionUnavailableReason: purchase.exchangeUnavailableReason,
      items: purchase.items.map((item) => {
        const product = products.get(item.productId);
        return { productName: product?.name ?? 'Produto', categoryName: product?.category ?? 'Outros', quantity: item.quantity, itemTotalInCents: item.totalInCents, currencyCode: (purchase.originalCurrency ?? purchase.currencyCode ?? 'BRL') as CurrencyCode };
      }),
    })).sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  }
  const groups = new Map<string, PurchaseGroup>();

  summary.categories.forEach((category) => {
    category.products.forEach((product) => {
      product.occurrences.forEach((occurrence) => {
        const existing = groups.get(occurrence.purchaseId);
        const item = {
          productName: product.productName,
          categoryName: category.categoryName,
          quantity: occurrence.quantity,
          itemTotalInCents: occurrence.itemTotalInCents,
          currencyCode: (occurrence.currencyCode ?? 'BRL') as CurrencyCode,
        };
        groups.set(occurrence.purchaseId, existing
          ? { ...existing, totalInCents: existing.totalInCents + item.itemTotalInCents, items: [...existing.items, item] }
          : { id: occurrence.purchaseId, date: occurrence.purchaseDate, time: occurrence.purchaseTime, totalInCents: item.itemTotalInCents, currencyCode: item.currencyCode, items: [item] });
      });
    });
  });

  return [...groups.values()].sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
}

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
  const [aggregation, setAggregation] = useState<HistoryAggregation>('category');
  const [purchaseToDelete, setPurchaseToDelete] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ purchaseId: string; productId: string } | null>(null);
  const [isDeletingPurchase, setIsDeletingPurchase] = useState(false);
  const [exportResult, setExportResult] = useState<XlsxExportResult | null>(null);
  const [feedback, setFeedback] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    loadHistory(services);
  }, [services, loadHistory]);

  useFocusEffect(React.useCallback(() => {
    void loadHistory(services);
  }, [loadHistory, services]));

  useEffect(() => {
    if (cycles.length > 0 && !selectedCycleId) {
      setSelectedCycleId(cycles[0]?.cycle.id ?? null);
    }
  }, [cycles, selectedCycleId]);

  const activeSummary = cycles.find((c) => c.cycle.id === selectedCycleId) || cycles[0];
  const purchaseGroups = useMemo(
    () => activeSummary ? groupByPurchase(activeSummary) : [],
    [activeSummary]
  );

  const handleExportXlsx = async (cycleSummary: CycleSummary) => {
    try {
      const result = await exportCycleToXlsx(services, cycleSummary.cycle.id, i18n.language);
      setExportResult(result);
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : 'Failed to export XLSX',
        variant: 'error',
      });
    }
  };

  const handleDownloadXlsx = async () => {
    if (!exportResult) return;

    try {
      const path = await downloadSpreadsheet(exportResult);
      setExportResult(null);
      setFeedback({
        title: t('exportSuccess', { ns: 'history' }),
        message: t('downloadSuccess', {
          ns: 'history',
          filename: exportResult.filename,
          path,
        }),
        variant: 'success',
      });
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : t('downloadError', { ns: 'history' }),
        variant: 'error',
      });
    }
  };

  const handleShareXlsx = async () => {
    if (!exportResult) return;

    try {
      await shareSpreadsheet(exportResult);
      setExportResult(null);
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : t('shareError', { ns: 'history' }),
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

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;
    setIsDeletingPurchase(true);
    try {
      await services.deletePurchaseItemUseCase.execute(itemToDelete.purchaseId, itemToDelete.productId);
      setItemToDelete(null);
      await loadHistory(services);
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
                    currency={item.cycle.currencyCode}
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
                <TouchableOpacity
                  style={styles.exportButton}
                  onPress={() => handleExportXlsx(activeSummary)}
                  accessibilityRole="button"
                  accessibilityLabel={t('exportXlsx', { ns: 'history' })}
                >
                  <FileEarmarkSpreadsheetIcon
                    width={24}
                    height={24}
                    viewBox="0 0 16 16"
                    fill={theme.colors.primary}
                    pointerEvents="none"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.summaryRows}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('spent', { ns: 'wallet' })}</Text>
                  <MoneyText cents={activeSummary.totalSpentInCents} variant="spent" currency={activeSummary.cycle.currencyCode} />
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('budget', { ns: 'wallet' })}</Text>
                  <MoneyText cents={activeSummary.cycle.budgetInCents} variant="default" currency={activeSummary.cycle.currencyCode} />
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
                    currency={activeSummary.cycle.currencyCode}
                  />
                </View>
                {(activeSummary.currencyTotals ?? [])
                  .filter((total) => total.currencyCode !== (activeSummary.cycle.currencyCode ?? 'BRL'))
                  .map((total) => (
                    <View style={styles.summaryRow} key={total.currencyCode}>
                      <Text style={styles.summaryLabel}>{t('totalSpent', { ns: 'history' })} ({total.currencyCode})</Text>
                      <MoneyText cents={total.totalSpentInCents} variant="spent" currency={total.currencyCode} />
                    </View>
                  ))}
                {activeSummary.hasPartialConversion && (
                  <Text style={styles.conversionUnavailable}>{t('conversionPartial', { ns: 'history' })}</Text>
                )}
              </View>
            </AppCard>
          )}

          <View style={styles.aggregationSelector}>
            <TouchableOpacity
              style={[styles.aggregationOption, aggregation === 'category' && styles.aggregationOptionActive]}
              onPress={() => setAggregation('category')}
            >
              <Text style={[styles.aggregationText, aggregation === 'category' && styles.aggregationTextActive]}>
                {t('groupByCategory', { ns: 'history' })}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.aggregationOption, aggregation === 'purchase' && styles.aggregationOptionActive]}
              onPress={() => setAggregation('purchase')}
            >
              <Text style={[styles.aggregationText, aggregation === 'purchase' && styles.aggregationTextActive]}>
                {t('groupByPurchase', { ns: 'history' })}
              </Text>
            </TouchableOpacity>
          </View>

          {aggregation === 'category' ? activeSummary?.categories.map((category) => {
            const categoryKey = categoryExpansionKey(category.categoryId, category.currencyCode);
            const isCatExpanded = expandedCategoryIds.has(categoryKey);

            return (
              <AppCard
                key={categoryKey}
                style={styles.categoryCard}
              >
                {/* Category Accordion Header */}
                <TouchableOpacity
                  style={styles.categoryHeader}
                  onPress={() => toggleCategoryExpand(categoryKey)}
                  activeOpacity={0.7}
                >
                  <View style={styles.categoryTitleRow}>
                    <Text style={styles.expandIcon}>{isCatExpanded ? '▼' : '▶'}</Text>
                    <OverflowText style={styles.categoryName}>{trimDisplayText(category.categoryName)}</OverflowText>
                  </View>
                  <MoneyText
                    cents={category.totalSpentInCents}
                    variant="spent"
                    currency={category.currencyCode}
                    overflow
                    overflowContainerStyle={styles.categoryTotalContainer}
                    style={styles.categoryTotalText}
                  />
                </TouchableOpacity>

                {/* Expanded Products under Category */}
                {isCatExpanded && (
                  <View style={styles.productsList}>
                    {category.products.map((product) => {
                      const productKey = productExpansionKey(product.productId, product.currencyCode);
                      const isProdExpanded = expandedProductIds.has(productKey);

                      return (
                        <View
                          key={productKey}
                          style={styles.productBlock}
                        >
                          <TouchableOpacity
                            style={styles.productHeader}
                            onPress={() => toggleProductExpand(productKey)}
                            activeOpacity={0.7}
                          >
                            <View style={styles.productTitleRow}>
                              <Text style={styles.expandSubIcon}>
                                {isProdExpanded ? '▾' : '▸'}
                              </Text>
                              <View style={styles.productTitleText}>
                                <OverflowText style={styles.productName}>{trimDisplayText(product.productName)}</OverflowText>
                                <Text style={styles.productQty}>
                                  {t('totalQty', { ns: 'history' })}: {product.totalQuantity} •{' '}
                                  {t('occurrences', { ns: 'history', count: product.occurrences.length })}
                                </Text>
                              </View>
                            </View>
                            <View style={styles.productTotalContainer}>
                              <MoneyText
                                cents={product.totalSpentInCents}
                                variant="default"
                                currency={product.currencyCode}
                                numberOfLines={1}
                                ellipsizeMode="tail"
                                adjustsFontSizeToFit
                                minimumFontScale={0.75}
                                style={styles.productTotalText}
                              />
                            </View>
                          </TouchableOpacity>

                          {/* Expanded Individual Purchase Occurrences */}
                          {isProdExpanded && (
                            <View style={styles.occurrencesContainer}>
                              {product.occurrences.map((occ, occIdx) => (
                                <View key={occIdx} style={styles.occurrenceRow}>
                                  <View style={styles.occurrenceInfo}>
                                    <Text style={styles.occurrenceDate}>
                                      {LocalDate.parse(occ.purchaseDate).formatDisplay(i18n.language)}{' '}
                                      - {occ.purchaseTime}
                                    </Text>
                                    <Text style={styles.occurrenceDetails}>
                                      {occ.quantity} × <MoneyText cents={occ.unitPriceInCents} currency={occ.currencyCode} variant="neutral" />
                                    </Text>
                                  </View>
                                  <View style={styles.occurrenceActions}>
                                    <MoneyText cents={occ.itemTotalInCents} variant="spent" currency={occ.currencyCode} />
                                    <TouchableOpacity
                                      onPress={() => occ.productId && setItemToDelete({ purchaseId: occ.purchaseId, productId: occ.productId })}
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
          }) : purchaseGroups.map((purchase) => (
            <AppCard key={purchase.id} style={styles.purchaseCard}>
              <View style={styles.purchaseHeader}>
                <View>
                  <Text style={styles.purchaseTitle}>{t('purchase', { ns: 'history' })}</Text>
                  <Text style={styles.purchaseDate}>
                    {LocalDate.parse(purchase.date).formatDisplay(i18n.language)} · {purchase.time}
                  </Text>
                </View>
                <View style={styles.occurrenceActions}>
                  <MoneyText cents={purchase.totalInCents} variant="spent" currency={purchase.currencyCode} />
                  {purchase.convertedTotalInMinorUnits != null && purchase.cycleCurrency && (
                    <MoneyText cents={purchase.convertedTotalInMinorUnits} variant="neutral" currency={purchase.cycleCurrency} style={styles.convertedMoney} />
                  )}
                  <TouchableOpacity
                    onPress={() => setPurchaseToDelete(purchase.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('deletePurchase', { ns: 'history' })}
                    style={styles.deletePurchaseButton}
                  >
                    <Text style={styles.deletePurchaseIcon}>×</Text>
                  </TouchableOpacity>
                </View>
              </View>
              {(() => {
                const messageKey = presentExchangeStatus(purchase.conversionStatus, purchase.conversionUnavailableReason);
                return messageKey ? <Text style={styles.conversionUnavailable}>{t(messageKey, { ns: 'history' })}</Text> : null;
              })()}
              {purchase.items.map((item, index) => (
                <View key={`${purchase.id}-${index}`} style={styles.purchaseItemRow}>
                  <View style={styles.purchaseItemText}>
                    <OverflowText style={styles.purchaseItemName}>{trimDisplayText(item.productName)}</OverflowText>
                    <Text style={styles.purchaseItemDetails}>{item.categoryName} · {item.quantity}×</Text>
                  </View>
                  <MoneyText cents={item.itemTotalInCents} variant="default" currency={item.currencyCode} />
                </View>
              ))}
            </AppCard>
          ))}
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

      <AppModal
        visible={itemToDelete !== null}
        title={t('deleteItem', { ns: 'history' })}
        onClose={() => !isDeletingPurchase && setItemToDelete(null)}
      >
        <Text style={styles.confirmMessage}>{t('deleteItemConfirm', { ns: 'history' })}</Text>
        <View style={styles.confirmActions}>
          <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" disabled={isDeletingPurchase} onPress={() => setItemToDelete(null)} style={styles.confirmButton} />
          <AppButton title={t('actions.delete', { ns: 'common' })} variant="danger" loading={isDeletingPurchase} onPress={handleDeleteItem} style={styles.confirmButton} />
        </View>
      </AppModal>

      <AppModal
        visible={exportResult !== null}
        title={t('exportXlsx', { ns: 'history' })}
        onClose={() => setExportResult(null)}
      >
        <Text style={styles.exportPrompt}>{t('exportPrompt', { ns: 'history' })}</Text>
        <View style={styles.exportActions}>
          <AppButton
            title={t('download', { ns: 'history' })}
            variant="outline"
            onPress={handleDownloadXlsx}
            style={styles.exportAction}
          />
          <AppButton
            title={t('actions.share', { ns: 'common' })}
            onPress={handleShareXlsx}
            style={styles.exportAction}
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
  exportButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  exportPrompt: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.md,
  },
  exportActions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  exportAction: {
    flex: 1,
  },
  aggregationSelector: {
    flexDirection: 'row',
    backgroundColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    padding: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  aggregationOption: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.sm,
  },
  aggregationOptionActive: {
    backgroundColor: theme.colors.surface,
  },
  aggregationText: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
  },
  aggregationTextActive: {
    color: theme.colors.primaryDark,
  },
  purchaseCard: {
    padding: 0,
    overflow: 'hidden',
    marginBottom: theme.spacing.sm,
  },
  purchaseHeader: {
    padding: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
  },
  purchaseTitle: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  purchaseDate: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  convertedMoney: { ...theme.typography.caption, marginTop: 2 },
  conversionUnavailable: { ...theme.typography.caption, color: theme.colors.textMuted, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
  purchaseItemRow: {
    minHeight: 52,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  purchaseItemName: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  purchaseItemText: {
    flex: 1,
    minWidth: 0,
    marginRight: theme.spacing.sm,
  },
  purchaseItemDetails: {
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
    flex: 1,
    minWidth: 0,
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
  categoryTotalContainer: {
    width: 90,
    flexShrink: 0,
    marginLeft: theme.spacing.sm,
    alignItems: 'flex-end',
  },
  categoryTotalText: {
    ...theme.typography.bodyBold,
    textAlign: 'right',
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
    flex: 1,
    minWidth: 0,
  },
  productTitleText: {
    flex: 1,
    minWidth: 0,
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
  productTotalContainer: {
    width: 104,
    minWidth: 0,
    flexShrink: 0,
    alignItems: 'flex-end',
    marginLeft: theme.spacing.sm,
  },
  productTotalText: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
    maxWidth: '100%',
    textAlign: 'right',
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
  occurrenceInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: theme.spacing.sm,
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
