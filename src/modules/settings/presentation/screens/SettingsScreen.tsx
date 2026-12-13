import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useTranslation } from 'react-i18next';
import { useAppServices, useInitialSetupControls } from '../../../../app/providers/AppServicesProvider';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { MoneyInCents } from '../../../../core/money/Money';
import {
  ImportPreviewSummary,
  ImportExecutionResult,
} from '../../../../core/domain/backup/BackupTypes';
import { LocalDate } from '../../../../core/date/LocalDate';
import { UI_SCALE_OPTIONS, useUiScale } from '../../../../app/providers/UiScaleProvider';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { CURRENCY_METADATA, CurrencyCode } from '../../../../core/money/Money';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { useUsageGuide } from '../../../../app/providers/UsageGuideProvider';
import { MarketSettingsCard } from '../../../markets/presentation/components/MarketSettingsCard';
import { UpdatesCard } from '../../../updates/presentation/components/UpdatesCard';
import { TestDatabaseCard } from '../components/TestDatabaseCard';

export const SettingsScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['settings', 'common', 'wallet']);
  const services = useAppServices();
  const { reopenInitialSetup } = useInitialSetupControls();
  const { scale, setScale } = useUiScale();
  const { currency, setCurrency } = useCurrency();
  const { wallet, loadWallet, updateConfig } = useWalletStore();
  const { openGuide } = useUsageGuide();

  // Form state
  const [walletName, setWalletName] = useState(wallet?.name || 'Groceries');
  const [defaultBudgetInCents, setDefaultBudgetInCents] = useState<MoneyInCents>(
    wallet?.defaultBudgetInCents ?? 120000
  );
  const [cycleStartDay, setCycleStartDay] = useState(
    wallet?.cycleStartDay ? String(wallet.cycleStartDay) : '10'
  );
  const [isSavingWallet, setIsSavingWallet] = useState(false);
  const [isCurrencySelectorOpen, setIsCurrencySelectorOpen] = useState(false);
  const [currencySearch, setCurrencySearch] = useState('');

  // Backup & Import state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExportOptionsOpen, setIsExportOptionsOpen] = useState(false);
  const [exportedJson, setExportedJson] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreviewSummary | null>(null);
  const [importResult, setImportResult] = useState<ImportExecutionResult | null>(null);
  const [isExecutingImport, setIsExecutingImport] = useState(false);
  const [isClearDataModalOpen, setIsClearDataModalOpen] = useState(false);
  const [isClearingData, setIsClearingData] = useState(false);
  const [feedback, setFeedback] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);

  const handleReopenInitialSetup = async () => {
    await reopenInitialSetup();
  };

  useEffect(() => {
    loadWallet(services);
  }, [services, loadWallet]);

  useEffect(() => {
    if (wallet) {
      setWalletName(wallet.name);
      setDefaultBudgetInCents(wallet.defaultBudgetInCents);
      setCycleStartDay(String(wallet.cycleStartDay));
    }
  }, [wallet]);

  const handleSaveWalletConfig = async () => {
    const day = parseInt(cycleStartDay, 10);
    if (isNaN(day) || day < 1 || day > 31) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: t('INVALID_CYCLE_START_DAY', { ns: 'errors' }), variant: 'error' });
      return;
    }

    const budgetCents = defaultBudgetInCents;
    if (budgetCents < 0) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: t('INVALID_BUDGET', { ns: 'errors' }), variant: 'error' });
      return;
    }

    setIsSavingWallet(true);
    try {
      await updateConfig(services, {
        name: walletName,
        defaultBudgetInCents: budgetCents,
        cycleStartDay: day,
        currencyCode: currency,
      });
      setFeedback({ title: 'Sucesso', message: 'Configurações da carteira salvas com sucesso!', variant: 'success' });
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : 'Falha ao salvar', variant: 'error' });
    } finally {
      setIsSavingWallet(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const result = await services.exportBackupJsonUseCase.execute('device-current');
      setExportedJson(result.jsonString);
      setIsExportOptionsOpen(true);
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : 'Falha ao exportar backup', variant: 'error' });
    }
  };

  const handleShareBackup = async () => {
    try {
      await Share.share({ title: t('exportBackupAction', { ns: 'settings' }), message: exportedJson });
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : 'Falha ao encaminhar backup', variant: 'error' });
    }
  };

  const handleCopyBackup = () => {
    Clipboard.setString(exportedJson);
    setFeedback({ title: t('backupCopiedTitle', { ns: 'settings' }), message: t('backupCopiedMessage', { ns: 'settings' }), variant: 'success' });
  };

  const handleAnalyzeImport = async () => {
    if (!importJsonText.trim()) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: 'Por favor, insira o JSON de backup.', variant: 'error' });
      return;
    }

    try {
      const preview = await services.previewImportUseCase.execute(importJsonText);
      setImportPreview(preview);
    } catch (err: unknown) {
      setFeedback({ title: 'Erro no backup', message: err instanceof Error ? err.message : 'Arquivo de backup inválido', variant: 'error' });
    }
  };

  const handleExecuteImport = async () => {
    setIsExecutingImport(true);
    try {
      const result = await services.executeImportUseCase.execute(importJsonText);
      setImportResult(result);
      setImportPreview(null);
      await loadWallet(services);
    } catch (err: unknown) {
      setFeedback({ title: 'Erro na importação', message: err instanceof Error ? err.message : 'Falha ao importar', variant: 'error' });
    } finally {
      setIsExecutingImport(false);
    }
  };

  const handleClearAllProductData = async () => {
    setIsClearingData(true);
    try {
      await services.clearAllProductDataUseCase.execute();
      setIsClearDataModalOpen(false);
      await loadWallet(services);
      setFeedback({ title: t('clearDataSuccessTitle', { ns: 'settings' }), message: t('clearDataSuccessMessage', { ns: 'settings' }), variant: 'success' });
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : t('clearDataError', { ns: 'settings' }), variant: 'error' });
    } finally {
      setIsClearingData(false);
    }
  };

  const formatDateDisplay = (iso?: string | null): string => {
    if (!iso) return '-';
    try {
      return LocalDate.parse(iso).formatDisplay(i18n.language);
    } catch {
      return iso;
    }
  };

  const selectedCurrency = CURRENCY_METADATA[currency];
  const matchingCurrencies = (Object.keys(CURRENCY_METADATA) as CurrencyCode[]).filter((code) => {
    const query = currencySearch.trim().toLocaleLowerCase();
    if (!query) return true;
    const metadata = CURRENCY_METADATA[code];
    return `${code} ${metadata.name} ${metadata.symbol}`.toLocaleLowerCase().includes(query);
  });

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'settings' })}
        subtitle={t('subtitle', { ns: 'settings' })}
        showLanguageSelector
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <AppCard>
          <Text style={styles.sectionTitle}>{t('accessibilitySection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>{t('interfaceScaleHint', { ns: 'settings' })}</Text>
          <View style={styles.scaleOptions}>
            {UI_SCALE_OPTIONS.map((option) => (
              <AppButton
                key={option}
                title={`${Math.round(option * 100)}%`}
                variant={scale === option ? 'primary' : 'secondary'}
                onPress={() => setScale(option).catch(() => undefined)}
                accessibilityLabel={t('interfaceScaleOption', {
                  ns: 'settings',
                  percentage: Math.round(option * 100),
                })}
                style={styles.scaleOption}
              />
            ))}
          </View>
        </AppCard>

        <AppCard>
          <Text style={styles.sectionTitle}>{t('currencySection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>{t('currencyHint', { ns: 'settings' })}</Text>
          <TouchableOpacity
            style={styles.currencySelector}
            onPress={() => {
              setCurrencySearch('');
              setIsCurrencySelectorOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('currencySection', { ns: 'settings' })}
          >
            <Text style={styles.currencySelectorValue}>
              {`${selectedCurrency.name} — ${currency} — ${selectedCurrency.symbol}`}
            </Text>
            <Text style={styles.currencySelectorChevron}>⌄</Text>
          </TouchableOpacity>
        </AppCard>

        {/* Wallet & Cycle Configuration */}
        <AppCard>
          <Text style={styles.sectionTitle}>{t('walletSection', { ns: 'settings' })}</Text>

          <AppInput
            label={t('walletName', { ns: 'settings' })}
            value={walletName}
            onChangeText={setWalletName}
          />

          <AppCurrencyInput
            label={t('defaultBudget', { ns: 'settings' })}
            valueInCents={defaultBudgetInCents}
            onChangeCents={setDefaultBudgetInCents}
            currency={currency}
            locale={i18n.language}
          />

          <AppInput
            label={t('cycleStartDay', { ns: 'settings' })}
            value={cycleStartDay}
            onChangeText={setCycleStartDay}
            keyboardType="numeric"
            helperText={t('cycleDayNote', { ns: 'settings' })}
          />

          <AppButton
            title={t('actions.save', { ns: 'common' })}
            onPress={handleSaveWalletConfig}
            loading={isSavingWallet}
            style={styles.saveBtn}
          />
        </AppCard>

        <MarketSettingsCard />

        <UpdatesCard />

        {/* Backup and Inter-Device Sync */}
        <AppCard>
          <Text style={styles.sectionTitle}>{t('backupSection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>
            {t('backupHint', { ns: 'settings' })}
          </Text>

          <View style={styles.backupActionsRow}>
            <AppButton
              title={t('exportBackupAction', { ns: 'settings' })}
              variant="ghost"
              onPress={handleExportBackup}
              style={styles.backupBtn}
            />
            <AppButton
              title={t('importBackupAction', { ns: 'settings' })}
              onPress={() => {
                setImportJsonText('');
                setImportPreview(null);
                setImportResult(null);
                setIsImportModalOpen(true);
              }}
              style={styles.backupBtn}
            />
          </View>
        </AppCard>
        <AppCard>
          <Text style={styles.sectionTitle}>{t('usageGuideSection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>{t('usageGuideHint', { ns: 'settings' })}</Text>
          <AppButton
            title={t('openUsageGuide', { ns: 'settings' })}
            variant="ghost"
            onPress={openGuide}
          />
        </AppCard>
        <AppCard>
          <Text style={styles.sectionTitle}>{t('clearDataSection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>{t('clearDataHint', { ns: 'settings' })}</Text>
          <AppButton
            title={t('clearDataAction', { ns: 'settings' })}
            variant="danger"
            onPress={() => setIsClearDataModalOpen(true)}
          />
        </AppCard>
        {__DEV__ && (
          <AppCard>
            <Text style={styles.sectionTitle}>{t('debugSection', { ns: 'settings' })}</Text>
            <AppButton
              title={t('debugInitialSetupAction', { ns: 'settings' })}
              variant="ghost"
              onPress={() => void handleReopenInitialSetup()}
            />
          </AppCard>
        )}

        {__DEV__ && <TestDatabaseCard />}
      </ScrollView>

      <AppModal
        visible={isCurrencySelectorOpen}
        title={t('currencySection', { ns: 'settings' })}
        onClose={() => setIsCurrencySelectorOpen(false)}
      >
        <AppInput
          value={currencySearch}
          onChangeText={setCurrencySearch}
          placeholder={t('actions.search', { ns: 'common' })}
          containerStyle={styles.currencySearchInput}
        />
        <ScrollView style={styles.currencyResults} keyboardShouldPersistTaps="handled">
          {matchingCurrencies.map((code) => {
            const metadata = CURRENCY_METADATA[code];
            const isSelected = code === currency;
            return (
              <TouchableOpacity
                key={code}
                style={[styles.currencyResult, isSelected && styles.currencyResultSelected]}
                onPress={() => {
                  setCurrency(code).catch(() => undefined);
                  setIsCurrencySelectorOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={[styles.currencyResultText, isSelected && styles.currencyResultTextSelected]}>
                  {`${metadata.name} — ${code} — ${metadata.symbol}`}
                </Text>
                {isSelected && <Text style={styles.currencyResultCheck}>✓</Text>}
              </TouchableOpacity>
            );
          })}
          {matchingCurrencies.length === 0 && (
            <Text style={styles.emptyCurrencyResult}>{t('noCurrencyFound', { ns: 'settings' })}</Text>
          )}
        </ScrollView>
      </AppModal>

      <AppModal
        visible={isExportOptionsOpen}
        title={t('exportBackupAction', { ns: 'settings' })}
        onClose={() => setIsExportOptionsOpen(false)}
      >
        <Text style={styles.modalBodyText}>{t('exportBackupPrompt', { ns: 'settings' })}</Text>
        <View style={styles.modalActions}>
          <AppButton
            title={t('actions.copy', { ns: 'common' })}
            variant="ghost"
            onPress={() => {
              setIsExportOptionsOpen(false);
              setIsExportModalOpen(true);
            }}
            style={styles.modalBtn}
          />
          <AppButton
            title={t('actions.share', { ns: 'common' })}
            onPress={handleShareBackup}
            style={styles.modalBtn}
          />
        </View>
      </AppModal>

      {/* Export Backup Modal */}
      <AppModal
        visible={isExportModalOpen}
        title={t('exportBackupAction', { ns: 'settings' })}
        onClose={() => setIsExportModalOpen(false)}
      >
        <Text style={styles.modalBodyText}>{t('copyBackupHint', { ns: 'settings' })}</Text>
        <TouchableOpacity
          style={styles.exportedJsonBody}
          onPress={handleCopyBackup}
          accessibilityRole="button"
          accessibilityLabel={t('actions.copy', { ns: 'common' })}
        >
          <Text style={styles.exportedJsonText}>{exportedJson}</Text>
        </TouchableOpacity>
        <AppButton
          title={t('actions.close', { ns: 'common' })}
          onPress={() => setIsExportModalOpen(false)}
        />
      </AppModal>

      {/* Import Backup Modal */}
      <AppModal
        visible={isImportModalOpen}
        title={t('importBackupAction', { ns: 'settings' })}
        onClose={() => setIsImportModalOpen(false)}
      >
        {importResult ? (
          <View>
            <Text style={styles.resultHeader}>{t('importSuccess', { ns: 'settings' })}</Text>
            <View style={styles.previewBox}>
              {([
                [importResult.purchasesImported, 'resultPurchases'],
                [importResult.duplicatesIgnored, 'resultDuplicates'],
                [importResult.productsCreated, 'resultProducts'],
                [importResult.categoriesCreated, 'resultCategories'],
                [importResult.marketsCreated, 'newMarkets'],
                [importResult.shoppingListsCreated, 'newShoppingLists'],
                [importResult.priceRecordsImported, 'newPriceRecords'],
              ] as const).map(([count, key]) => (
                <Text key={key} style={styles.previewRow}>✓ {count} {t(key, { ns: 'settings' })}</Text>
              ))}
            </View>
            <AppButton
              title={t('actions.close', { ns: 'common' })}
              onPress={() => setIsImportModalOpen(false)}
            />
          </View>
        ) : importPreview ? (
          <View>
            <Text style={styles.previewHeader}>{t('backupDetected', { ns: 'settings' })}</Text>
            <View style={styles.previewBox}>
              <Text style={styles.previewRow}>
                • {importPreview.uniquePurchasesToImport} {t('purchasesToImport', { ns: 'settings' })}
              </Text>
              <Text style={styles.previewRow}>
                • {importPreview.duplicatePurchasesIgnored} {t('duplicatesIgnored', { ns: 'settings' })}
              </Text>
              <Text style={styles.previewRow}>
                • {importPreview.newProductsCount} {t('newProducts', { ns: 'settings' })}
              </Text>
              <Text style={styles.previewRow}>
                • {importPreview.newCategoriesCount} {t('newCategories', { ns: 'settings' })}
              </Text>
              {([
                [importPreview.newMarketsCount, 'newMarkets'],
                [importPreview.newShoppingListsCount, 'newShoppingLists'],
                [importPreview.newPriceRecordsCount, 'newPriceRecords'],
              ] as const).filter(([count]) => count > 0).map(([count, key]) => (
                <Text key={key} style={styles.previewRow}>• {count} {t(key, { ns: 'settings' })}</Text>
              ))}
              <Text style={styles.previewRow}>
                • {t('period', { ns: 'settings' })}:{' '}
                {formatDateDisplay(importPreview.dateRange.earliestDate)} →{' '}
                {formatDateDisplay(importPreview.dateRange.latestDate)}
              </Text>
              {(importPreview.currencyTotals ?? []).map((total) => (
                <View style={styles.previewTotalRow} key={total.currencyCode}>
                  <Text style={styles.previewTotalLabel}>{t('totalValue', { ns: 'settings' })} ({total.currencyCode}):</Text>
                  <MoneyText cents={total.totalValueInCents} variant="spent" currency={total.currencyCode} />
                </View>
              ))}
            </View>

            <View style={styles.modalActions}>
              <AppButton
                title={t('actions.cancel', { ns: 'common' })}
                variant="secondary"
                onPress={() => setImportPreview(null)}
                style={styles.modalBtn}
              />
              <AppButton
                title={t('actions.import', { ns: 'common' })}
                onPress={handleExecuteImport}
                loading={isExecutingImport}
                style={styles.modalBtn}
              />
            </View>
          </View>
        ) : (
          <View>
            <Text style={styles.modalBodyText}>{t('pasteJsonPrompt', { ns: 'settings' })}</Text>
            <AppInput
              placeholder='{"schemaVersion": 1, ...}'
              value={importJsonText}
              onChangeText={setImportJsonText}
              multiline
              numberOfLines={8}
              style={styles.jsonTextArea}
            />
            <AppButton
              title="Analisar Backup"
              onPress={handleAnalyzeImport}
            />
          </View>
        )}
      </AppModal>
      <AppModal
        visible={isClearDataModalOpen}
        title={t('clearDataConfirmTitle', { ns: 'settings' })}
        onClose={() => setIsClearDataModalOpen(false)}
      >
        <Text style={styles.modalBodyText}>{t('clearDataConfirmMessage', { ns: 'settings' })}</Text>
        <View style={styles.modalActions}>
          <AppButton
            title={t('actions.cancel', { ns: 'common' })}
            variant="ghost"
            onPress={() => setIsClearDataModalOpen(false)}
            style={styles.modalBtn}
          />
          <AppButton
            title={t('clearDataAction', { ns: 'settings' })}
            variant="danger"
            onPress={handleClearAllProductData}
            loading={isClearingData}
            style={styles.modalBtn}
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
    paddingBottom: theme.spacing.lg,
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xs,
  },
  sectionSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  scaleOptions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  currencySelector: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
  },
  currencySelectorValue: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    flex: 1,
  },
  currencySelectorChevron: {
    color: theme.colors.textSecondary,
    fontSize: 18,
    marginLeft: theme.spacing.sm,
  },
  currencySearchInput: {
    marginBottom: theme.spacing.sm,
  },
  currencyResults: {
    maxHeight: 310,
  },
  currencyResult: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  currencyResultSelected: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  currencyResultText: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    flex: 1,
  },
  currencyResultTextSelected: {
    ...theme.typography.bodyBold,
    color: theme.colors.primaryDark,
  },
  currencyResultCheck: {
    ...theme.typography.h3,
    color: theme.colors.primaryDark,
    marginLeft: theme.spacing.sm,
  },
  emptyCurrencyResult: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    paddingVertical: theme.spacing.lg,
  },
  scaleOption: {
    flex: 1,
  },
  saveBtn: {
    marginTop: theme.spacing.xs,
  },
  backupActionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  backupBtn: {
    flex: 1,
  },
  modalBodyText: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
  },
  guideStep: {
    ...theme.typography.captionMedium,
    color: theme.colors.primaryDark,
    marginBottom: theme.spacing.sm,
  },
  jsonTextArea: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  exportedJsonBody: {
    maxHeight: 260,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.borderLight,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  exportedJsonText: {
    color: theme.colors.textPrimary,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  previewHeader: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
  },
  resultHeader: {
    ...theme.typography.h3,
    color: theme.colors.primaryDark,
    marginBottom: theme.spacing.sm,
  },
  previewBox: {
    backgroundColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  previewRow: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xs,
  },
  previewTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
    paddingTop: theme.spacing.xs,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  previewTotalLabel: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  modalBtn: {
    flex: 1,
  },
});
