import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Product } from '../../../../core/domain/entities';
import { CurrencyCode, MoneyInMinorUnits } from '../../../../core/money/Money';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AppModal } from '../../../../shared/components/AppModal';
import { theme } from '../../../../shared/theme/theme';

export interface ShelfCheckModalProps {
  readonly visible: boolean;
  readonly marketId: string;
  readonly currency: CurrencyCode;
  readonly productsById: ReadonlyMap<string, Product>;
  /** Already in the cart: their price is recorded with the purchase. */
  readonly excludedProductIds: ReadonlySet<string>;
  readonly onClose: () => void;
  readonly onSaved: (count: number) => void;
}

/** "Note a price without buying" for the items bought most often (anchor items). */
export const ShelfCheckModal: React.FC<ShelfCheckModalProps> = ({
  visible,
  marketId,
  currency,
  productsById,
  excludedProductIds,
  onClose,
  onSaved,
}) => {
  const { t, i18n } = useTranslation(['markets', 'common']);
  const services = useAppServices();
  const [productIds, setProductIds] = useState<ReadonlyArray<string>>([]);
  const [prices, setPrices] = useState<ReadonlyMap<string, MoneyInMinorUnits>>(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setPrices(new Map());
    setError(null);
    void services.markets.getAnchorItems.execute(marketId, excludedProductIds)
      .then(setProductIds)
      .catch(() => setProductIds([]));
  };

  const save = async () => {
    const entries = [...prices].filter(([, price]) => price > 0);
    setIsSaving(true);
    setError(null);
    try {
      for (const [productId, unitPriceInMinorUnits] of entries) {
        await services.markets.recordShelfPrice.execute({ productId, marketId, unitPriceInMinorUnits, currencyCode: currency });
      }
      onSaved(entries.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const filled = [...prices.values()].filter((price) => price > 0).length;
  const products = productIds.map((id) => productsById.get(id)).filter((product): product is Product => product !== undefined);

  return (
    <AppModal
      visible={visible}
      title={t('shelfCheck.title')}
      onClose={onClose}
      onShow={load}
      footer={(
        <View style={styles.actions}>
          <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={onClose} style={styles.button} />
          <AppButton title={t('shelfCheck.save')} onPress={() => void save()} loading={isSaving} disabled={filled === 0} style={styles.button} />
        </View>
      )}
    >
      <Text style={styles.hint}>{products.length > 0 ? t('shelfCheck.hint') : t('shelfCheck.empty')}</Text>
      {error && <Text style={styles.error}>{error}</Text>}
      {products.map((product) => (
        <View key={product.id} style={styles.row}>
          <Text style={styles.name}>{product.name}</Text>
          <AppCurrencyInput
            valueInCents={prices.get(product.id) ?? 0}
            currency={currency}
            locale={i18n.language}
            onChangeCents={(value) => setPrices((current) => new Map(current).set(product.id, value))}
            containerStyle={styles.input}
          />
        </View>
      ))}
    </AppModal>
  );
};

const styles = StyleSheet.create({
  hint: {
    marginBottom: theme.spacing.sm,
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  error: {
    marginBottom: theme.spacing.sm,
    color: theme.colors.danger,
    ...theme.typography.caption,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  name: {
    flexGrow: 1,
    flexBasis: 140,
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  input: {
    flexGrow: 1,
    flexBasis: 120,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  button: {
    flexGrow: 1,
    flexBasis: 120,
    minHeight: 48,
  },
});
