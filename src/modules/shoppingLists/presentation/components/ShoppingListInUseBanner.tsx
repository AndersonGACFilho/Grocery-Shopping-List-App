import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ShoppingList } from '../../../../core/domain/entities';
import { AppButton } from '../../../../shared/components/AppButton';
import { theme } from '../../../../shared/theme/theme';

export interface ShoppingListInUseBannerProps {
  readonly list: ShoppingList;
  readonly productsInCart: ReadonlySet<string>;
  readonly onView: () => void;
  readonly onStop: () => void;
}

export const ShoppingListInUseBanner: React.FC<ShoppingListInUseBannerProps> = ({ list, productsInCart, onView, onStop }) => {
  const { t } = useTranslation('lists');
  const inCart = list.items.filter((item) => productsInCart.has(item.productId)).length;

  return (
    <View style={styles.banner} accessibilityRole="summary">
      <Text style={styles.title}>{t('inUse', { name: list.name })}</Text>
      <Text style={styles.progress}>{t('inUseProgress', { inCart, total: list.items.length })}</Text>
      <View style={styles.actions}>
        <AppButton title={t('viewList')} size="sm" variant="secondary" onPress={onView} style={styles.action} />
        <AppButton title={t('stopUsing')} size="sm" variant="ghost" onPress={onStop} style={styles.action} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    gap: theme.spacing.xs,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.accentLight,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  progress: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 110,
    minHeight: 48,
  },
});
