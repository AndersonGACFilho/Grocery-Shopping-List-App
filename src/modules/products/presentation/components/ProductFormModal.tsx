import React from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Category } from '../../../../core/domain/entities';
import { CurrencyCode, MoneyInCents } from '../../../../core/money/Money';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { theme } from '../../../../shared/theme/theme';
import { trimDisplayText } from '../../../../shared/utils/displayText';

interface ProductFormModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly name: string;
  readonly onChangeName: (value: string) => void;
  readonly categories: readonly Category[];
  readonly categoryId: string;
  readonly onChangeCategoryId: (value: string) => void;
  readonly priceInCents: MoneyInCents;
  readonly onChangePriceInCents: (value: MoneyInCents) => void;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
  readonly submitTitle: string;
  readonly cancelTitle?: string;
  readonly saving?: boolean;
  readonly onAddCategory?: () => void;
  readonly children?: React.ReactNode;
  /** Content such as purchase mode that must remain visible above the keyboard. */
  readonly persistentFooterContent?: React.ReactNode;
}

/** Shared product editor. Purchase creation extends this form instead of duplicating it. */
export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  visible,
  title,
  name,
  onChangeName,
  categories,
  categoryId,
  onChangeCategoryId,
  priceInCents,
  onChangePriceInCents,
  currency,
  locale,
  error,
  onClose,
  onSubmit,
  submitTitle,
  cancelTitle,
  saving = false,
  onAddCategory,
  children,
  persistentFooterContent,
}) => {
  const { t } = useTranslation(['products', 'common']);
  const nameRef = React.useRef<TextInput>(null);

  const focusName = React.useCallback(() => {
    requestAnimationFrame(() => nameRef.current?.focus());
  }, []);

  return (
    <AppModal
      visible={visible}
      title={title}
      onClose={onClose}
      onShow={focusName}
      widthPercent={92}
      bodyContentStyle={styles.body}
      contentContainerStyle={styles.card}
      headerStyle={styles.header}
      titleStyle={styles.title}
      footerStyle={styles.footer}
      footer={(
        <>
          {persistentFooterContent}
          <View style={styles.actions}>
            {cancelTitle ? (
              <AppButton
                title={cancelTitle}
                variant="secondary"
                onPress={onClose}
                style={styles.action}
              />
            ) : null}
            <AppButton
              title={submitTitle}
              loading={saving}
              onPress={onSubmit}
              style={styles.action}
            />
          </View>
        </>
      )}
    >
      <AppInput
        ref={nameRef}
        label={t('labels.name', { ns: 'common' })}
        value={name}
        onChangeText={onChangeName}
        placeholder={t('namePlaceholder', { ns: 'products' })}
        error={error}
        containerStyle={styles.field}
        returnKeyType="next"
      />

      <View style={styles.categoryLabelRow}>
        <Text style={styles.label}>{t('labels.category', { ns: 'common' })}</Text>
        {onAddCategory ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              Keyboard.dismiss();
              onAddCategory();
            }}
          >
            <Text style={styles.addCategory}>{t('addCategoryAction', { ns: 'products' })}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
        keyboardShouldPersistTaps="always"
      >
        {categories.map((category) => {
          const selected = category.id === categoryId;
          return (
            <TouchableOpacity
              key={category.id}
              style={[styles.category, selected && styles.categorySelected]}
              onPress={() => onChangeCategoryId(category.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>
                {trimDisplayText(category.name)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <AppCurrencyInput
        label={t('lastPriceLabel', { ns: 'products' })}
        valueInCents={priceInCents}
        onChangeCents={onChangePriceInCents}
        currency={currency}
        locale={locale}
        containerStyle={styles.field}
      />

      {children}
    </AppModal>
  );
};

const styles = StyleSheet.create({
  card: { maxWidth: 480, maxHeight: '96%' },
  header: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    borderBottomWidth: 0,
  },
  title: { ...theme.typography.h3 },
  body: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
  },
  footer: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    borderTopColor: theme.colors.borderLight,
  },
  field: { marginBottom: theme.spacing.sm },
  categoryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  label: { ...theme.typography.captionMedium, color: theme.colors.textPrimary },
  addCategory: { ...theme.typography.captionMedium, color: theme.colors.primaryDark },
  categories: { gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  category: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  categorySelected: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  categoryText: { ...theme.typography.captionMedium, color: theme.colors.textSecondary },
  categoryTextSelected: { color: theme.colors.primaryDark },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  action: { flex: 1 },
});
