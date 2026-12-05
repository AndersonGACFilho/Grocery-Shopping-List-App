import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { IpcaNode } from '../../../../core/pricing/IpcaTree';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { theme } from '../../../../shared/theme/theme';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { IpcaCoverage, IpcaSuggestions } from '../../application/IpcaMappingUseCases';
import { IpcaNodePickerModal } from '../components/IpcaNodePickerModal';
import { useIpcaNodes } from '../hooks/useIpcaNodes';

type Target = { readonly kind: 'product' | 'category'; readonly id: string; readonly suggested: IpcaNode | null };

/** Confirms name-based IPCA suggestions in batch and maps categories to any node. */
export const IpcaMappingReviewScreen: React.FC = () => {
  const { t } = useTranslation(['markets', 'products']);
  const services = useAppServices();
  const nodes = useIpcaNodes();
  const { categories, loadCategories } = useCategoriesStore();
  const [suggestions, setSuggestions] = useState<IpcaSuggestions>({ products: [], categories: [] });
  const [coverage, setCoverage] = useState<IpcaCoverage | null>(null);
  const [picking, setPicking] = useState<Target | null>(null);
  const changed = useRef(false);

  const load = useCallback(() => {
    void Promise.all([services.markets.suggestIpcaMappings.execute(), services.markets.getIpcaCoverage.execute()])
      .then(([nextSuggestions, nextCoverage]) => {
        setSuggestions(nextSuggestions);
        setCoverage(nextCoverage);
      })
      .catch(() => undefined);
    void loadCategories(services);
  }, [loadCategories, services]);

  useFocusEffect(useCallback(() => {
    load();
    return () => {
      // Newly used nodes need their rates: fetched once, when leaving.
      if (changed.current) void services.markets.refreshInflationIndex.execute().catch(() => undefined);
      changed.current = false;
    };
  }, [load, services]));

  const assign = async (target: Pick<Target, 'kind' | 'id'>, node: IpcaNode | null) => {
    if (target.kind === 'product') await services.markets.setProductIpcaCategory.execute(target.id, node?.id ?? null);
    else await services.markets.setCategoryIpcaCategory.execute(target.id, node?.id ?? null);
    changed.current = true;
    load();
  };

  const ignore = async (target: Pick<Target, 'kind' | 'id'>) => {
    await services.markets.ignoreIpcaSuggestion.execute(target.kind, target.id);
    load();
  };

  const pending = [
    ...suggestions.products.map(({ target, match }) => ({ kind: 'product' as const, id: target.id, name: target.name, node: match.node })),
    ...suggestions.categories.map(({ target, match }) => ({ kind: 'category' as const, id: target.id, name: target.name, node: match.node })),
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {coverage && (
        <Text style={styles.hint}>
          {coverage.hasClassification
            ? t('review.coverage', { product: coverage.byProduct, category: coverage.byCategory, aggregate: coverage.byAggregate })
            : t('ipca.noClassification')}
        </Text>
      )}

      <Text style={styles.section}>{t('review.suggestions')}</Text>
      {pending.length === 0 && <Text style={styles.hint}>{t('review.empty')}</Text>}
      {pending.map((entry) => (
        <AppCard key={`${entry.kind}:${entry.id}`} style={styles.card}>
          <Text style={styles.name}>{entry.name}</Text>
          <Text style={styles.hint}>→ {entry.node.name} · {t(`ipca.level.${entry.node.level}`)}</Text>
          <View style={styles.actions}>
            <AppButton title={t('review.confirm')} size="sm" onPress={() => void assign(entry, entry.node)} style={styles.action} />
            <AppButton title={t('review.change')} size="sm" variant="secondary" onPress={() => setPicking({ kind: entry.kind, id: entry.id, suggested: entry.node })} style={styles.action} />
            <AppButton title={t('review.ignore')} size="sm" variant="ghost" onPress={() => void ignore(entry)} style={styles.action} />
          </View>
        </AppCard>
      ))}

      <Text style={styles.section}>{t('review.categories')}</Text>
      {categories.map((category) => {
        const node = category.ipcaCategoryId ? nodes.get(category.ipcaCategoryId) : undefined;
        return (
          <View key={category.id} style={styles.categoryRow}>
            <View style={styles.categoryInfo}>
              <Text style={styles.name}>{category.name}</Text>
              <Text style={styles.hint}>{node ? `${node.name} · ${t(`ipca.level.${node.level}`)}` : t('review.notMapped')}</Text>
            </View>
            <AppButton title={t('review.change')} size="sm" variant="secondary" onPress={() => setPicking({ kind: 'category', id: category.id, suggested: null })} style={styles.change} />
          </View>
        );
      })}

      <IpcaNodePickerModal
        visible={picking !== null}
        suggested={picking?.suggested ?? null}
        hasClassification={nodes.size > 0}
        inheritLabel={picking?.kind === 'product' ? t('ipca.useCategory') : t('review.notMapped')}
        onClose={() => setPicking(null)}
        onPick={(node) => {
          const target = picking;
          setPicking(null);
          if (target) void assign(target, node);
        }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    gap: theme.spacing.sm,
    padding: theme.layout.screenGutter,
    paddingBottom: theme.spacing.xxl * 2,
  },
  section: {
    marginTop: theme.spacing.md,
    color: theme.colors.textSecondary,
    ...theme.typography.captionMedium,
    textTransform: 'uppercase',
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  card: {
    gap: theme.spacing.xs,
  },
  name: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyBold,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 90,
    minHeight: 48,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  categoryInfo: {
    flexGrow: 1,
    flexBasis: 160,
    gap: 2,
  },
  change: {
    minHeight: 48,
  },
});
