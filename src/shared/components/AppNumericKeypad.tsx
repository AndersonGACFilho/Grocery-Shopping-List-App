import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from './AppModal';
import { theme } from '../theme/theme';
import { normalizeQuantityInput } from '../utils/quantity';

interface AppNumericKeypadProps {
  readonly visible: boolean;
  readonly title: string;
  readonly value: number;
  readonly onClose: () => void;
  readonly onConfirm: (value: number) => void;
}

/** A calculator-like decimal keypad for quantity editing without the system keyboard. */
export const AppNumericKeypad: React.FC<AppNumericKeypadProps> = ({
  visible,
  title,
  value,
  onClose,
  onConfirm,
}) => {
  const { t } = useTranslation('common');
  const [draft, setDraft] = useState('');
  const [hasTyped, setHasTyped] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraft(Number.isInteger(value) ? String(value) : String(value).replace('.', ','));
      setHasTyped(false);
    }
  }, [value, visible]);

  const appendKey = (key: string) => {
    setDraft((current) => {
      const isSeparator = key === ',' || key === '.';
      const base = hasTyped ? current : '';
      if (isSeparator && (base.includes(',') || base.includes('.'))) return current;

      const next = isSeparator && base === '' ? `0${key}` : `${base}${key}`;
      const [whole = '', decimals] = next.split(/[,.]/);
      if (whole.length > 3 || (decimals?.length ?? 0) > 3) return current;
      return next.replace(/^0+(?=\d)/, '');
    });
    setHasTyped(true);
  };

  const confirm = () => {
    const parsed = normalizeQuantityInput(draft);
    if (parsed !== null) {
      onConfirm(parsed);
      onClose();
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const isValid = normalizeQuantityInput(draft) !== null;

  return (
    <AppModal visible={visible} title={title} onClose={onClose}>
      <Text style={styles.value}>{draft || '0'}</Text>
      <View style={styles.keypad}>
        {keys.map((key) => (
          <Key key={key} label={key} onPress={() => appendKey(key)} />
        ))}
        <Key label="," accessibilityLabel="Vírgula decimal" onPress={() => appendKey(',')} />
        <Key label="0" onPress={() => appendKey('0')} />
        <Key label="." accessibilityLabel="Ponto decimal" onPress={() => appendKey('.')} />
        <Key label="C" accessibilityLabel={t('actions.clear')} onPress={() => { setDraft(''); setHasTyped(true); }} />
        <Key label="⌫" onPress={() => { setDraft((current) => current.slice(0, -1)); setHasTyped(true); }} accessibilityLabel="Apagar último dígito" />
      </View>
      <TouchableOpacity
        style={[styles.confirmButton, !isValid && styles.confirmButtonDisabled]}
        onPress={confirm}
        disabled={!isValid}
        accessibilityRole="button"
        accessibilityLabel={t('actions.confirm')}
      >
        <Text style={styles.confirmText}>{t('actions.confirm')}</Text>
      </TouchableOpacity>
    </AppModal>
  );
};

const Key: React.FC<{ readonly label: string; readonly onPress: () => void; readonly accessibilityLabel?: string }> = ({ label, onPress, accessibilityLabel }) => (
  <TouchableOpacity style={styles.key} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}>
    <Text style={styles.keyText}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  value: {
    ...theme.typography.h1,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    paddingVertical: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.borderLight,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  key: {
    width: '31%',
    minHeight: 56,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  keyText: {
    ...theme.typography.h2,
    color: theme.colors.textPrimary,
  },
  confirmButton: {
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    marginTop: theme.spacing.lg,
  },
  confirmButtonDisabled: {
    opacity: 0.45,
  },
  confirmText: {
    ...theme.typography.bodyBold,
    color: theme.colors.surface,
  },
});
