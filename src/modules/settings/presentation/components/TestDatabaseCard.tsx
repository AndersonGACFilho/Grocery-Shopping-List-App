import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTestDatabaseControls } from '../../../../app/providers/AppServicesProvider';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppSwitchRow } from '../../../../shared/components/AppSwitchRow';
import { theme } from '../../../../shared/theme/theme';

/**
 * Debug builds only: switches the app to a separate test database filled with
 * the sample data, without touching the user's database.
 */
export const TestDatabaseCard: React.FC = () => {
  const { t } = useTranslation('settings');
  const { isActive, setEnabled, reset } = useTestDatabaseControls();
  const [isRestarting, setIsRestarting] = useState(false);

  const restartWith = (action: () => Promise<void>) => {
    setIsRestarting(true);
    void action().catch(() => setIsRestarting(false));
  };

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t('testDatabase.title')}</Text>
      {isActive && <AppBadge label={t('testDatabase.active')} variant="warning" />}
      <Text style={styles.hint}>{t('testDatabase.hint')}</Text>
      <AppSwitchRow
        label={t('testDatabase.use')}
        hint={t('testDatabase.useHint')}
        value={isActive}
        disabled={isRestarting}
        onValueChange={(enabled) => restartWith(() => setEnabled(enabled))}
      />
      {isActive && (
        <>
          <AppButton
            title={t('testDatabase.reset')}
            variant="secondary"
            loading={isRestarting}
            onPress={() => restartWith(reset)}
            style={styles.button}
          />
          <Text style={styles.hint}>{t('testDatabase.resetHint')}</Text>
        </>
      )}
    </AppCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.sm,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.h3,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  button: {
    minHeight: 48,
  },
});
