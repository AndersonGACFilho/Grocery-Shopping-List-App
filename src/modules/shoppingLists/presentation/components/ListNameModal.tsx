import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppButton } from '../../../../shared/components/AppButton';
import { theme } from '../../../../shared/theme/theme';

export interface ListNameModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly initialName?: string;
  readonly onClose: () => void;
  readonly onSubmit: (name: string) => Promise<void>;
}

/** Asks for a list name (new list, or saving the cart as a list). */
export const ListNameModal: React.FC<ListNameModalProps> = ({ visible, title, initialName = '', onClose, onSubmit }) => {
  const { t } = useTranslation(['lists', 'common']);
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
          <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={onClose} style={styles.button} />
          <AppButton title={t('create')} onPress={submit} loading={isSaving} disabled={!name.trim()} style={styles.button} />
        </View>
      )}
    >
      <AppInput
        ref={inputRef}
        label={t('nameLabel')}
        placeholder={t('namePlaceholder')}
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
