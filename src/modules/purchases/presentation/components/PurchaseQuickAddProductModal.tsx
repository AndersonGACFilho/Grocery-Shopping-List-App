import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Category } from '../../../../core/domain/entities';
import { CurrencyCode, MoneyInCents } from '../../../../core/money/Money';
import { AppQuantityStepper } from '../../../../shared/components/AppQuantityStepper';
import { theme } from '../../../../shared/theme/theme';
import { ProductFormModal } from '../../../products/presentation/components/ProductFormModal';

export interface PurchaseQuickAddValues {
  readonly name: string;
  readonly categoryId: string;
  readonly unitPriceInCents: MoneyInCents;
  readonly quantity: number;
  readonly addToCurrentPurchase: boolean;
}

interface PurchaseQuickAddProductModalProps {
  readonly visible: boolean;
  readonly categories: readonly Category[];
  readonly defaultCategoryId: string;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: PurchaseQuickAddValues) => Promise<void>;
}

/** Purchase-specific quick-create form; persistence remains in the parent use cases. */
export const PurchaseQuickAddProductModal: React.FC<PurchaseQuickAddProductModalProps> = ({
  visible,
  categories,
  defaultCategoryId,
  currency,
  locale,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation(['purchase', 'products', 'common']);
  const [name, setName] = React.useState('');
  const [categoryId, setCategoryId] = React.useState(defaultCategoryId);
  const [unitPriceInCents, setUnitPriceInCents] = React.useState<MoneyInCents>(0);
  const [quantity, setQuantity] = React.useState(1);
  const [addToCurrentPurchase, setAddToCurrentPurchase] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setName('');
    setCategoryId(defaultCategoryId);
    setUnitPriceInCents(0);
    setQuantity(1);
    setAddToCurrentPurchase(true);
    setError(null);
  }, [defaultCategoryId, visible]);

  const handleSubmit = async () => {
    if (!name.trim() || !categoryId) {
      setError(t('labels.name', { ns: 'common' }));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), categoryId, unitPriceInCents, quantity, addToCurrentPurchase });
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : t('feedback.errorTitle', { ns: 'common' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProductFormModal
      visible={visible}
      title={t('quickAddTitle', { ns: 'purchase' })}
      onClose={onClose}
      name={name}
      onChangeName={setName}
      categories={categories}
      categoryId={categoryId}
      onChangeCategoryId={setCategoryId}
      priceInCents={unitPriceInCents}
      onChangePriceInCents={setUnitPriceInCents}
      currency={currency}
      locale={locale}
      error={error}
      saving={saving}
      submitTitle={t(addToCurrentPurchase ? 'quickAddPurchaseAction' : 'quickAddLaterAction', { ns: 'purchase' })}
      onSubmit={() => { void handleSubmit(); }}
      persistentFooterContent={(
        <View style={styles.purchaseMode}>
          <TouchableOpacity
            activeOpacity={0.8}
            accessibilityRole="switch"
            accessibilityState={{ checked: addToCurrentPurchase }}
            onPress={() => setAddToCurrentPurchase((current) => !current)}
            style={styles.purchaseModeCopy}
          >
            <Text style={styles.purchaseModeTitle}>{t('quickAddCurrentToggle', { ns: 'purchase' })}</Text>
            <Text style={styles.purchaseModeHint}>
              {t(addToCurrentPurchase ? 'quickAddCurrentHint' : 'quickAddLaterHint', { ns: 'purchase' })}
            </Text>
          </TouchableOpacity>
          <Switch
            value={addToCurrentPurchase}
            onValueChange={setAddToCurrentPurchase}
            trackColor={{ false: theme.colors.border, true: theme.colors.primaryLight }}
            thumbColor={addToCurrentPurchase ? theme.colors.primary : theme.colors.textMuted}
          />
        </View>
      )}
    >
      <View style={styles.quantityField}>
        <Text style={styles.label}>{t('labels.quantity', { ns: 'common' })}</Text>
        <AppQuantityStepper
          value={quantity}
          minimum={0.001}
          onDecrement={() => setQuantity((value) => Math.max(0.001, value - 1))}
          onIncrement={() => setQuantity((value) => Math.min(999, value + 1))}
          onChangeValue={setQuantity}
        />
      </View>
    </ProductFormModal>
  );
};

const styles = StyleSheet.create({
  label: { ...theme.typography.captionMedium, color: theme.colors.textPrimary, marginBottom: theme.spacing.xs },
  quantityField: { marginBottom: theme.spacing.sm },
  purchaseMode: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
    marginBottom: theme.spacing.sm,
  },
  purchaseModeCopy: { flex: 1, minWidth: 0 },
  purchaseModeTitle: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  purchaseModeHint: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
});
