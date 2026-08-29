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
import { useFocusEffect } from '@react-navigation/native';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { useProductsStore } from '../useProductsStore';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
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

export const ProductsScreen: React.FC = () => {
  const { t, i18n } = useTranslation(['products', 'common']);
  const services = useAppServices();
  const { currency } = useCurrency();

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
  const [isCategorySelectorOpen, setIsCategorySelectorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [priceHistory, setPriceHistory] = useState<ProductOccurrence[]>([]);

  // Form states
  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formPriceInCents, setFormPriceInCents] = useState<number | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [feedback, setFeedback] = useState<{ title: string; message: string; variant: 'success' | 'error' } | null>(null);
  const productNameInputRef = React.useRef<TextInput>(null);
  const categorySearchInputRef = React.useRef<TextInput>(null);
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
  const selectedCategoryName = categoryMap.get(formCategoryId) ?? '';
  const matchingFormCategories = categories.filter((category) =>
    category.name.toLocaleLowerCase().includes(categorySearch.trim().toLocaleLowerCase())
  );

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
    setIsAddModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    Keyboard.dismiss();
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategoryId(product.categoryId);
    setFormPriceInCents(product.lastPriceInCents ?? null);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const focusActiveModalInput = () => {
    requestAnimationFrame(() => {
      if (isCategoryModalOpen) {
        newCategoryInputRef.current?.focus();
      } else if (isCategorySelectorOpen) {
        categorySearchInputRef.current?.focus();
      } else {
        productNameInputRef.current?.focus();
      }
    });
  };

  useEffect(() => {
    if (!isAddModalOpen) return;
    const timer = setTimeout(focusActiveModalInput, 80);
    return () => clearTimeout(timer);
  }, [isAddModalOpen, isCategoryModalOpen, isCategorySelectorOpen]);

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

    try {
      if (editingProduct) {
        await updateProduct(services, {
          id: editingProduct.id,
          name: formName,
          categoryId: formCategoryId,
          lastPriceInCents: priceCents,
          lastPriceCurrencyCode: priceCents !== editingProduct.lastPriceInCents
            ? currency
            : editingProduct.lastPriceCurrencyCode,
        });
      } else {
        await createProduct(services, {
          name: formName,
          categoryId: formCategoryId,
          initialPriceInCents: priceCents,
          initialPriceCurrencyCode: currency,
        });
      }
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
      setIsCategorySelectorOpen(false);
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
        rightAction={
          <AppButton
            title={`+ ${t('addProduct', { ns: 'products' })}`}
            size="sm"
            onPress={openAddModal}
          />
        }
      />

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <AppInput
          placeholder={t('searchPlaceholder', { ns: 'products' })}
          value={searchQuery}
          onChangeText={setSearchQuery}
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
            action={
              <AppButton
                title={t('addProduct', { ns: 'products' })}
                onPress={openAddModal}
                size="md"
              />
            }
          />
        }
      />

      {/* Add / Edit Product Modal */}
      <AppModal
        visible={isAddModalOpen}
        title={isCategoryModalOpen ? t('addCategory') : editingProduct ? t('editProduct') : t('addProduct')}
        onClose={() => {
          setIsCategorySelectorOpen(false);
          setIsCategoryModalOpen(false);
          setIsAddModalOpen(false);
        }}
        bodyContentStyle={styles.productModalBody}
        contentContainerStyle={styles.productModalCard}
        headerStyle={styles.productModalHeader}
        footerStyle={styles.productModalFooter}
        titleStyle={styles.productModalTitle}
        widthPercent={92}
        onShow={focusActiveModalInput}
        footer={isCategorySelectorOpen ? undefined : (
          <View style={styles.modalFooterActions}>
            {isCategoryModalOpen ? (
              <>
                <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={() => setIsCategoryModalOpen(false)} style={styles.modalBtn} />
                <AppButton title={t('actions.save', { ns: 'common' })} onPress={handleAddCategory} style={styles.modalBtn} />
              </>
            ) : (
              <>
                <AppButton title={t('actions.cancel', { ns: 'common' })} variant="secondary" onPress={() => setIsAddModalOpen(false)} style={styles.modalBtn} />
                <AppButton title={t('actions.save', { ns: 'common' })} onPress={handleSaveProduct} style={styles.modalBtn} />
              </>
            )}
          </View>
        )}
      >
        {isCategoryModalOpen ? (
          <>
            <AppInput
              ref={newCategoryInputRef}
              label={t('categoryName')}
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder={t('categoryNamePlaceholder')}
              containerStyle={styles.productFormField}
            />
          </>
        ) : isCategorySelectorOpen ? (
          <>
            <AppInput ref={categorySearchInputRef} value={categorySearch} onChangeText={setCategorySearch} placeholder={t('categorySearchPlaceholder')} containerStyle={styles.categorySearchInput} />
            <ScrollView style={styles.categoryResults} keyboardShouldPersistTaps="handled">
              {matchingFormCategories.map((category) => {
                const isSelected = category.id === formCategoryId;
                return (
                  <TouchableOpacity key={category.id} style={[styles.categoryResult, isSelected && styles.categoryResultSelected]} onPress={() => {
                    setFormCategoryId(category.id);
                    setIsCategorySelectorOpen(false);
                  }}>
                    <Text style={[styles.categoryResultText, isSelected && styles.categoryResultTextSelected]}>{category.name}</Text>
                    {isSelected && <Text style={styles.categoryResultCheck}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity style={styles.addCatBtn} onPress={() => {
                setNewCatName('');
                setIsCategorySelectorOpen(false);
                setIsCategoryModalOpen(true);
              }}>
                <Text style={styles.addCatBtnText}>{t('addCategoryAction')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </>
        ) : (
          <>
            <AppInput ref={productNameInputRef} label={t('labels.name', { ns: 'common' })} value={formName} onChangeText={setFormName} placeholder={t('namePlaceholder')} error={formError} containerStyle={styles.productFormField} />
            <Text style={styles.modalLabel}>{t('labels.category', { ns: 'common' })}</Text>
            <TouchableOpacity style={styles.categorySelector} onPress={() => {
              setCategorySearch('');
              setIsCategorySelectorOpen(true);
            }} accessibilityRole="button">
              <Text style={selectedCategoryName ? styles.categorySelectorValue : styles.categorySelectorPlaceholder}>{selectedCategoryName || t('categoryPlaceholder')}</Text>
              <Text style={styles.categorySelectorChevron}>⌄</Text>
            </TouchableOpacity>
            <AppCurrencyInput label={t('lastPriceLabel')} valueInCents={formPriceInCents ?? 0} onChangeCents={setFormPriceInCents} currency={currency} locale={i18n.language} containerStyle={styles.productFormField} />
          </>
        )}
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
    paddingBottom: theme.spacing.xxl,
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
  modalLabel: {
    ...theme.typography.captionMedium,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xs,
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
  categorySelector: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
  },
  categorySelectorValue: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  categorySelectorPlaceholder: {
    ...theme.typography.body,
    color: theme.colors.textMuted,
  },
  categorySelectorChevron: {
    color: theme.colors.textSecondary,
    fontSize: 18,
  },
  categorySearchInput: {
    marginBottom: theme.spacing.sm,
  },
  categoryResults: {
    maxHeight: 280,
  },
  categoryResult: {
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.sm,
  },
  categoryResultSelected: {
    backgroundColor: theme.colors.primaryLight,
  },
  categoryResultText: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
  },
  categoryResultTextSelected: {
    color: theme.colors.primaryDark,
    fontWeight: '700',
  },
  categoryResultCheck: {
    color: theme.colors.primaryDark,
    fontSize: 19,
    fontWeight: '700',
  },
  categoryPickerRow: {
    marginBottom: theme.spacing.md,
  },
  categoryScroll: {
    flexDirection: 'row',
    marginBottom: theme.spacing.xs,
  },
  categoryOption: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: theme.spacing.xs,
  },
  categoryOptionSelected: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  categoryOptionText: {
    ...theme.typography.caption,
    color: theme.colors.textPrimary,
  },
  categoryOptionTextSelected: {
    color: theme.colors.primaryDark,
    fontWeight: 'bold',
  },
  addCatBtn: {
    marginTop: theme.spacing.xs,
  },
  addCatBtnText: {
    ...theme.typography.captionMedium,
    color: theme.colors.accent,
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
