import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MeasureUnit, PackageUnit } from '../../../../core/domain/entities';
import { IpcaNode } from '../../../../core/pricing/IpcaTree';
import { AppInput } from '../../../../shared/components/AppInput';
import { SegmentedControl } from '../../../../shared/components/SegmentedControl';
import { theme } from '../../../../shared/theme/theme';
import { ProductPricingForm } from '../hooks/useProductPricingForm';

const MEASURE_UNITS: ReadonlyArray<MeasureUnit> = ['un', 'kg', 'l'];
const PACKAGE_UNITS: ReadonlyArray<PackageUnit> = ['g', 'kg', 'ml', 'l'];

export interface ProductPricingFieldsProps {
  readonly form: ProductPricingForm;
  readonly nodes: ReadonlyMap<string, IpcaNode>;
  /** The IPCA picker is shown by the screen, over the hidden form. */
  readonly onOpenPicker: () => void;
}

/** Unit, package content and IPCA node: how this product's prices are compared. */
export const ProductPricingFields: React.FC<ProductPricingFieldsProps> = ({ form, nodes, onOpenPicker }) => {
  const { t } = useTranslation('markets');
  const { state } = form;
  const node = state.ipcaCategoryId ? nodes.get(state.ipcaCategoryId) ?? null : null;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t('measure.label')}</Text>
      <SegmentedControl
        options={MEASURE_UNITS.map((unit) => ({ value: unit, label: t(`measure.${unit}`) }))}
        value={state.measureUnit}
        onChange={(measureUnit) => form.change({ measureUnit })}
        accessibilityLabel={t('measure.label')}
      />

      {state.measureUnit === 'un' && (
        <View style={styles.package}>
          <AppInput
            label={t('measure.package')}
            helperText={t('measure.packageHint')}
            value={state.packageSizeText}
            onChangeText={(packageSizeText) => form.change({ packageSizeText })}
            placeholder={t('measure.packageNotSet')}
            keyboardType="decimal-pad"
            error={form.validate()}
            maxLength={9}
          />
          <SegmentedControl
            options={PACKAGE_UNITS.map((unit) => ({ value: unit, label: unit === 'l' ? 'L' : unit }))}
            value={state.packageUnit}
            onChange={(packageUnit) => form.change({ packageUnit })}
            accessibilityLabel={t('measure.packageUnit')}
          />
        </View>
      )}

      <Text style={styles.label}>{t('ipca.label')}</Text>
      <Pressable
        onPress={onOpenPicker}
        accessibilityRole="button"
        accessibilityLabel={`${t('ipca.label')}: ${node?.name ?? t('ipca.useCategory')}`}
        style={({ pressed }) => [styles.picker, pressed && styles.pressed]}
      >
        <Text style={styles.pickerValue}>{node?.name ?? t('ipca.useCategory')}</Text>
        {node && <Text style={styles.pickerDetail}>{t(`ipca.level.${node.level}`)}</Text>}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  label: {
    marginTop: theme.spacing.xs,
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  package: {
    gap: theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  picker: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  pickerValue: {
    color: theme.colors.textPrimary,
    ...theme.typography.body,
  },
  pickerDetail: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
});
