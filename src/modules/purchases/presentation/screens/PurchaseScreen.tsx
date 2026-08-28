import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  TextInput,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createRootTabBarStyle } from '../../../../app/navigation/tabBarStyle';
import { useUiScale } from '../../../../app/providers/UiScaleProvider';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { usePurchaseDraftStore } from '../usePurchaseDraftStore';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AppQuantityPicker } from '../../../../shared/components/AppQuantityPicker';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { PlannedPurchaseItem } from '../../../../core/domain/entities';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { CURRENCY_METADATA, CurrencyCode } from '../../../../core/money/Money';
import { PurchaseCatalogItem, RecentPurchaseProduct } from '../../application/PurchasePlanningUseCases';
import { matchesPurchaseCatalogSearch } from '../../application/PurchaseCatalogSearch';

export interface PurchaseScreenProps {
  readonly onFinalizeSuccess?: () => void;
}

export const PurchaseScreen: React.FC<PurchaseScreenProps> = ({ onFinalizeSuccess }) => {
  const { t, i18n } = useTranslation(['purchase', 'common']);
  const services = useAppServices();
  const navigation = useNavigation();
  const { bottom: bottomInset } = useSafeAreaInsets();
  const { height: viewportHeight } = useWindowDimensions();
  const { scale: uiScale } = useUiScale();
  const { currency: defaultCurrency } = useCurrency();

  const {
    items,
    toggleProduct,
    setQuantity,
    setUnitPrice,
    clearDraft,
    getProjectedMetrics,
    finalize,
    isFinalizing,
    currentCurrency,
    setCurrentCurrency,
  } = usePurchaseDraftStore();

  const { products, loadProducts } = useProductsStore();
  const { categories, loadCategories } = useCategoriesStore();
  const { wallet, currentCycle, summary, loadWallet } = useWalletStore();

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [quantityEditor, setQuantityEditor] = useState<{ item: PurchaseCatalogItem; value: number } | null>(null);
  const [keepScrollSpace, setKeepScrollSpace] = useState(false);
  const [isCurrencyPickerOpen, setIsCurrencyPickerOpen] = useState(false);
  const [referencePrices, setReferencePrices] = useState<ReadonlyMap<string, number>>(new Map());
  const [plannedItems, setPlannedItems] = useState<ReadonlyArray<PlannedPurchaseItem>>([]);
  const [recentProducts, setRecentProducts] = useState<ReadonlyArray<RecentPurchaseProduct>>([]);
  const [feedback, setFeedback] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);
  const sectionListRef = React.useRef<SectionList<PurchaseCatalogItem>>(null);
  const listViewportRef = React.useRef<View>(null);
  const inputRefs = React.useRef<Record<string, TextInput | null>>({});
  const listViewportHeightRef = React.useRef(0);
  const scrollOffsetRef = React.useRef(0);
  const focusedFieldRef = React.useRef<string | null>(null);
  const keyboardTopRef = React.useRef<number | null>(null);
  const uiScaleRef = React.useRef(uiScale);
  const restoreScrollOffsetRef = React.useRef<number | null>(null);
  const centeringTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    uiScaleRef.current = uiScale;
  }, [uiScale]);
  const pendingScrollTargetRef = React.useRef<{ sectionIndex: number; itemIndex: number } | null>(null);

  const scheduleFieldCentering = (field: string) => {
    // Wait for the keyboard/layout frame, then perform one native smooth scroll.
    if (centeringTimerRef.current) clearTimeout(centeringTimerRef.current);
    centeringTimerRef.current = setTimeout(() => {
      if (focusedFieldRef.current === field) centerFocusedField(field);
      centeringTimerRef.current = null;
    }, 140);
  };

  const scheduleScrollRestore = () => {
    const offset = restoreScrollOffsetRef.current;
    if (offset === null) return;
    [0, 100, 240].forEach((delay) => {
      setTimeout(() => {
        if (focusedFieldRef.current !== null) return;
        sectionListRef.current?.getScrollResponder()?.scrollTo({ y: offset, animated: false });
      }, delay);
    });
  };

  const centerFocusedField = (field: string) => {
    requestAnimationFrame(() => {
      const input = inputRefs.current[field];
      const responder = sectionListRef.current?.getScrollResponder();
      const scrollableNode = responder?.getScrollableNode();
      const viewportHeight = listViewportHeightRef.current;
      if (!input || !scrollableNode || viewportHeight <= 0) return;

      input.measureLayout(scrollableNode, (_x, _fieldY, _width, _fieldHeight) => {
        input.measureInWindow((___, inputY, ____, inputHeight) => {
          listViewportRef.current?.measureInWindow((_____, listY, ______, listHeight) => {
            const visibleBottom = Math.min(listY + listHeight, keyboardTopRef.current ?? listY + listHeight);
            const targetCenter = listY + Math.max(0, visibleBottom - listY) / 2;
            const delta = (inputY + inputHeight / 2 - targetCenter) / uiScaleRef.current;
            if (Math.abs(delta) < 12) return;
            responder?.scrollTo({
              y: Math.max(0, scrollOffsetRef.current + delta),
              animated: true,
            });
          });
        });
      });
    });
  };

  useEffect(() => {
    loadProducts(services);
    loadCategories(services);
    loadWallet(services);
  }, [services, loadProducts, loadCategories, loadWallet]);

  useEffect(() => {
    if (items.size === 0) setCurrentCurrency(defaultCurrency);
  }, [defaultCurrency, items.size, setCurrentCurrency]);

  useEffect(() => {
    let active = true;
    const resolveReferences = async () => {
      const converted = new Map<string, number>();
      for (const product of products) {
        if (product.lastPriceInCents == null) continue;
        const source = product.lastPriceCurrencyCode ?? currentCurrency;
        if (source === currentCurrency) {
          converted.set(product.id, product.lastPriceInCents);
          continue;
        }
        const result = await services.changePurchaseCurrencyUseCase.execute(
          [{ productId: product.id, unitPriceInCents: product.lastPriceInCents }], source, currentCurrency,
        );
        const value = result?.get(product.id);
        if (value != null) converted.set(product.id, value);
      }
      if (active) setReferencePrices(converted);
    };
    void resolveReferences();
    return () => { active = false; };
  }, [products, currentCurrency, services]);

  const loadPurchaseSections = async () => {
    const [plans, recent] = await Promise.all([
      services.getPlannedPurchaseItemsUseCase.execute(),
      services.getRecentlyPurchasedProductsUseCase.execute(),
    ]);
    setPlannedItems(plans);
    setRecentProducts(recent);
  };

  useEffect(() => { void loadPurchaseSections(); }, [services, products]);

  useEffect(() => {
    if (expandedProductId && !items.has(expandedProductId)) setExpandedProductId(null);
  }, [expandedProductId, items]);

  useEffect(() => {
    const keyboardShowSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      keyboardTopRef.current = event.endCoordinates.screenY;
      if (pendingScrollTargetRef.current) {
        // Android fires this event after the keyboard frame is known. Two frames
        // let the resized list and its extra footer complete their layout.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (focusedFieldRef.current) scheduleFieldCentering(focusedFieldRef.current);
        }));
      }
    });
    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTopRef.current = null;
      restoreScrollOffsetRef.current = scrollOffsetRef.current;
      setKeepScrollSpace(true);
      setFocusedField(null);
      pendingScrollTargetRef.current = null;
      scheduleScrollRestore();
    });

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (focusedField === null) return;

    navigation.setOptions({ tabBarStyle: { ...createRootTabBarStyle(bottomInset), display: 'none' } });

    return () => navigation.setOptions({ tabBarStyle: createRootTabBarStyle(bottomInset) });
  }, [bottomInset, focusedField, navigation]);

  const cycleBudget = currentCycle?.budgetInCents ?? wallet?.defaultBudgetInCents ?? 120000;
  const alreadySpent = summary?.totalSpentInCents ?? 0;
  const cycleCurrency = currentCycle?.currencyCode ?? defaultCurrency;

  const {
    currentPurchaseTotalInCents,
    projectedCycleTotalInCents,
    projectedRemainingBudgetInCents,
  } = getProjectedMetrics(cycleBudget, currentCurrency === cycleCurrency ? alreadySpent : 0);

  const normalizedSearchQuery = searchQuery.trim().toLocaleLowerCase();
  const categoryNameById = new Map(categories.map((category) => [category.id, category.name]));
  const purchaseSections = services.buildPurchaseProductSectionsUseCase.execute({
    products,
    selectedProductIds: new Set(items.keys()),
    plannedItems,
    recentProducts,
  });
  const sections = ([
    ['selected', t('selectedSection', { ns: 'purchase' }), purchaseSections.selected],
    ['planned', t('plannedSection', { ns: 'purchase' }), purchaseSections.planned],
    ['recent', t('recentSection', { ns: 'purchase' }), purchaseSections.recent],
    ['others', t('otherProductsSection', { ns: 'purchase' }), purchaseSections.others],
  ] as const)
    .map(([kind, title, data]) => ({ kind, title, data: data.filter(({ product }) => matchesPurchaseCatalogSearch(product.name, categoryNameById.get(product.categoryId), normalizedSearchQuery)) }))
    .filter((section) => section.data.length > 0)
    .map((section, sectionIndex) => ({ ...section, sectionIndex }));

  const focusNumericInput = (
    field: string,
    sectionIndex: number,
    itemIndex: number,
  ) => {
    setFocusedField(field);
    focusedFieldRef.current = field;
    const target = { sectionIndex, itemIndex };
    pendingScrollTargetRef.current = target;
    scheduleFieldCentering(field);
  };

  const finishNumericEdit = (field: string) => {
    restoreScrollOffsetRef.current = scrollOffsetRef.current;
    setKeepScrollSpace(true);
    if (focusedFieldRef.current === field) {
      setFocusedField(null);
      focusedFieldRef.current = null;
    }
    pendingScrollTargetRef.current = null;
    scheduleScrollRestore();
  };

  const handleFinalize = async () => {
    try {
      await finalize(services, currentCurrency);
      setIsConfirmModalOpen(false);
      await loadWallet(services);
      await loadProducts(services);
      setFeedback({
        title: t('successTitle', { ns: 'purchase' }),
        message: t('successMessage', { ns: 'purchase' }),
        variant: 'success',
      });
      if (onFinalizeSuccess) {
        onFinalizeSuccess();
      }
    } catch (err: unknown) {
      setFeedback({
        title: t('feedback.errorTitle', { ns: 'common' }),
        message: err instanceof Error ? err.message : 'Failed to finalize purchase',
        variant: 'error',
      });
    }
  };

  const handlePickCurrency = async (next: CurrencyCode) => {
    if (next === currentCurrency) {
      setIsCurrencyPickerOpen(false);
      return;
    }
    const converted = await services.changePurchaseCurrencyUseCase.execute(
      Array.from(items.values()).map((item) => ({ productId: item.productId, unitPriceInCents: item.unitPriceInCents })),
      currentCurrency,
      next,
    );
    if (!converted) {
      setFeedback({ title: t('feedback.errorTitle', { ns: 'common' }), message: t('currencyChangeUnavailable', { ns: 'purchase' }), variant: 'error' });
      return;
    }
    converted.forEach((price, productId) => setUnitPrice(productId, price));
    setCurrentCurrency(next);
    setIsCurrencyPickerOpen(false);
  };

  const savePlan = async (item: PurchaseCatalogItem, values: { quantity: number; unitPriceInCents: number }, edited: 'quantity' | 'price') => {
    const existing = item.planned;
    const plan: Omit<PlannedPurchaseItem, 'updatedAt'> = {
      productId: item.product.id,
      quantity: values.quantity,
      unitPriceInCents: values.unitPriceInCents,
      currencyCode: currentCurrency,
      quantityWasExplicitlyEdited: (existing?.quantityWasExplicitlyEdited ?? false) || edited === 'quantity',
      priceWasExplicitlyEdited: (existing?.priceWasExplicitlyEdited ?? false) || edited === 'price',
    };
    await services.savePlannedPurchaseItemUseCase.execute(plan);
    setPlannedItems((current) => [...current.filter((entry) => entry.productId !== plan.productId), { ...plan, updatedAt: new Date().toISOString() }]);
  };

  const renderProductRow = (catalogItem: PurchaseCatalogItem, sectionIndex: number, itemIndex: number) => {
    const item = catalogItem.product;
    const draftItem = items.get(item.id);
    const isSelected = !!draftItem;
    const priceField = `${item.id}:price`;
    const isExpanded = expandedProductId === item.id;
    const referencePrice = catalogItem.planned?.unitPriceInCents ?? referencePrices.get(item.id) ?? catalogItem.recent?.suggestedUnitPriceInCents ?? 0;
    const editableQuantity = draftItem?.quantity ?? catalogItem.planned?.quantity ?? 1;
    const editablePrice = draftItem?.unitPriceInCents ?? referencePrice;

    const handleProductPress = () => {
      setExpandedProductId((current) => current === item.id ? null : item.id);
    };

    const handleCheckboxPress = () => {
      const planCurrency = catalogItem.planned?.currencyCode;
      if (!isSelected && planCurrency && planCurrency !== currentCurrency && items.size === 0) setCurrentCurrency(planCurrency);
      toggleProduct(item, !isSelected ? { quantity: editableQuantity, unitPriceInCents: editablePrice } : undefined);
      if (isSelected && isExpanded) setExpandedProductId(null);
    };

    const handlePriceChange = (unitPriceInCents: number) => {
      if (draftItem) setUnitPrice(item.id, unitPriceInCents);
      else void savePlan(catalogItem, { quantity: editableQuantity, unitPriceInCents }, 'price');
    };

    return (
      <View style={[styles.itemCard, isSelected && styles.itemCardSelected]}>
        <View style={styles.itemHeader}>
          <TouchableOpacity
            style={[styles.checkbox, isSelected && styles.checkboxSelected]}
            onPress={handleCheckboxPress}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`${isSelected ? 'Remover' : 'Adicionar'} ${item.name} ao carrinho`}
          >
            {isSelected && <Text style={styles.checkmark}>✓</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.itemContent} onPress={handleProductPress} activeOpacity={0.7}>
            <View style={styles.itemHeaderInfo}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.productName, isSelected && styles.productNameSelected]}>
                {item.name}
              </Text>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.productCategory}>
                {categoryNameById.get(item.categoryId) ?? ''}
              </Text>
              {referencePrice != null && !(isSelected && !isExpanded) && (
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.lastPriceHint}>
                  {t('labels.lastPaidPrice', { ns: 'common' })}:{' '}
                  <MoneyText cents={referencePrice} currency={currentCurrency} variant="neutral" style={styles.inlineMoney} />
                </Text>
              )}
            </View>

            {(draftItem || catalogItem.planned) && (
              <MoneyText
                cents={draftItem?.itemTotalInCents ?? Math.round(editableQuantity * editablePrice)}
                currency={draftItem ? currentCurrency : catalogItem.planned?.currencyCode ?? currentCurrency}
                variant="spent"
                style={styles.itemTotalText}
              />
            )}
          </TouchableOpacity>
        </View>

        {(draftItem || catalogItem.planned) && !isExpanded && (
          <View style={styles.compactItemSummary}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.compactItemDetails}>
              {editableQuantity} × <MoneyText cents={editablePrice} currency={draftItem ? currentCurrency : catalogItem.planned?.currencyCode ?? currentCurrency} variant="neutral" style={styles.inlineMoney} />
            </Text>
          </View>
        )}

        {catalogItem.planned && !isSelected && (
          <TouchableOpacity
            style={styles.clearPlanningButton}
            onPress={() => {
              void services.removePlannedPurchaseItemUseCase.execute(item.id).then(() => {
                setPlannedItems((current) => current.filter((entry) => entry.productId !== item.id));
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={t('clearPlanning', { ns: 'purchase' })}
          >
            <Text style={styles.clearPlanningText}>{t('clearPlanning', { ns: 'purchase' })}</Text>
          </TouchableOpacity>
        )}

        {isExpanded && (
          <View style={styles.itemControls}>
            {/* Quantity is edited with a native wheel, avoiding the system keyboard. */}
            <View style={styles.controlField}>
              <Text style={styles.controlLabel}>{t('labels.quantity', { ns: 'common' })}</Text>
              <TouchableOpacity
                style={[styles.numericInput, styles.quantitySelector]}
                onPress={() => setQuantityEditor({ item: catalogItem, value: editableQuantity })}
                accessibilityRole="button"
                accessibilityLabel={`${t('labels.quantity', { ns: 'common' })}: ${editableQuantity}`}
              >
                <Text style={styles.quantitySelectorText}>{String(editableQuantity).replace('.', ',')}</Text>
              </TouchableOpacity>
            </View>

            {/* Unit Price Input */}
            <View style={styles.controlField}>
              <Text style={styles.controlLabel}>{t('labels.unitPrice', { ns: 'common' })}</Text>
              <AppCurrencyInput
                ref={(input) => { inputRefs.current[priceField] = input; }}
                valueInCents={editablePrice}
                currency={currentCurrency}
                locale={i18n.language}
                onChangeCents={handlePriceChange}
                onFocus={() => focusNumericInput(priceField, sectionIndex, itemIndex)}
                onBlur={() => finishNumericEdit(priceField)}
                containerStyle={styles.currencyInputContainer}
              />
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'purchase' })}
        subtitle={t('checklistSubtitle', { ns: 'purchase' })}
        rightAction={
          items.size > 0 ? (
            <TouchableOpacity onPress={clearDraft} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>{t('clearDraft', { ns: 'purchase' })}</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <TouchableOpacity style={styles.currencyPicker} onPress={() => setIsCurrencyPickerOpen(true)} accessibilityRole="button">
        <Text style={styles.currencyPickerLabel}>{t('purchaseCurrency', { ns: 'purchase' })}</Text>
        <Text style={styles.currencyPickerValue}>{`${currentCurrency} — ${CURRENCY_METADATA[currentCurrency].symbol}`}</Text>
      </TouchableOpacity>

      {products.length > 0 && (
        <View style={styles.searchContainer}>
          <AppInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('searchPlaceholder', { ns: 'purchase' })}
            containerStyle={styles.searchInput}
          />
        </View>
      )}

      {sections.length === 0 ? (
        <EmptyStateView
          message={
            products.length === 0
              ? t('emptyCart', { ns: 'purchase' })
              : t('noSearchResults', { ns: 'purchase' })
          }
          description={
            products.length === 0
              ? 'Cadastre produtos na aba Produtos para iniciar uma compra.'
              : undefined
          }
        />
      ) : (
        <View
          ref={listViewportRef}
          style={styles.listViewport}
          onLayout={(event) => { listViewportHeightRef.current = event.nativeEvent.layout.height; }}
        >
          <SectionList
            ref={sectionListRef}
            onScroll={(event) => {
              scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            sections={sections}
          keyExtractor={(item) => item.product.id}
          renderItem={({ item, index, section }) =>
            renderProductRow(item, section.sectionIndex, index)
          }
          renderSectionHeader={({ section: { title } }) => (
            <View style={styles.sectionHeader}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.sectionHeaderText}>{title}</Text>
            </View>
          )}
          contentContainerStyle={[
            styles.listContent,
            (focusedField !== null || keepScrollSpace) && {
              // Gives short lists enough scroll range to lift a top field into view.
              paddingBottom: Math.max(320, viewportHeight * 0.6),
            },
          ]}
          />
        </View>
      )}

      {/* Hide fixed totals during numeric editing so the keyboard has unobstructed space. */}
      {focusedField === null && <View style={styles.bottomFooter}>
        <View style={styles.projectionRow}>
          <View style={styles.footerTotalColumn}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.footerLabel}>{t('currentPurchase', { ns: 'purchase' })}</Text>
            <MoneyText
              cents={currentPurchaseTotalInCents}
              currency={currentCurrency}
              variant="spent"
              style={styles.footerBigTotal}
              numberOfLines={1}
              ellipsizeMode="tail"
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            />
          </View>

          <View style={styles.projectionDetails}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.projectionText}>
              {t('remainingBalance', { ns: 'purchase' })}
            </Text>
            <MoneyText
              cents={projectedRemainingBudgetInCents}
              currency={cycleCurrency}
              variant="remaining"
              style={styles.remainingBalanceValue}
              numberOfLines={1}
              ellipsizeMode="tail"
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            />
          </View>
        </View>

        <AppButton
          title={`${t('finalizeAction', { ns: 'purchase' })} (${items.size})`}
          disabled={items.size === 0 || currentPurchaseTotalInCents === 0}
          loading={isFinalizing}
          onPress={() => setIsConfirmModalOpen(true)}
          size="lg"
        />
      </View>}

      <AppQuantityPicker
        visible={quantityEditor !== null}
        value={quantityEditor?.value ?? 1}
        onClose={() => setQuantityEditor(null)}
        onConfirm={(quantity) => {
          if (!quantityEditor) return;
          const selected = items.get(quantityEditor.item.product.id);
          if (selected) setQuantity(selected.productId, quantity);
          else void savePlan(quantityEditor.item, { quantity, unitPriceInCents: quantityEditor.item.planned?.unitPriceInCents ?? referencePrices.get(quantityEditor.item.product.id) ?? 0 }, 'quantity');
        }}
      />

      {/* Finalize Confirmation Modal */}
      <AppModal
        visible={isConfirmModalOpen}
        title={t('finalizeTitle', { ns: 'purchase' })}
        onClose={() => setIsConfirmModalOpen(false)}
      >
        <Text style={styles.confirmPrompt}>{t('finalizePrompt', { ns: 'purchase' })}</Text>

        <View style={styles.confirmSummaryCard}>
          <View style={styles.confirmRow}>
            <Text style={styles.confirmLabel}>{t('itemsSelected', { ns: 'purchase' })}:</Text>
            <Text style={styles.confirmValue}>{items.size}</Text>
          </View>
          <View style={styles.confirmRow}>
            <Text style={styles.confirmLabel}>{t('currentPurchase', { ns: 'purchase' })}:</Text>
            <MoneyText cents={currentPurchaseTotalInCents} currency={currentCurrency} variant="spent" />
          </View>
          <View style={styles.confirmRow}>
            <Text style={styles.confirmLabel}>{t('projectedCycleTotal', { ns: 'purchase' })}:</Text>
            <MoneyText cents={projectedCycleTotalInCents} currency={cycleCurrency} variant="default" />
          </View>
        </View>

        <View style={styles.modalActions}>
          <AppButton
            title={t('actions.cancel', { ns: 'common' })}
            variant="secondary"
            onPress={() => setIsConfirmModalOpen(false)}
            style={styles.modalBtn}
          />
          <AppButton
            title={t('actions.confirm', { ns: 'common' })}
            onPress={handleFinalize}
            loading={isFinalizing}
            style={styles.modalBtn}
          />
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
      <AppModal visible={isCurrencyPickerOpen} title={t('purchaseCurrency', { ns: 'purchase' })} onClose={() => setIsCurrencyPickerOpen(false)}>
        {(Object.keys(CURRENCY_METADATA) as CurrencyCode[]).map((code) => (
          <TouchableOpacity key={code} style={styles.currencyOption} onPress={() => { void handlePickCurrency(code); }}>
            <Text style={styles.currencyOptionText}>{`${CURRENCY_METADATA[code].name} — ${code} — ${CURRENCY_METADATA[code].symbol}`}</Text>
          </TouchableOpacity>
        ))}
      </AppModal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  currencyPicker: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    padding: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  currencyPickerLabel: { ...theme.typography.caption, color: theme.colors.textSecondary },
  currencyPickerValue: { ...theme.typography.captionMedium, color: theme.colors.primaryDark },
  currencyOption: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.borderLight },
  currencyOptionText: { ...theme.typography.body, color: theme.colors.textPrimary },
  clearBtn: {
    padding: theme.spacing.xs,
  },
  clearBtnText: {
    ...theme.typography.captionMedium,
    color: theme.colors.danger,
  },
  searchContainer: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
  },
  searchInput: {
    marginBottom: 0,
  },
  listViewport: {
    flex: 1,
  },
  listContent: {
    padding: theme.spacing.md,
    paddingBottom: 168,
  },
  sectionHeader: {
    backgroundColor: theme.colors.background,
    paddingVertical: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
  },
  sectionHeaderText: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  itemCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.xs + 2,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  itemCardSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: '#F0FDF4', // Emerald 50
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemContent: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: theme.radius.xs,
    borderWidth: 2,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  checkboxSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  checkmark: {
    color: theme.colors.surface,
    fontWeight: 'bold',
    fontSize: 16,
  },
  itemHeaderInfo: {
    flex: 1,
    minWidth: 0,
  },
  productName: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
  },
  productNameSelected: {
    color: theme.colors.primaryDark,
  },
  productCategory: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  lastPriceHint: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginTop: 2,
    flexShrink: 1,
  },
  itemTotalText: {
    ...theme.typography.h3,
    flexShrink: 1,
    marginLeft: theme.spacing.sm,
  },
  itemControls: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  compactItemSummary: {
    marginLeft: 42,
    marginTop: theme.spacing.xs,
  },
  compactItemDetails: {
    ...theme.typography.captionMedium,
    color: theme.colors.textSecondary,
    flexShrink: 1,
  },
  clearPlanningButton: { alignSelf: 'flex-start', marginLeft: 42, marginTop: theme.spacing.xs, paddingVertical: theme.spacing.xs },
  clearPlanningText: { ...theme.typography.captionMedium, color: theme.colors.textSecondary },
  controlField: {
    flex: 1,
  },
  controlLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 4,
  },
  numericInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
    minHeight: 48,
  },
  numericInputFocused: {
    backgroundColor: '#ECFDF5',
    borderColor: theme.colors.primary,
    borderWidth: 2,
    color: theme.colors.primaryDark,
  },
  quantitySelector: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantitySelectorText: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  currencyInputContainer: {
    marginBottom: 0,
  },
  bottomFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    padding: theme.spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
  },
  projectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.md,
  },
  footerTotalColumn: {
    flex: 1,
    minWidth: 0,
    marginRight: theme.spacing.md,
  },
  footerLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  footerBigTotal: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    flexShrink: 1,
  },
  projectionDetails: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
  },
  projectionText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 2,
    textAlign: 'right',
    flexShrink: 1,
  },
  inlineMoney: {
    fontSize: theme.typography.caption.fontSize,
    lineHeight: theme.typography.caption.lineHeight,
  },
  remainingBalanceValue: {
    ...theme.typography.h3,
    textAlign: 'right',
    flexShrink: 1,
  },
  confirmPrompt: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.md,
  },
  confirmSummaryCard: {
    backgroundColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  confirmLabel: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  confirmValue: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  modalBtn: {
    flex: 1,
  },
});
