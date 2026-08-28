import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton } from './AppButton';
import { AppModal } from './AppModal';
import { theme } from '../theme/theme';

export interface UsageGuideProps {
  readonly visible: boolean;
  readonly onClose: () => void;
}

export const UsageGuide: React.FC<UsageGuideProps> = ({ visible, onClose }) => {
  const { t } = useTranslation('settings');
  const [step, setStep] = useState(0);
  const steps = ['usageGuideStep1', 'usageGuideStep2', 'usageGuideStep3'];
  const close = () => { setStep(0); onClose(); };

  return (
    <AppModal visible={visible} title={t('usageGuideTitle')} onClose={close}>
      <Text style={styles.counter}>{step + 1} / {steps.length}</Text>
      <Text style={styles.body}>{t(steps[step]!)}</Text>
      <View style={styles.actions}>
        {step > 0 && <AppButton title={t('usageGuideBack')} variant="outline" onPress={() => setStep((current) => current - 1)} style={styles.button} />}
        <AppButton title={step === steps.length - 1 ? t('usageGuideFinish') : t('usageGuideNext')} onPress={() => step === steps.length - 1 ? close() : setStep((current) => current + 1)} style={styles.button} />
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  counter: { ...theme.typography.captionMedium, color: theme.colors.primaryDark, marginBottom: theme.spacing.sm },
  body: { ...theme.typography.body, color: theme.colors.textPrimary, marginBottom: theme.spacing.md },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  button: { flex: 1 },
});
