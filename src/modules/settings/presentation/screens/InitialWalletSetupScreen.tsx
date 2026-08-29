import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
import { useReduceMotion } from '../../../../shared/hooks/useReduceMotion';
import { hasWalletSetupErrors, validateWalletSetup, WalletSetupValidationErrors } from '../../application/ValidateWalletSetup';

interface InitialWalletSetupScreenProps {
  readonly services: AppServices;
  readonly onComplete: () => void;
}

export const InitialWalletSetupScreen: React.FC<InitialWalletSetupScreenProps> = ({ services, onComplete }) => {
  const { t } = useTranslation(['settings', 'common']);
  const { wallet, updateConfig, loadWallet } = useWalletStore();
  const { width: viewportWidth } = useWindowDimensions();
  const translateX = useRef(new Animated.Value(0)).current;
  const submittingRef = useRef(false);
  const [name, setName] = useState('Groceries');
  const [budget, setBudget] = useState<MoneyInCents>(120000);
  const [startDay, setStartDay] = useState('10');
  const [saving, setSaving] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const reduceMotion = useReduceMotion();
  const [errors, setErrors] = useState<WalletSetupValidationErrors>({});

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
    if (submittingRef.current) return;

    const nextErrors = validateWalletSetup({ name, budget, startDay });
    setErrors(nextErrors);
    if (hasWalletSetupErrors(nextErrors)) return;

    submittingRef.current = true;
    setSaving(true);
    let handedOff = false;

    try {
      await updateConfig(services, {
        name: name.trim(),
        defaultBudgetInCents: budget,
        cycleStartDay: Number(startDay),
      });
      if (reduceMotion) {
        handedOff = true;
        onComplete();
        return;
      }

      const finished = await new Promise<boolean>((resolve) => {
        Animated.timing(translateX, {
        toValue: -viewportWidth,
        duration: 240,
        useNativeDriver: true,
        }).start(({ finished: didFinish }) => resolve(didFinish));
      });

      if (finished) {
        handedOff = true;
        onComplete();
      }
    } finally {
      if (!handedOff) {
        submittingRef.current = false;
        translateX.setValue(0);
        setSaving(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Animated.View style={[styles.animatedScreen, { transform: [{ translateX }] }]}> 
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
                <InfoCircleIcon
                  width={20}
                  height={20}
                  viewBox="0 0 16 16"
                  fill={theme.colors.primaryDark}
                />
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
                labelRight={<Text style={styles.dayHint}>{t('cycleStartDayHint')}</Text>}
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
  card: { padding: theme.spacing.md, marginBottom: 0 },
  headerTitle: { fontSize: 22, lineHeight: 27 },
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
  field: { marginBottom: theme.spacing.sm },
  lastField: { marginBottom: 0 },
  compactInput: { minHeight: 44, paddingVertical: theme.spacing.sm },
  dayHint: {
    ...theme.typography.badge,
    color: theme.colors.textSecondary,
    textAlign: 'right',
  },
  continueArea: {
    alignItems: 'center',
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
});
