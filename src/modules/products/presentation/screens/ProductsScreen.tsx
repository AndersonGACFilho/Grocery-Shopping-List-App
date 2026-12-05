import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
  Keyboard,
  TextInput,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProductsStackParamList } from '../../../../app/navigation/types';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useProductsStore } from '../useProductsStore';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { trimDisplayText } from '../../../../shared/utils/displayText';
import { Product, ProductOccurrence } from '../../../../core/domain/entities';
import { LocalDate } from '../../../../core/date/LocalDate';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import PencilSquareIcon from 'react-native-bootstrap-icons/icons/pencil-square';
import TrashIcon from 'react-native-bootstrap-icons/icons/trash';
import { findUncategorizedCategory } from '../../../categories/application/CategoryUseCases';
import { FloatingQuickAddButton } from '../../../../shared/components/FloatingQuickAddButton';
import { ProductFormModal } from '../components/ProductFormModal';
import { SegmentedControl } from '../../../../shared/components/SegmentedControl';
import { IpcaNodePickerModal } from '../../../markets/presentation/components/IpcaNodePickerModal';
import { MarketsList } from '../../../markets/presentation/components/MarketsList';
import { ProductPricingFields } from '../../../markets/presentation/components/ProductPricingFields';
import { useIpcaNodes } from '../../../markets/presentation/hooks/useIpcaNodes';
import { useProductPricingForm } from '../../../markets/presentation/hooks/useProductPricingForm';
import { IpcaNode } from '../../../../core/pricing/IpcaTree';

type CatalogSegment = 'products' | 'markets';

