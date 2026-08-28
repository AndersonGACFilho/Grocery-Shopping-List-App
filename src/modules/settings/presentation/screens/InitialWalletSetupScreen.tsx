import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import InfoCircleIcon from 'react-native-bootstrap-icons/icons/info-circle';
import { AppServices } from '../../../../app/bootstrap/AppContainer';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AnimatedContinueAction } from '../../../../shared/components/AnimatedContinueAction';
import { UsageGuide } from '../../../../shared/components/UsageGuide';
import { MoneyInCents } from '../../../../core/money/Money';
import { theme } from '../../../../shared/theme/theme';
import { hasWalletSetupErrors, validateWalletSetup, WalletSetupValidationErrors } from '../../application/ValidateWalletSetup';

interface InitialWalletSetupScreenProps {
  readonly services: AppServices;
  readonly onComplete: () => void;
}

export const InitialWalletSetupScreen: React.FC<InitialWalletSetupScreenProps> = ({ services, onComplete }) => {
  const { t } = useTranslation(['settings', 'common']);
  const { wallet, updateConfig, loadWallet } = useWalletStore();
  const { height: viewportHeight } = useWindowDimensions();
  const translateY = useRef(new Animated.Value(0)).current;
  const [name, setName] = useState('Groceries');
  const [budget, setBudget] = useState<MoneyInCents>(120000);
  const [startDay, setStartDay] = useState('10');
  const [saving, setSaving] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [errors, setErrors] = useState<WalletSetupValidationErrors>({});

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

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
    const nextErrors = validateWalletSetup({ name, budget, startDay });
    setErrors(nextErrors);
    if (hasWalletSetupErrors(nextErrors)) return;

    setSaving(true);
    try {
      await updateConfig(services, {
        name: name.trim(),
        defaultBudgetInCents: budget,
        cycleStartDay: Number(startDay),
      });
      if (reduceMotion) {
        onComplete();
        return;
      }
      Animated.timing(translateY, {
        toValue: -Math.max(viewportHeight, 480),
        duration: 240,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onComplete();
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Animated.View style={[styles.animatedScreen, { transform: [{ translateY }] }]}>
        <AppHeader
          title={t('firstSetupTitle')}
          subtitle={t('firstSetupSubtitle')}
          safeAreaEdges={[]}
          titleOverflow={false}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
          rightAction={(
            <Pressable
              onPress={() => setIsGuideOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('openUsageGuide')}
              style={styles.helpTouchTarget}
            >
              <View style={styles.helpButton} pointerEvents="none">
                <View style={styles.helpIconCenter}>
                  <InfoCircleIcon width={20} height={20} fill={theme.colors.primaryDark} />
                </View>
              </View>
            </Pressable>
          )}
        />
        <KeyboardAvoidingView
          style={styles.body}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <AppCard style={styles.card}>
              <AppInput
                label={t('walletName')}
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
                error={errors.name ? t(errors.name) : null}
                style={styles.compactInput}
                containerStyle={styles.field}
              />
              <AppCurrencyInput
                label={t('defaultBudget')}
                valueInCents={budget}
                onChangeCents={(value) => {
                  setBudget(value);
                  setErrors((current) => ({ ...current, budget: undefined }));
                }}
                error={errors.budget ? t(errors.budget) : null}
                inputStyle={styles.compactInput}
                containerStyle={styles.field}
              />
              <AppInput
                label={t('cycleStartDay')}
                value={startDay}
                onChangeText={(value) => {
                  setStartDay(value);
                  setErrors((current) => ({ ...current, startDay: undefined }));
                }}
                helperText={t('cycleStartDayHint')}
                helperTextStyle={styles.dayHint}
                error={errors.startDay ? t(errors.startDay) : null}
                keyboardType="number-pad"
                style={styles.compactInput}
                containerStyle={styles.lastField}
              />
            </AppCard>
            <View style={styles.continueArea}>
              <AnimatedContinueAction
                accessibilityLabel={t('firstSetupContinue')}
                onPress={() => void save()}
                disabled={saving}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
      <UsageGuide visible={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  animatedScreen: { flex: 1 },
  body: { flex: 1 },
  scrollView: { flex: 1 },
  content: { padding: theme.spacing.md, paddingBottom: theme.spacing.xl },
  card: { padding: theme.spacing.md, marginBottom: theme.spacing.md },
  headerTitle: { fontSize: 23, lineHeight: 28 },
  headerSubtitle: { fontSize: 12, lineHeight: 17 },
  helpTouchTarget: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpButton: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryLight,
  },
  helpIconCenter: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { marginBottom: theme.spacing.sm },
  lastField: { marginBottom: 0 },
  compactInput: { minHeight: 44, paddingVertical: theme.spacing.sm },
  dayHint: { textAlign: 'right' },
  continueArea: { alignItems: 'center', paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.sm },
});
