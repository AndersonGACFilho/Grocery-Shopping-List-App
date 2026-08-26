import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme/theme';
import { AppButton } from './AppButton';
import { AppModal } from './AppModal';

export interface AppFeedbackModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly message: string;
  readonly variant: 'success' | 'error';
  readonly onClose: () => void;
  readonly closeLabel: string;
}

export const AppFeedbackModal: React.FC<AppFeedbackModalProps> = ({
  visible,
  title,
  message,
  variant,
  onClose,
  closeLabel,
}) => {
  const isSuccess = variant === 'success';

  return (
    <AppModal visible={visible} title={title} onClose={onClose}>
      <View style={styles.content}>
        <View style={[styles.iconCircle, isSuccess ? styles.successCircle : styles.errorCircle]}>
          <Text style={[styles.icon, isSuccess ? styles.successIcon : styles.errorIcon]}>
            {isSuccess ? '✓' : '!'}
          </Text>
        </View>
        <Text style={styles.message}>{message}</Text>
        <AppButton title={closeLabel} onPress={onClose} style={styles.button} />
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
  },
  successCircle: {
    backgroundColor: theme.colors.primaryLight,
  },
  errorCircle: {
    backgroundColor: theme.colors.dangerLight,
  },
  icon: {
    fontSize: 30,
    fontWeight: '700',
  },
  successIcon: {
    color: theme.colors.primaryDark,
  },
  errorIcon: {
    color: theme.colors.danger,
  },
  message: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  button: {
    alignSelf: 'stretch',
    marginTop: theme.spacing.lg,
  },
});
