import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ShoppingList } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { theme } from '../../../../shared/theme/theme';
import { useListMarketTotals } from '../hooks/useListMarketTotals';
import { ListBestMarket } from './ListBestMarket';

export interface ShoppingListRowProps {
  readonly list: ShoppingList;
  readonly onOpen: () => void;
  readonly onUse: () => void;
  readonly onUseAsBase: () => void;
  readonly marketNames: ReadonlyMap<string, string>;
}

const STATUS_VARIANT = { draft: 'neutral', shopping: 'primary', completed: 'success' } as const;

export const ShoppingListRow: React.FC<ShoppingListRowProps> = ({ list, onOpen, onUse, onUseAsBase, marketNames }) => {
  const { t, i18n } = useTranslation('lists');
  const { totals, isLoading } = useListMarketTotals(list.items);
  const details = [
    t('itemCount', { count: list.items.length }),
    list.timesUsed > 0 ? t('timesUsed', { count: list.timesUsed }) : null,
    list.lastUsedAt ? t('lastUsed', { date: LocalDate.parse(list.lastUsedAt.slice(0, 10)).formatDisplay(i18n.language) }) : null,
  ].filter(Boolean).join(' · ');

  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityHint={t('viewList')} style={styles.summary}>
        <View style={styles.titleRow}>
          <Text style={styles.name}>{list.name}</Text>
          <AppBadge label={t(`status.${list.status}`)} variant={STATUS_VARIANT[list.status]} />
        </View>
        <Text style={styles.details}>{details}</Text>
      </Pressable>
      {list.items.length > 0 && <ListBestMarket totals={totals} isLoading={isLoading} marketNames={marketNames} />}
      <View style={styles.actions}>
        <AppButton title={t('use')} size="sm" onPress={onUse} disabled={list.items.length === 0} style={styles.action} />
        <AppButton title={t('useAsBase')} size="sm" variant="secondary" onPress={onUseAsBase} style={styles.action} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  summary: {
    minHeight: 48,
    gap: theme.spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  name: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    ...theme.typography.h3,
  },
  details: {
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
    flexBasis: 120,
    minHeight: 48,
  },
});
