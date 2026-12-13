import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppModal } from '../../../../shared/components/AppModal';
import { theme } from '../../../../shared/theme/theme';

export interface LocationPermissionModalProps {
  readonly visible: boolean;
  readonly onAllow: (osmConsent: boolean) => void;
  readonly onDecline: () => void;
}

/** Explains the location use before the system prompt, with the OpenStreetMap consent. */
export const LocationPermissionModal: React.FC<LocationPermissionModalProps> = ({ visible, onAllow, onDecline }) => {
  const { t } = useTranslation('markets');
  const [osmConsent, setOsmConsent] = useState(true);

  return (
    <AppModal
      visible={visible}
      title={t('permission.title')}
      onClose={onDecline}
      footer={(
        <View style={styles.actions}>
          <AppButton title={t('permission.notNow')} variant="secondary" onPress={onDecline} style={styles.button} />
          <AppButton title={t('permission.allow')} onPress={() => onAllow(osmConsent)} style={styles.button} />
        </View>
      )}
    >
      <Text style={styles.body}>{t('permission.body')}</Text>
      <View style={styles.consent}>
        <Text style={styles.consentText}>{t('permission.osmConsent')}</Text>
        <Switch
          value={osmConsent}
          onValueChange={setOsmConsent}
          accessibilityLabel={t('permission.osmConsent')}
          trackColor={{ false: theme.colors.border, true: theme.colors.primaryLight }}
          thumbColor={osmConsent ? theme.colors.primary : theme.colors.surface}
        />
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  body: {
    marginBottom: theme.spacing.md,
    color: theme.colors.textPrimary,
    ...theme.typography.body,
  },
  consent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 48,
  },
  consentText: {
    flex: 1,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  button: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
  },
});
