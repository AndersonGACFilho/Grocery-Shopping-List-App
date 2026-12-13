import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Product, PurchaseWithItems, ShoppingList } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { theme } from '../../../../shared/theme/theme';
import { PurchaseRecommendations } from '../../application/ShoppingListUseCases';

export interface PurchaseRecommendationsPanelProps {
  readonly recommendations: PurchaseRecommendations;
  readonly productsById: ReadonlyMap<string, Product>;
  readonly onStartWithoutList: () => void;
  readonly onUseList: (list: ShoppingList) => void;
  readonly onUseAsBase: (list: ShoppingList) => void;
  readonly onRepeatPurchase: (purchase: PurchaseWithItems) => void;
  readonly onAddProduct: (product: Product) => void;
  readonly onSeeAllLists: () => void;
}

/** Shown while the cart is empty: buying without a list stays the first option. */
export const PurchaseRecommendationsPanel: React.FC<PurchaseRecommendationsPanelProps> = ({
  recommendations,
  productsById,
  onStartWithoutList,
  onUseList,
  onUseAsBase,
  onRepeatPurchase,
  onAddProduct,
  onSeeAllLists,
}) => {
  const { t, i18n } = useTranslation('lists');
  const { lists, lastPurchase, frequentItems } = recommendations;
  const frequentProducts = frequentItems
    .map((item) => productsById.get(item.productId))
    .filter((product): product is Product => product !== undefined);

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t('recommendations.title')}</Text>
      <AppButton title={t('recommendations.startWithoutList')} variant="secondary" onPress={onStartWithoutList} style={styles.wide} />

      {lists.map(({ list, reason }) => (
        <View key={list.id} style={styles.list}>
          <View style={styles.listHeader}>
            <Text style={styles.listName}>{list.name}</Text>
            <AppBadge label={t(reason === 'recent' ? 'recommendations.recent' : 'recommendations.mostUsed')} variant="neutral" />
          </View>
          <Text style={styles.detail}>{t('itemCount', { count: list.items.length })}</Text>
          <View style={styles.actions}>
            <AppButton title={t('use')} size="sm" onPress={() => onUseList(list)} disabled={list.items.length === 0} style={styles.action} />
            <AppButton title={t('useAsBase')} size="sm" variant="ghost" onPress={() => onUseAsBase(list)} style={styles.action} />
          </View>
        </View>
      ))}

      {lastPurchase && lastPurchase.items.length > 0 && (
        <AppButton
          title={t('recommendations.repeatPurchase', { date: LocalDate.parse(lastPurchase.purchaseDate).formatDisplay(i18n.language) })}
          variant="ghost"
          onPress={() => onRepeatPurchase(lastPurchase)}
          style={styles.wide}
        />
      )}

      {frequentProducts.length > 0 && (
        <View style={styles.frequent}>
          <Text style={styles.subtitle}>{t('recommendations.frequentItems')}</Text>
          <View style={styles.chips}>
            {frequentProducts.map((product) => (
              <Pressable
                key={product.id}
                onPress={() => onAddProduct(product)}
                accessibilityRole="button"
                accessibilityLabel={t('recommendations.addFrequent', { name: product.name })}
                style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
              >
                <Text style={styles.chipText}>+ {product.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <AppButton title={t('recommendations.seeAllLists')} variant="ghost" onPress={onSeeAllLists} style={styles.wide} />
    </AppCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.h3,
  },
  subtitle: {
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
  },
  wide: {
    minHeight: 48,
  },
  list: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  listHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  listName: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  detail: {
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
  frequent: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  chip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primaryLight,
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipText: {
    color: theme.colors.primaryDark,
    ...theme.typography.bodyMedium,
  },
});