export const ProductsScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['products', 'common', 'markets']);
  const services = useAppServices();
  const { currency } = useCurrency();
  const navigation = useNavigation<NativeStackNavigationProp<ProductsStackParamList>>();
  const pricing = useProductPricingForm();
  const ipcaNodes = useIpcaNodes();
  const [segment, setSegment] = useState<CatalogSegment>('products');
  const [suggestedIpcaNode, setSuggestedIpcaNode] = useState<IpcaNode | null>(null);

  const {
    products,
    searchQuery,
    selectedCategoryId,
    loadProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    setSearchQuery,
    setSelectedCategoryId,
  } = useProductsStore();

  const { categories, loadCategories, createCategory } = useCategoriesStore();

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [priceHistory, setPriceHistory] = useState<ProductOccurrence[]>([]);

  // Form states
  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formPriceInCents, setFormPriceInCents] = useState<number | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [feedback, setFeedback] = useState<{ title: string; message: string; variant: 'success' | 'error' } | null>(null);
  const newCategoryInputRef = React.useRef<TextInput>(null);

  useEffect(() => {
    loadProducts(services);
    loadCategories(services);
  }, [services, loadProducts, loadCategories]);

  useFocusEffect(React.useCallback(() => {
    void loadProducts(services);
    void loadCategories(services);
  }, [loadCategories, loadProducts, services]));

  const categoryMap = new Map(categories.map((c) => [c.id, trimDisplayText(c.name)]));
  // Filtered products
  const filteredProducts = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategoryId ? p.categoryId === selectedCategoryId : true;
    return matchesSearch && matchesCategory;
  });

  const openAddModal = () => {
    Keyboard.dismiss();
    setEditingProduct(null);
    setFormName('');
    setFormCategoryId(findUncategorizedCategory(categories)?.id ?? '');
    setFormPriceInCents(null);
    setFormError(null);
    pricing.reset(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    Keyboard.dismiss();
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategoryId(product.categoryId);
    setFormPriceInCents(product.lastPriceInCents ?? null);
    setFormError(null);
    pricing.reset(product);
    setIsAddModalOpen(true);
  };

  const openIpcaPicker = () => {
    setSuggestedIpcaNode(null);
    void services.markets.suggestProductIpcaNode.execute(formName).then(setSuggestedIpcaNode).catch(() => undefined);
    pricing.setPickerOpen(true);
  };

  useEffect(() => {
    if (!isCategoryModalOpen) return;
    const timer = setTimeout(() => newCategoryInputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [isCategoryModalOpen]);

  const handleSaveProduct = async () => {
    if (!formName.trim()) {
      setFormError(t('labels.name', { ns: 'common' }) + ' ' + t('actions.add', { ns: 'common' }));
      return;
    }
    if (!formCategoryId) {
      setFormError(t('categoryRequired'));
      return;
    }

    const priceCents = formPriceInCents;
    const pricingError = pricing.validate();
    if (pricingError) {
      setFormError(pricingError);
      return;
    }

    try {
      let saved: Product;
      if (editingProduct) {
        saved = await updateProduct(services, {
          id: editingProduct.id,
          name: formName,
          categoryId: formCategoryId,
          lastPriceInCents: priceCents,
          lastPriceCurrencyCode: priceCents !== editingProduct.lastPriceInCents
            ? currency
            : editingProduct.lastPriceCurrencyCode,
        });
      } else {
        saved = await createProduct(services, {
          name: formName,
          categoryId: formCategoryId,
          initialPriceInCents: priceCents,
          initialPriceCurrencyCode: currency,
        });
      }
      await pricing.save(saved.id);
      await loadProducts(services);
      setIsAddModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('saveError'));
    }
  };

  const handleDeleteProduct = async () => {
    if (!productToDelete) return;
    try {
      await deleteProduct(services, productToDelete.id);
      setProductToDelete(null);
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : 'Failed to delete product', variant: 'error' });
    }
  };

  const handleOpenHistory = async (product: Product) => {
    setHistoryProduct(product);
    try {
      const data = await services.getProductPriceHistoryUseCase.execute(product.id);
      setPriceHistory(data.history);
    } catch {
      setPriceHistory([]);
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      const newCat = await createCategory(services, newCatName.trim());
      setFormCategoryId(newCat.id);
      setNewCatName('');
      setIsCategoryModalOpen(false);
    } catch (err: unknown) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: err instanceof Error ? err.message : 'Failed to add category', variant: 'error' });
    }
  };

  const renderProductItem = ({ item }: { item: Product }) => {
    const categoryName = categoryMap.get(item.categoryId) || 'Outros';
    const formattedDate = item.lastPurchaseDate
      ? LocalDate.parse(item.lastPurchaseDate).formatDisplay(i18n.language)
      : null;

    return (
      <TouchableOpacity
        style={styles.productCard}
        onPress={() => handleOpenHistory(item)}
        activeOpacity={0.7}
      >
        <View style={styles.productInfo}>
              <Text style={styles.productName}>{trimDisplayText(item.name)}</Text>
          <View style={styles.badgeRow}>
            <AppBadge label={categoryName} variant="neutral" />
            {formattedDate && (
              <Text style={styles.lastDateText}>
                {t('labels.lastPurchaseDate', { ns: 'common' })}: {formattedDate}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.productPriceCol}>
          {item.lastPriceInCents != null ? (
            <MoneyText cents={item.lastPriceInCents} variant="spent" currency={item.lastPriceCurrencyCode ?? undefined} style={styles.priceText} />
          ) : (
            <Text style={styles.noPriceText}>-</Text>
          )}

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={() => openEditModal(item)}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Editar produto"
            >
              <PencilSquareIcon
                width={22}
                height={22}
                viewBox="0 0 16 16"
                fill={theme.colors.textSecondary}
                pointerEvents="none"
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setProductToDelete(item)}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Excluir produto"
            >
              <TrashIcon
                width={22}
                height={22}
                viewBox="0 0 16 16"
                fill={theme.colors.danger}
                pointerEvents="none"
              />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'products' })}
        subtitle={t('subtitle', { ns: 'products' })}
      />

      <SegmentedControl<CatalogSegment>
        options={[
          { value: 'products', label: t('segment.products', { ns: 'markets' }) },
          { value: 'markets', label: t('segment.markets', { ns: 'markets' }) },
        ]}
        value={segment}
        onChange={setSegment}
        style={styles.segment}
      />

      {segment === 'markets' ? <MarketsList currency={currency} /> : (
      <>
      {/* Search Input */}
      <View style={styles.searchContainer}>
        <AppInput
          placeholder={t('searchPlaceholder', { ns: 'products' })}
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearable
          clearAccessibilityLabel={t('actions.clearSearch', { ns: 'common' })}
          containerStyle={styles.searchInputContainer}
        />
      </View>

      {/* Category Filter Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContent}>
          <TouchableOpacity
            style={[styles.chip, selectedCategoryId === null && styles.activeChip]}
            onPress={() => setSelectedCategoryId(null)}
          >
            <Text style={[styles.chipText, selectedCategoryId === null && styles.activeChipText]}>
              {t('filterAllCategories', { ns: 'products' })}
            </Text>
          </TouchableOpacity>

          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.chip, selectedCategoryId === cat.id && styles.activeChip]}
              onPress={() => setSelectedCategoryId(cat.id)}
            >
              <Text style={[styles.chipText, selectedCategoryId === cat.id && styles.activeChipText]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Products List */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        renderItem={renderProductItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyStateView
            message={t('noProducts', { ns: 'products' })}
          />
        }
      />

      <FloatingQuickAddButton
        accessibilityLabel={t('addProduct', { ns: 'products' })}
        onPress={openAddModal}
      />
      </>
      )}

      {/* Shared product form; purchase quick-add extends this same component. */}
      <ProductFormModal
        visible={isAddModalOpen && !isCategoryModalOpen && !pricing.isPickerOpen}
        title={editingProduct ? t('editProduct') : t('addProduct')}
        name={formName}
        onChangeName={setFormName}
        categories={categories}
        categoryId={formCategoryId}
        onChangeCategoryId={setFormCategoryId}
        priceInCents={formPriceInCents ?? 0}
        onChangePriceInCents={setFormPriceInCents}
        currency={currency}
        locale={i18n.language}
        error={formError}
        submitTitle={t('actions.save', { ns: 'common' })}
        cancelTitle={t('actions.cancel', { ns: 'common' })}
        onSubmit={() => { void handleSaveProduct(); }}
        onClose={() => setIsAddModalOpen(false)}
        onAddCategory={() => {
          setNewCatName('');
          setIsCategoryModalOpen(true);
        }}
      >
        <ProductPricingFields form={pricing} nodes={ipcaNodes} onOpenPicker={openIpcaPicker} />
      </ProductFormModal>

      <IpcaNodePickerModal
        visible={isAddModalOpen && pricing.isPickerOpen}
        suggested={suggestedIpcaNode}
        hasClassification={ipcaNodes.size > 0}
        inheritLabel={t('ipca.useCategory', { ns: 'markets' })}
        onClose={() => pricing.setPickerOpen(false)}
        onPick={(node) => {
          pricing.change({ ipcaCategoryId: node?.id ?? null });
          pricing.setPickerOpen(false);
        }}
      />

      <AppModal
        visible={isCategoryModalOpen}
        title={t('addCategory')}
        onClose={() => {
          setIsCategoryModalOpen(false);
        }}
        bodyContentStyle={styles.productModalBody}
        contentContainerStyle={styles.productModalCard}
        headerStyle={styles.productModalHeader}
        footerStyle={styles.productModalFooter}
        titleStyle={styles.productModalTitle}
        widthPercent={92}
        onShow={() => requestAnimationFrame(() => newCategoryInputRef.current?.focus())}
        footer={(
          <View style={styles.modalFooterActions}>
            <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={() => setIsCategoryModalOpen(false)} style={styles.modalBtn} />
            <AppButton title={t('actions.save', { ns: 'common' })} onPress={() => { void handleAddCategory(); }} style={styles.modalBtn} />
          </View>
        )}
      >
        <AppInput
          ref={newCategoryInputRef}
          label={t('categoryName')}
          value={newCatName}
          onChangeText={setNewCatName}
          placeholder={t('categoryNamePlaceholder')}
          containerStyle={styles.productFormField}
        />
      </AppModal>

      <AppModal
        visible={productToDelete !== null}
        title={t('deleteConfirm', { ns: 'products' })}
        onClose={() => setProductToDelete(null)}
      >
        <Text style={styles.deleteMessage}>{productToDelete?.name}</Text>
        <View style={styles.modalActions}>
          <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={() => setProductToDelete(null)} style={styles.modalBtn} />
          <AppButton title={t('actions.delete', { ns: 'common' })} variant="danger" onPress={handleDeleteProduct} style={styles.modalBtn} />
        </View>
      </AppModal>

      <AppFeedbackModal
        visible={feedback !== null}
        title={feedback?.title ?? ''}
        message={feedback?.message ?? ''}
        variant={feedback?.variant ?? 'success'}
        closeLabel={t('actions.close', { ns: 'common' })}
        onClose={() => setFeedback(null)}
      />

      {/* Price History Modal */}
      <AppModal
        visible={historyProduct !== null}
        title={`${t('priceHistory', { ns: 'products' })}: ${historyProduct?.name}`}
        onClose={() => setHistoryProduct(null)}
      >
        <AppButton
          title={t('history.title', { ns: 'markets' })}
          variant="secondary"
          size="sm"
          onPress={() => {
            const product = historyProduct;
            setHistoryProduct(null);
            if (product) navigation.navigate('ProductPriceHistory', { productId: product.id });
          }}
          style={styles.marketHistoryButton}
        />
        {priceHistory.length === 0 ? (
          <Text style={styles.noHistoryText}>{t('noPriceHistory', { ns: 'products' })}</Text>
        ) : (
          priceHistory.map((occ, idx) => (
            <View key={idx} style={styles.historyRow}>
              <View>
                <Text style={styles.historyDate}>
                  {LocalDate.parse(occ.purchaseDate).formatDisplay(i18n.language)} ({occ.purchaseTime})
                </Text>
                <Text style={styles.historyQty}>{t('labels.quantity', { ns: 'common' })}: {occ.quantity}</Text>
              </View>
              <MoneyText cents={occ.unitPriceInCents} variant="spent" currency={occ.currencyCode} />
            </View>
          ))
        )}
      </AppModal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  segment: {
    marginHorizontal: theme.layout.screenGutter,
    marginBottom: theme.spacing.sm,
  },
  marketHistoryButton: {
    minHeight: 48,
    marginBottom: theme.spacing.sm,
  },
  searchContainer: {
    paddingHorizontal: theme.spacing.md,
    marginTop: theme.spacing.xs,
  },
  searchInputContainer: {
    marginBottom: theme.spacing.xs,
  },
  chipsContainer: {
    paddingVertical: theme.spacing.xs,
  },
  chipsContent: {
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: theme.spacing.xs,
  },
  activeChip: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
  },
  activeChipText: {
    color: theme.colors.surface,
  },
  listContent: {
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
  },
  productCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  productInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: theme.spacing.sm,
  },
  productName: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xs,
    minWidth: 0,
    flexShrink: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  lastDateText: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginLeft: theme.spacing.xs,
  },
  productPriceCol: {
    alignItems: 'flex-end',
  },
  priceText: {
    ...theme.typography.h3,
    marginBottom: theme.spacing.xs,
  },
  noPriceText: {
    ...theme.typography.body,
    color: theme.colors.textMuted,
    marginBottom: theme.spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.borderLight,
  },
  productModalBody: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: 0,
  },
  productModalCard: {
    maxWidth: 480,
  },
  productModalHeader: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    borderBottomWidth: 0,
  },
  productModalTitle: {
    ...theme.typography.h3,
  },
  productModalFooter: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    borderTopWidth: 0,
  },
  productFormField: {
    marginBottom: theme.spacing.sm,
  },
  modalActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  modalFooterActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  modalBtn: {
    flex: 1,
  },
  noHistoryText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    paddingVertical: theme.spacing.lg,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  historyDate: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  historyQty: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  deleteMessage: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
});
