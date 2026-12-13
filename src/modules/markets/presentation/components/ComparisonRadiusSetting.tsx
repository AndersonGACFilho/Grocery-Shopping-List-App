import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ComparisonRadiusKm, PROXIMITY_CONFIG, isValidComparisonRadiusKm } from '../../../../core/domain/MarketProximity';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { SegmentedControl } from '../../../../shared/components/SegmentedControl';
import { theme } from '../../../../shared/theme/theme';

const UNLIMITED = 'unlimited';
const CUSTOM = 'custom';
const SHORTCUTS: ReadonlyArray<number> = PROXIMITY_CONFIG.radiusShortcutsKm;

export interface ComparisonRadiusSettingProps {
  readonly value: ComparisonRadiusKm;
  readonly onChange: (radius: ComparisonRadiusKm) => void;
}

function optionOf(radius: ComparisonRadiusKm): string {
  if (radius === null) return UNLIMITED;
  return SHORTCUTS.includes(radius) ? String(radius) : CUSTOM;
}

/** "Comparison radius": 5 / 15 / 30 km, no limit, or a custom value from 1 to 200 km. */
export const ComparisonRadiusSetting: React.FC<ComparisonRadiusSettingProps> = ({ value, onChange }) => {
  const { t } = useTranslation('markets');
  const [option, setOption] = useState(optionOf(value));
  const [customText, setCustomText] = useState(value !== null && !SHORTCUTS.includes(value) ? String(value) : '');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setOption(optionOf(value));
    if (value !== null && !SHORTCUTS.includes(value)) setCustomText(String(value));
  }, [value]);

  const choose = (next: string) => {
    setOption(next);
    setInvalid(false);
    if (next === UNLIMITED) onChange(null);
    else if (next !== CUSTOM) onChange(Number(next));
  };

  const applyCustom = () => {
    const km = Number(customText.trim().replace(',', '.'));
    if (!Number.isInteger(km) || !isValidComparisonRadiusKm(km)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange(km);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t('settings.comparisonRadius')}</Text>
      <SegmentedControl<string>
        options={[
          ...SHORTCUTS.map((km) => ({ value: String(km), label: t('settings.comparisonRadiusOption', { km }) })),
          { value: UNLIMITED, label: t('settings.comparisonRadiusUnlimited') },
          { value: CUSTOM, label: t('settings.comparisonRadiusCustom') },
        ]}
        value={option}
        onChange={choose}
        accessibilityLabel={t('settings.comparisonRadius')}
      />
      {option === CUSTOM && (
        <View style={styles.custom}>
          <AppInput
            label={t('settings.comparisonRadiusCustomLabel')}
            value={customText}
            onChangeText={(text) => {
              setCustomText(text);
              setInvalid(false);
            }}
            onSubmitEditing={applyCustom}
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={3}
            error={invalid ? t('settings.comparisonRadiusInvalid') : null}
            containerStyle={styles.input}
          />
          <AppButton title={t('settings.comparisonRadiusApply')} size="sm" variant="secondary" onPress={applyCustom} style={styles.apply} />
        </View>
      )}
      <Text style={styles.hint}>{t('settings.comparisonRadiusHint')}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.sm,
  },
  label: {
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  custom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: theme.spacing.sm,
  },
  input: {
    flexGrow: 1,
    flexBasis: 160,
  },
  apply: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: 48,
  },
});
