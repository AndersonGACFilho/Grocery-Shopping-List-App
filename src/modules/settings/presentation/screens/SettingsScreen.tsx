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
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { parseMoneyInput } from '../../../../core/money/Money';
import {
  ImportPreviewSummary,
  ImportExecutionResult,
} from '../../../../core/domain/backup/BackupTypes';
import { LocalDate } from '../../../../core/date/LocalDate';

export const SettingsScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['settings', 'common', 'wallet']);
  const services = useAppServices();
  const { wallet, loadWallet, updateConfig } = useWalletStore();

  // Form state
  const [walletName, setWalletName] = useState(wallet?.name || 'Groceries');
  const [defaultBudget, setDefaultBudget] = useState(
    wallet?.defaultBudgetInCents ? (wallet.defaultBudgetInCents / 100).toFixed(2) : '1200.00'
  );
  const [cycleStartDay, setCycleStartDay] = useState(
    wallet?.cycleStartDay ? String(wallet.cycleStartDay) : '10'
  );
  const [isSavingWallet, setIsSavingWallet] = useState(false);

  // Backup & Import state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExportOptionsOpen, setIsExportOptionsOpen] = useState(false);
  const [exportedJson, setExportedJson] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreviewSummary | null>(null);
  const [importResult, setImportResult] = useState<ImportExecutionResult | null>(null);
  const [isExecutingImport, setIsExecutingImport] = useState(false);
  const [isLanguageSelectorOpen, setIsLanguageSelectorOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    loadWallet(services);
  }, [services, loadWallet]);

  useEffect(() => {
    if (wallet) {
      setWalletName(wallet.name);
      setDefaultBudget((wallet.defaultBudgetInCents / 100).toFixed(2));
      setCycleStartDay(String(wallet.cycleStartDay));
    }
  }, [wallet]);

  const handleLanguageChange = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  const handleSaveWalletConfig = async () => {
    const day = parseInt(cycleStartDay, 10);
    if (isNaN(day) || day < 1 || day > 31) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: t('INVALID_CYCLE_START_DAY', { ns: 'errors' }), variant: 'error' });
      return;
    }

    const budgetCents = parseMoneyInput(defaultBudget);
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

  const formatDateDisplay = (iso?: string | null): string => {
    if (!iso) return '-';
    try {
      return LocalDate.parse(iso).formatDisplay(i18n.language);
    } catch {
      return iso;
    }
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'settings' })}
        rightAction={
          <TouchableOpacity
            style={styles.languageTrigger}
            onPress={() => setIsLanguageSelectorOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('languageSection', { ns: 'settings' })}
          >
            <Text style={styles.languageFlag}>{i18n.language === 'en' ? '🇺🇸' : '🇧🇷'}</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {/* Wallet & Cycle Configuration */}
        <AppCard>
          <Text style={styles.sectionTitle}>{t('walletSection', { ns: 'settings' })}</Text>

          <AppInput
            label={t('walletName', { ns: 'settings' })}
            value={walletName}
            onChangeText={setWalletName}
          />

          <AppInput
            label={t('defaultBudget', { ns: 'settings' })}
            value={defaultBudget}
            onChangeText={setDefaultBudget}
            keyboardType="numeric"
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

        {/* Backup and Inter-Device Sync */}
        <AppCard>
          <Text style={styles.sectionTitle}>{t('backupSection', { ns: 'settings' })}</Text>
          <Text style={styles.sectionSubtitle}>
            Transfira dados entre dispositivos sem internet ou crie cópias de segurança locais.
          </Text>

          <View style={styles.backupActionsRow}>
            <AppButton
              title={t('exportBackupAction', { ns: 'settings' })}
              variant="outline"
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
      </ScrollView>

      <AppModal
        visible={isExportOptionsOpen}
        title={t('exportBackupAction', { ns: 'settings' })}
        onClose={() => setIsExportOptionsOpen(false)}
      >
        <Text style={styles.modalBodyText}>{t('exportBackupPrompt', { ns: 'settings' })}</Text>
        <View style={styles.modalActions}>
          <AppButton
            title={t('actions.copy', { ns: 'common' })}
            variant="outline"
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
              <Text style={styles.previewRow}>
                ✓ {importResult.purchasesImported} compras adicionadas
              </Text>
              <Text style={styles.previewRow}>
                ✓ {importResult.duplicatesIgnored} compras duplicadas ignoradas
              </Text>
              <Text style={styles.previewRow}>
                ✓ {importResult.productsCreated} novos produtos criados
              </Text>
              <Text style={styles.previewRow}>
                ✓ {importResult.categoriesCreated} novas categorias criadas
              </Text>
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
              <Text style={styles.previewRow}>
                • {t('period', { ns: 'settings' })}:{' '}
                {formatDateDisplay(importPreview.dateRange.earliestDate)} →{' '}
                {formatDateDisplay(importPreview.dateRange.latestDate)}
              </Text>
              <View style={styles.previewTotalRow}>
                <Text style={styles.previewTotalLabel}>{t('totalValue', { ns: 'settings' })}:</Text>
                <MoneyText cents={importPreview.totalValueInCents} variant="spent" />
              </View>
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
        visible={isLanguageSelectorOpen}
        title={t('languageSection', { ns: 'settings' })}
        onClose={() => setIsLanguageSelectorOpen(false)}
      >
        <TouchableOpacity
          style={[styles.languageOption, i18n.language === 'pt-BR' && styles.languageOptionActive]}
          onPress={() => {
            handleLanguageChange('pt-BR');
            setIsLanguageSelectorOpen(false);
          }}
        >
          <Text style={styles.languageOptionFlag}>🇧🇷</Text>
          <Text style={styles.languageOptionText}>Português (Brasil)</Text>
          {i18n.language === 'pt-BR' && <Text style={styles.languageOptionCheck}>✓</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.languageOption, i18n.language === 'en' && styles.languageOptionActive]}
          onPress={() => {
            handleLanguageChange('en');
            setIsLanguageSelectorOpen(false);
          }}
        >
          <Text style={styles.languageOptionFlag}>🇺🇸</Text>
          <Text style={styles.languageOptionText}>English</Text>
          {i18n.language === 'en' && <Text style={styles.languageOptionCheck}>✓</Text>}
        </TouchableOpacity>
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
  languageTrigger: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageFlag: {
    fontSize: 19,
  },
  languageOption: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  languageOptionActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  languageOptionFlag: {
    fontSize: 22,
    marginRight: theme.spacing.sm,
  },
  languageOptionText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    flex: 1,
  },
  languageOptionCheck: {
    color: theme.colors.primaryDark,
    fontSize: 20,
    fontWeight: '700',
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
