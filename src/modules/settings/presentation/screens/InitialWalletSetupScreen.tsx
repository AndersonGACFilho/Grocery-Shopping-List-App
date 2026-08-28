import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppServices } from '../../../../app/bootstrap/AppContainer';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { UsageGuide } from '../../../../shared/components/UsageGuide';
import { MoneyInCents } from '../../../../core/money/Money';
import { theme } from '../../../../shared/theme/theme';

interface InitialWalletSetupScreenProps {
  readonly services: AppServices;
  readonly onComplete: () => void;
}

export const InitialWalletSetupScreen: React.FC<InitialWalletSetupScreenProps> = ({ services, onComplete }) => {
  const { t } = useTranslation(['settings', 'common']);
  const { wallet, updateConfig, loadWallet } = useWalletStore();
  const [name, setName] = useState('Groceries');
  const [budget, setBudget] = useState<MoneyInCents>(120000);
  const [startDay, setStartDay] = useState('10');
  const [saving, setSaving] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  useEffect(() => {
    void loadWallet(services);
  }, [services, loadWallet]);

  useEffect(() => {
    if (!wallet) return;
    setName(wallet.name);
    setBudget(wallet.defaultBudgetInCents);
    setStartDay(String(wallet.cycleStartDay));
  }, [wallet]);

  const save = async () => {
    const parsedDay = Number(startDay);
    if (!name.trim() || !Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31 || budget < 0) return;
    setSaving(true);
    try {
      await updateConfig(services, { name: name.trim(), defaultBudgetInCents: budget, cycleStartDay: parsedDay });
      onComplete();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <AppHeader
        title={t('firstSetupTitle')}
        subtitle={t('firstSetupSubtitle')}
        safeAreaEdges={[]}
        titleStyle={styles.headerTitle}
        subtitleStyle={styles.headerSubtitle}
      />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <AppCard>
          <Text style={styles.title}>{t('firstSetupWelcome')}</Text>
          <Text style={styles.hint}>{t('firstSetupHint')}</Text>
          <AppInput label={t('walletName')} value={name} onChangeText={setName} />
          <AppCurrencyInput label={t('defaultBudget')} valueInCents={budget} onChangeCents={setBudget} />
          <AppInput label={t('cycleStartDay')} value={startDay} onChangeText={setStartDay} keyboardType="number-pad" />
          <AppButton title={t('firstSetupContinue')} onPress={save} loading={saving} />
          <AppButton title={t('openUsageGuide')} variant="outline" onPress={() => setIsGuideOpen(true)} />
        </AppCard>
      </ScrollView>
      <UsageGuide visible={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollView: { flex: 1 },
  content: { padding: theme.spacing.md, paddingBottom: theme.spacing.xl },
  headerTitle: { fontSize: 23, lineHeight: 28 },
  headerSubtitle: { fontSize: 12, lineHeight: 17 },
  title: { ...theme.typography.h2, color: theme.colors.textPrimary, marginBottom: theme.spacing.sm },
  hint: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
});
