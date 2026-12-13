import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from './AppModal';
import { AppInput } from './AppInput';
import { AppButton } from './AppButton';
import { theme } from '../theme/theme';

export interface NameInputModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly label: string;
  readonly placeholder?: string;
  readonly submitLabel: string;
  readonly initialName?: string;
  readonly onClose: () => void;
  /** A rejection is shown under the field (e.g. an invalid name). */
  readonly onSubmit: (name: string) => Promise<void>;
}

/** Asks for a name: a new list, a cart saved as a list, a new market... */
export const NameInputModal: React.FC<NameInputModalProps> = ({
  visible,
  title,
  label,
  placeholder,
  submitLabel,
  initialName = '',
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation('common');
  const [name, setName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  const submit = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSubmit(name.trim());
      setName('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={title}
      onClose={onClose}
      widthPercent={92}
      onShow={() => {
        setName(initialName);
        requestAnimationFrame(() => inputRef.current?.focus());
      }}
      footer={(
        <View style={styles.actions}>
          <AppButton title={t('actions.cancel')} variant="secondary" onPress={onClose} style={styles.button} />
          <AppButton title={submitLabel} onPress={submit} loading={isSaving} disabled={!name.trim()} style={styles.button} />
        </View>
      )}
    >
      <AppInput
        ref={inputRef}
        label={label}
        placeholder={placeholder}
        value={name}
        onChangeText={setName}
        error={error}
        returnKeyType="done"
        onSubmitEditing={submit}
        maxLength={80}
      />
    </AppModal>
  );
};

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  button: {
    flexGrow: 1,
    flexBasis: 120,
  },
});
