import React from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Category } from '../../../../core/domain/entities';
import { CurrencyCode, MoneyInCents } from '../../../../core/money/Money';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppQuantityStepper } from '../../../../shared/components/AppQuantityStepper';
import { theme } from '../../../../shared/theme/theme';

export type QuickAddDestination = 'planned' | 'selected';

export interface PurchaseQuickAddValues {
  readonly name: string;
  readonly categoryId: string;
  readonly unitPriceInCents: MoneyInCents;
  readonly quantity: number;
  readonly destination: QuickAddDestination;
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
  const nameRef = React.useRef<TextInput>(null);
  const [name, setName] = React.useState('');
  const [categoryId, setCategoryId] = React.useState(defaultCategoryId);
  const [unitPriceInCents, setUnitPriceInCents] = React.useState<MoneyInCents>(0);
  const [quantity, setQuantity] = React.useState(1);
  const [destination, setDestination] = React.useState<QuickAddDestination>('selected');
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setName('');
    setCategoryId(defaultCategoryId);
    setUnitPriceInCents(0);
    setQuantity(1);
    setDestination('selected');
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
      await onSubmit({ name: name.trim(), categoryId, unitPriceInCents, quantity, destination });
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : t('feedback.errorTitle', { ns: 'common' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={t('quickAddTitle', { ns: 'purchase' })}
      onClose={onClose}
      onShow={() => requestAnimationFrame(() => nameRef.current?.focus())}
      widthPercent={92}
      bodyContentStyle={styles.body}
      footer={(
        <View style={styles.actions}>
          <AppButton title={t('actions.cancel', { ns: 'common' })} variant="ghost" onPress={onClose} style={styles.action} />
          <AppButton title={t('actions.add', { ns: 'common' })} loading={saving} onPress={() => { void handleSubmit(); }} style={styles.action} />
        </View>
      )}
    >
      <AppInput
        ref={nameRef}
        label={t('labels.name', { ns: 'common' })}
        value={name}
        onChangeText={setName}
        placeholder={t('namePlaceholder', { ns: 'products' })}
        error={error}
        containerStyle={styles.field}
      />

      <Text style={styles.label}>{t('labels.category', { ns: 'common' })}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories} keyboardShouldPersistTaps="always">
        {categories.map((category) => {
          const selected = category.id === categoryId;
          return (
            <TouchableOpacity
              key={category.id}
              style={[styles.category, selected && styles.categorySelected]}
              onPress={() => setCategoryId(category.id)}
            >
              <Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <AppCurrencyInput
        label={t('lastPriceLabel', { ns: 'products' })}
        valueInCents={unitPriceInCents}
        onChangeCents={setUnitPriceInCents}
        currency={currency}
        locale={locale}
        containerStyle={styles.field}
      />

      <Text style={styles.label}>{t('labels.quantity', { ns: 'common' })}</Text>
      <AppQuantityStepper
        value={quantity}
        onDecrement={() => setQuantity((value) => Math.max(1, value - 1))}
        onIncrement={() => setQuantity((value) => Math.min(999, value + 1))}
      />

      <Text style={[styles.label, styles.destinationLabel]}>{t('quickAddDestination', { ns: 'purchase' })}</Text>
      <View style={styles.destinationRow}>
        {(['planned', 'selected'] as const).map((option) => {
          const selected = destination === option;
          return (
            <TouchableOpacity
              key={option}
              style={[styles.destination, selected && styles.destinationSelected]}
              onPress={() => setDestination(option)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.destinationText, selected && styles.destinationTextSelected]}>
                {t(option === 'planned' ? 'quickAddPlanned' : 'quickAddSelected', { ns: 'purchase' })}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  body: { padding: theme.spacing.md },
  field: { marginBottom: theme.spacing.sm },
  label: { ...theme.typography.captionMedium, color: theme.colors.textPrimary, marginBottom: theme.spacing.xs },
  categories: { gap: theme.spacing.xs, paddingBottom: theme.spacing.md },
  category: { paddingHorizontal: theme.spacing.md, minHeight: 38, justifyContent: 'center', borderRadius: theme.radius.full, backgroundColor: theme.colors.surfaceMuted },
  categorySelected: { backgroundColor: theme.colors.primaryLight },
  categoryText: { ...theme.typography.captionMedium, color: theme.colors.textSecondary },
  categoryTextSelected: { color: theme.colors.primaryDark },
  destinationLabel: { marginTop: theme.spacing.md },
  destinationRow: { flexDirection: 'row', gap: theme.spacing.sm },
  destination: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceMuted },
  destinationSelected: { backgroundColor: theme.colors.primaryLight, borderWidth: 1, borderColor: theme.colors.primary },
  destinationText: { ...theme.typography.captionMedium, color: theme.colors.textSecondary },
  destinationTextSelected: { color: theme.colors.primaryDark },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  action: { flex: 1 },
});
