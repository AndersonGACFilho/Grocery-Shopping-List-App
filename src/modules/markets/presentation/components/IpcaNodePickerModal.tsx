import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { IpcaNode } from '../../../../core/pricing/IpcaTree';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { theme } from '../../../../shared/theme/theme';

const MAX_RESULTS = 30;

export interface IpcaNodePickerModalProps {
  readonly visible: boolean;
  /** Automatic suggestion shown first. */
  readonly suggested: IpcaNode | null;
  /** The classification was downloaded at least once. */
  readonly hasClassification: boolean;
  /** Label of the "no own index" choice (e.g. "Use the category's"). */
  readonly inheritLabel: string;
  readonly onPick: (node: IpcaNode | null) => void;
  readonly onClose: () => void;
}

/** Searchable IPCA tree, with the suggestion on top and "inherit" as the default. */
export const IpcaNodePickerModal: React.FC<IpcaNodePickerModalProps> = ({ visible, suggested, hasClassification, inheritLabel, onPick, onClose }) => {
  const { t } = useTranslation('markets');
  const services = useAppServices();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ReadonlyArray<IpcaNode>>([]);

  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    void services.markets.searchIpcaNodes.execute(query)
      .then((nodes) => active && setResults(nodes.slice(0, MAX_RESULTS)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [query, services, visible]);

  const option = (key: string, label: string, detail: string | null, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
    >
      <Text style={styles.optionName}>{label}</Text>
      {detail && <Text style={styles.optionDetail}>{detail}</Text>}
    </Pressable>
  );

  return (
    <AppModal visible={visible} title={t('ipca.pickerTitle')} onClose={onClose} onShow={() => setQuery('')}>
      <AppInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('ipca.searchPlaceholder')}
        clearable
        containerStyle={styles.search}
      />
      {option('inherit', inheritLabel, null, () => onPick(null))}
      {suggested && !query.trim() && option(`suggested:${suggested.id}`, t('ipca.suggested', { name: suggested.name }), t(`ipca.level.${suggested.level}`), () => onPick(suggested))}
      {!hasClassification && <Text style={styles.hint}>{t('ipca.noClassification')}</Text>}
      {hasClassification && query.trim() !== '' && results.length === 0 && <Text style={styles.hint}>{t('ipca.noResults')}</Text>}
      <View>
        {results.map((node) => option(node.id, node.name, t(`ipca.level.${node.level}`), () => onPick(node)))}
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  search: {
    marginBottom: theme.spacing.sm,
  },
  option: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  pressed: {
    opacity: 0.6,
  },
  optionName: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  optionDetail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  hint: {
    paddingVertical: theme.spacing.sm,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
