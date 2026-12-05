import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createRootTabBarStyle } from '../../../../app/navigation/tabBarStyle';
import { useUiScale } from '../../../../app/providers/UiScaleProvider';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { usePurchaseDraftStore } from '../usePurchaseDraftStore';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { useProductsStore } from '../../../products/presentation/useProductsStore';
import { useCategoriesStore } from '../../../categories/presentation/useCategoriesStore';
import { useWalletStore } from '../../../wallet/presentation/useWalletStore';
import { theme } from '../../../../shared/theme/theme';
import { AppHeader } from '../../../../shared/components/AppHeader';
import { AppBadge } from '../../../../shared/components/AppBadge';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppInput } from '../../../../shared/components/AppInput';
import { AppCurrencyInput } from '../../../../shared/components/AppCurrencyInput';
import { AppNumericKeypad } from '../../../../shared/components/AppNumericKeypad';
import { AppQuantityStepper } from '../../../../shared/components/AppQuantityStepper';
import { MoneyText } from '../../../../shared/components/MoneyText';
import { AppModal } from '../../../../shared/components/AppModal';
import { AppFeedbackModal } from '../../../../shared/components/AppFeedbackModal';
import { EmptyStateView } from '../../../../shared/components/EmptyStateView';
import { PlannedPurchaseItem } from '../../../../core/domain/entities';
import { useCurrency } from '../../../../app/providers/CurrencyProvider';
import { CURRENCY_METADATA, CurrencyCode } from '../../../../core/money/Money';
import { PurchaseCatalogItem, RecentPurchaseProduct } from '../../application/PurchasePlanningUseCases';
import { matchesPurchaseCatalogSearch } from '../../application/PurchaseCatalogSearch';
import ChevronDownIcon from 'react-native-bootstrap-icons/icons/chevron-down';
import ChevronRightIcon from 'react-native-bootstrap-icons/icons/chevron-right';
import { trimDisplayText } from '../../../../shared/utils/displayText';
import { FloatingQuickAddButton } from '../../../../shared/components/FloatingQuickAddButton';
import { PurchaseQuickAddProductModal, PurchaseQuickAddValues } from '../components/PurchaseQuickAddProductModal';
import { findUncategorizedCategory } from '../../../categories/application/CategoryUseCases';
import { PurchaseListSection } from '../../../shoppingLists/presentation/components/PurchaseListSection';
import { ItemPriceHints } from '../../../markets/presentation/components/ItemPriceHints';
import { LocationPermissionModal } from '../../../markets/presentation/components/LocationPermissionModal';
import { MarketPickerSheet } from '../../../markets/presentation/components/MarketPickerSheet';
import { PurchaseMarketSection } from '../../../markets/presentation/components/PurchaseMarketSection';
import { useMarketQuestions } from '../../../markets/presentation/hooks/useMarketQuestions';
import { usePurchasePriceHints } from '../../../markets/presentation/hooks/usePurchasePriceHints';
import { useSessionMarket } from '../../../markets/presentation/hooks/useSessionMarket';
import { SwipeableRow } from '../../../../shared/components/SwipeableRow';
import { offerUndo } from '../../../../shared/presentation/undo';
import { usePurchaseListContext } from '../../../shoppingLists/presentation/hooks/usePurchaseListContext';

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
    setPromotionFlag,
    clearDraft,
    getProjectedMetrics,
    finalize,
    isFinalizing,
    currentCurrency,
    setCurrentCurrency,
    restoredItemCount,
    acknowledgeRestore,
    session,
  } = usePurchaseDraftStore();
  const showSnackbar = useSnackbarStore((state) => state.show);

  const { products, loadProducts, createProduct } = useProductsStore();
  const { categories, loadCategories } = useCategoriesStore();
  const { wallet, currentCycle, summary, loadWallet } = useWalletStore();
  const listContext = usePurchaseListContext(session.shoppingListId, items.size === 0);
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const productsInCart = useMemo(() => new Set(items.keys()), [items]);
  const listedProductIds = useMemo(
    () => (listContext.listInUse ? new Set(listContext.listInUse.items.map((item) => item.productId)) : null),
    [listContext.listInUse],
  );

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bottomFooterHeight, setBottomFooterHeight] = useState(116);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [quantityEditor, setQuantityEditor] = useState<{ item: PurchaseCatalogItem; value: number } | null>(null);
  const [keepScrollSpace, setKeepScrollSpace] = useState(false);
  const [isCurrencyPickerOpen, setIsCurrencyPickerOpen] = useState(false);
  const [referencePrices, setReferencePrices] = useState<ReadonlyMap<string, number>>(new Map());
  const [plannedItems, setPlannedItems] = useState<ReadonlyArray<PlannedPurchaseItem>>([]);
  const [recentProducts, setRecentProducts] = useState<ReadonlyArray<RecentPurchaseProduct>>([]);
  const [collapsedCategoryKeys, setCollapsedCategoryKeys] = useState<ReadonlySet<string>>(new Set());
  const [expandedCategoryKeys, setExpandedCategoryKeys] = useState<ReadonlySet<string>>(new Set());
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
  const pendingPlannedProductScrollRef = React.useRef<string | null>(null);
  // Finishing without a market shows the market picker once per purchase.
  const marketAskedRef = React.useRef(false);

  const market = useSessionMarket(items.size > 0);
  const marketQuestions = useMarketQuestions();
  const cartPriceInputs = useMemo(() => Array.from(items.values()).map((item) => ({
    productId: item.productId,
    unitPriceInMinorUnits: item.unitPriceInCents,
    promotionFlag: item.promotionFlag,
  })), [items]);
  const hintProductIds = useMemo(() => Array.from(new Set([
    ...items.keys(),
    ...plannedItems.map((item) => item.productId),
    ...(expandedProductId ? [expandedProductId] : []),
  ])), [expandedProductId, items, plannedItems]);
  const priceHints = usePurchasePriceHints({
    cartItems: cartPriceInputs,
    productIds: hintProductIds,
    marketId: market.marketId,
    currency: currentCurrency,
  });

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
    if (restoredItemCount === 0) return;
    showSnackbar({ text: t('cartRestored', { ns: 'purchase' }) });
    acknowledgeRestore();
  }, [acknowledgeRestore, restoredItemCount, showSnackbar, t]);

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
  // A list used from another screen fills the planned items.
  useFocusEffect(useCallback(() => { void loadPurchaseSections(); }, [services]));

  const handleListChanged = () => {
    void loadPurchaseSections();
    listContext.reload();
  };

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

    // The tab bar belongs to the tab navigator around this screen's stack.
    const tabs = navigation.getParent() ?? navigation;
    tabs.setOptions({ tabBarStyle: { ...createRootTabBarStyle(bottomInset), display: 'none' } });

    return () => tabs.setOptions({ tabBarStyle: createRootTabBarStyle(bottomInset) });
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
  const categoryNameById = new Map(categories.map((category) => [category.id, trimDisplayText(category.name)]));
  const quickAddDefaultCategoryId = findUncategorizedCategory(categories)?.id ?? categories[0]?.id ?? '';
  const purchaseSections = services.buildPurchaseProductSectionsUseCase.execute({
    products,
    selectedProductIds: new Set(items.keys()),
    plannedItems,
    recentProducts,
  });
  const groupByCategory = (data: ReadonlyArray<PurchaseCatalogItem>) => data.reduce((groups, catalogItem) => {
    const categoryProducts = groups.get(catalogItem.product.categoryId) ?? [];
    categoryProducts.push(catalogItem);
    groups.set(catalogItem.product.categoryId, categoryProducts);
    return groups;
  }, new Map<string, PurchaseCatalogItem[]>());
  const topLevelSections = [
    { kind: 'selected', title: t('selectedSection', { ns: 'purchase' }), data: purchaseSections.selected, defaultExpanded: true },
    { kind: 'planned', title: t('plannedSection', { ns: 'purchase' }), data: purchaseSections.planned, defaultExpanded: true },
    { kind: 'recent', title: t('recentSection', { ns: 'purchase' }), data: purchaseSections.recent, defaultExpanded: true },
    { kind: 'other', title: t('othersTitle', { ns: 'purchase' }), data: purchaseSections.others, defaultExpanded: false },
  ];
  const sectionDefinitions = topLevelSections.flatMap((section) => Array.from(groupByCategory(section.data), ([categoryId, data]) => ({
    kind: `${section.kind}:${categoryId}`,
    parentKind: section.kind,
    parentTitle: section.title,
    title: categoryNameById.get(categoryId) ?? t('uncategorizedSection', { ns: 'purchase' }),
    data,
    showItemCategory: false,
    categoryId,
    defaultExpanded: section.defaultExpanded,
  })));
  const visibleSections = sectionDefinitions
    .map((section) => {
      const matchingData = section.data.filter(({ product }) => matchesPurchaseCatalogSearch(product.name, categoryNameById.get(product.categoryId), normalizedSearchQuery));
      const categoryKey = section.kind;
      const isCollapsed = section.defaultExpanded
        ? collapsedCategoryKeys.has(categoryKey)
        : !expandedCategoryKeys.has(categoryKey);
      return {
        ...section,
        categoryKey,
        isCollapsible: true,
        isCollapsed,
        matchingItemCount: matchingData.length,
        data: isCollapsed ? [] : matchingData,
      };
    })
    .filter((section) => section.matchingItemCount > 0);
  const seenParents = new Set<string>();
  const sections = visibleSections.map((section, sectionIndex) => {
    const showParentTitle = !seenParents.has(section.parentKind);
    seenParents.add(section.parentKind);
    return { ...section, sectionIndex, showParentTitle };
  });

  const toggleCategory = (categoryKey: string, defaultExpanded: boolean) => {
    const set = defaultExpanded ? setCollapsedCategoryKeys : setExpandedCategoryKeys;
    set((current) => {
      const next = new Set(current);
      if (next.has(categoryKey)) next.delete(categoryKey);
      else next.add(categoryKey);
      return next;
    });
  };

  const scrollToProductRow = (sectionIndex: number, itemIndex: number) => {
    requestAnimationFrame(() => {
      sectionListRef.current?.scrollToLocation({
        sectionIndex,
        itemIndex,
        viewPosition: 0.2,
        animated: true,
      });
    });
  };

  useEffect(() => {
    const productId = pendingPlannedProductScrollRef.current;
    if (!productId) return;

    const section = sections.find((candidate) =>
      candidate.data.some((candidateItem) => candidateItem.product.id === productId)
    );
    const itemIndex = section?.data.findIndex((candidateItem) => candidateItem.product.id === productId) ?? -1;
    pendingPlannedProductScrollRef.current = null;

    if (section && itemIndex >= 0) {
      scrollToProductRow(section.sectionIndex, itemIndex);
    }
  }, [plannedItems, sections]);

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

  const requestFinalize = () => {
    if (!market.marketId && !marketAskedRef.current) {
      marketAskedRef.current = true;
      market.openSheet(() => setIsConfirmModalOpen(true));
      return;
    }
    setIsConfirmModalOpen(true);
  };

  const handleFinalize = async () => {
    try {
      // Unanswered probable promotions are confirmed or reclassified by later prices.
      const probablePromotions = new Map<string, number>();
      priceHints.checks.forEach((check) => {
        if (check.signal === 'probable_promotion' && check.referenceLogPrice !== null) probablePromotions.set(check.productId, check.referenceLogPrice);
      });
      await finalize(services, currentCurrency, probablePromotions);
      marketAskedRef.current = false;
      void services.resolveExchangeRateUseCase.refreshAll().catch(() => undefined)
        .then(() => services.reconvertPendingPurchasesUseCase.execute())
        .catch(() => undefined);
      void services.markets.processLookupQueue.execute().then(marketQuestions.reload).catch(() => undefined);
      priceHints.refresh();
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
      // A missing quote must not block the purchase. Do not relabel numeric
      // prices from the old currency; clear them so the user can enter the
      // actual prices in the newly selected currency.
      items.forEach((item) => setUnitPrice(item.productId, 0));
      setCurrentCurrency(next);
      setIsCurrencyPickerOpen(false);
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
    pendingPlannedProductScrollRef.current = plan.productId;
    setPlannedItems((current) => [...current.filter((entry) => entry.productId !== plan.productId), { ...plan, updatedAt: new Date().toISOString() }]);
  };

  const handleQuickAddProduct = async (values: PurchaseQuickAddValues) => {
    const product = await createProduct(services, {
      name: values.name,
      categoryId: values.categoryId,
      initialPriceInCents: values.unitPriceInCents,
      initialPriceCurrencyCode: currentCurrency,
    });

    if (values.addToCurrentPurchase) {
      toggleProduct(product, {
        quantity: values.quantity,
        unitPriceInCents: values.unitPriceInCents,
      });
    } else {
      const now = new Date().toISOString();
      const plan: PlannedPurchaseItem = {
        productId: product.id,
        quantity: values.quantity,
        unitPriceInCents: values.unitPriceInCents,
        currencyCode: currentCurrency,
        quantityWasExplicitlyEdited: true,
        priceWasExplicitlyEdited: values.unitPriceInCents > 0,
        updatedAt: now,
      };
      await services.savePlannedPurchaseItemUseCase.execute(plan);
      setPlannedItems((current) => [...current, plan]);
    }

    setIsQuickAddOpen(false);
    setFeedback({
      title: t('quickAddTitle', { ns: 'purchase' }),
      message: t('quickAddSuccess', { ns: 'purchase' }),
      variant: 'success',
    });
  };

  const renderProductRow = (
    catalogItem: PurchaseCatalogItem,
    sectionIndex: number,
    itemIndex: number,
    showItemCategory: boolean,
  ) => {
    const item = catalogItem.product;
    const displayName = trimDisplayText(item.name);
    const draftItem = items.get(item.id);
    const isSelected = !!draftItem;
    const priceField = `${item.id}:price`;
    const isExpanded = expandedProductId === item.id;
    const referencePrice = catalogItem.planned?.unitPriceInCents ?? referencePrices.get(item.id) ?? catalogItem.recent?.suggestedUnitPriceInCents ?? 0;
    const editableQuantity = draftItem?.quantity ?? catalogItem.planned?.quantity ?? 1;
    const editablePrice = draftItem?.unitPriceInCents ?? referencePrice;

    const handleProductPress = () => {
      const isOpening = expandedProductId !== item.id;
      setExpandedProductId(isOpening ? item.id : null);

      if (isOpening) {
        scrollToProductRow(sectionIndex, itemIndex);
      }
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

    const removeFromCart = () => {
      if (!draftItem) return;
      toggleProduct(item);
      offerUndo(
        t('itemRemoved', { ns: 'purchase', name: displayName }),
        t('actions.undo', { ns: 'common' }),
        () => {
          toggleProduct(item, { quantity: draftItem.quantity, unitPriceInCents: draftItem.unitPriceInCents });
          if (draftItem.promotionFlag !== null) setPromotionFlag(item.id, draftItem.promotionFlag);
        },
      );
    };

    const answerPromotion = (wasPromotion: boolean) => {
      setPromotionFlag(item.id, wasPromotion);
      const check = priceHints.checks.get(item.id);
      void services.markets.answerPromotionQuestion.execute({
        wasPromotion,
        score: check?.score ?? null,
        centeredLogRelative: check?.centeredLogRelative ?? null,
      }).catch(() => undefined);
    };

    const handleQuantityChange = (quantity: number) => {
      const safeQuantity = Math.min(999, Math.max(0.001, Math.round(quantity * 1000) / 1000));
      if (draftItem) setQuantity(item.id, safeQuantity);
      else void savePlan(catalogItem, { quantity: safeQuantity, unitPriceInCents: editablePrice }, 'quantity');
    };

    const insight = priceHints.insights.get(item.id) ?? null;
    const priceCheck = draftItem ? priceHints.checks.get(item.id) ?? null : null;

    const row = (
      <View style={[styles.itemCard, isSelected && styles.itemCardSelected]}>
        <View style={styles.itemHeader}>
          <TouchableOpacity
            style={[styles.checkbox, isSelected && styles.checkboxSelected]}
            onPress={handleCheckboxPress}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`${isSelected ? 'Remover' : 'Adicionar'} ${displayName} ao carrinho`}
          >
            {isSelected && <Text style={styles.checkmark}>✓</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.itemContent} onPress={handleProductPress} activeOpacity={0.7}>
            <View style={styles.itemSummaryRow}>
              <Text style={[styles.productName, isSelected && styles.productNameSelected]}>
                {displayName}
              </Text>
              {isSelected && listedProductIds && !listedProductIds.has(item.id) && (
                <AppBadge label={t('outsideList', { ns: 'lists' })} variant="warning" />
              )}
              {showItemCategory && (
                <Text style={styles.productCategory}>
                  {categoryNameById.get(item.categoryId) ?? ''}
                </Text>
              )}
            </View>
            <MoneyText
              cents={editablePrice}
              currency={draftItem ? currentCurrency : catalogItem.planned?.currencyCode ?? currentCurrency}
              variant="spent"
              style={styles.itemTotalText}
              overflow
              overflowContainerStyle={styles.itemTotalContainer}
            />
          </TouchableOpacity>
        </View>

        {(draftItem || catalogItem.planned) && !isExpanded && (
          <View style={styles.compactItemSummary}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.compactItemDetails}>
              {editableQuantity} × <MoneyText cents={editablePrice} currency={draftItem ? currentCurrency : catalogItem.planned?.currencyCode ?? currentCurrency} variant="neutral" style={styles.inlineMoney} />
            </Text>
          </View>
        )}

        {(insight || priceCheck || draftItem) && (
          <ItemPriceHints
            productName={displayName}
            insight={insight}
            check={priceCheck}
            currency={currentCurrency}
            currentMarketId={market.marketId}
            marketNames={market.marketNames}
            showDetails={isExpanded}
            isInCart={isSelected}
            promotionFlag={draftItem?.promotionFlag ?? null}
            onTogglePromotion={() => setPromotionFlag(item.id, draftItem?.promotionFlag === true ? null : true)}
            onAnswerPromotion={answerPromotion}
          />
        )}

        {isExpanded && (
          <>
            {referencePrice > 0 && (
              <View style={styles.expandedDetails}>
                <Text style={styles.lastPriceHint}>
                  {t('labels.lastPaidPrice', { ns: 'common' })}:{' '}
                  <MoneyText cents={referencePrice} currency={currentCurrency} variant="neutral" style={styles.inlineMoney} />
                </Text>
              </View>
            )}
            <View style={styles.itemControls}>
            {/* Quick whole-unit changes; tap the value for exact decimal entry. */}
            <View style={styles.controlField}>
              <Text style={styles.controlLabel}>{t('labels.quantity', { ns: 'common' })}</Text>
              <AppQuantityStepper
                value={editableQuantity}
                minimum={editableQuantity < 1 ? editableQuantity : 1}
                onDecrement={() => handleQuantityChange(editableQuantity - 1)}
                onIncrement={() => handleQuantityChange(editableQuantity + 1)}
                onPressValue={() => setQuantityEditor({ item: catalogItem, value: editableQuantity })}
              />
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
          </>
        )}
      </View>
    );

    if (!draftItem) return row;
    return (
      <SwipeableRow onRemove={removeFromCart} removeLabel={t('actions.remove', { ns: 'common' })}>
        {row}
      </SwipeableRow>
    );
  };

  const listHeader = (
    <>
    <PurchaseMarketSection
      market={market}
      questions={marketQuestions}
      currency={currentCurrency}
      productsById={productsById}
      productsInCart={productsInCart}
      onPricesRecorded={priceHints.refresh}
    />
    <PurchaseListSection
      listInUse={listContext.listInUse}
      recommendations={listContext.recommendations}
      productsById={productsById}
      productsInCart={productsInCart}
      onAddProduct={(product) => toggleProduct(product)}
      onChanged={handleListChanged}
    />
    </>
  );

  return (
    <View style={styles.container}>
      <AppHeader
        title={t('title', { ns: 'purchase' })}
        subtitle={t('checklistSubtitle', { ns: 'purchase' })}
        rightAction={
          <TouchableOpacity
            onPress={clearDraft}
            disabled={items.size === 0}
            accessibilityRole="button"
            accessibilityState={{ disabled: items.size === 0 }}
            style={[styles.clearBtn, items.size === 0 && styles.clearBtnDisabled]}
          >
            <Text style={[styles.clearBtnText, items.size === 0 && styles.clearBtnTextDisabled]}>
              {t('clearDraft', { ns: 'purchase' })}
            </Text>
          </TouchableOpacity>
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
            clearable
            clearAccessibilityLabel={t('actions.clearSearch', { ns: 'common' })}
            containerStyle={styles.searchInput}
          />
        </View>
      )}

      {sections.length === 0 ? (
        <View style={styles.emptyState}>
        <View style={styles.emptyStateHeader}>{listHeader}</View>
        <EmptyStateView
          message={
            products.length === 0
              ? t('emptyCart', { ns: 'purchase' })
              : t('noSearchResults', { ns: 'purchase' })
          }
          description={
            products.length === 0
              ? t('quickAddTitle', { ns: 'purchase' })
              : undefined
          }
        />
        </View>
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
          ListHeaderComponent={listHeader}
          keyExtractor={(item) => item.product.id}
          renderItem={({ item, index, section }) =>
            renderProductRow(item, section.sectionIndex, index, section.showItemCategory)
          }
          renderSectionHeader={({ section }) => (
            <>
              {section.showParentTitle && (
                <View style={section.parentKind === 'other' ? styles.otherProductsHeader : styles.sectionHeader}>
                  <Text style={section.parentKind === 'other' ? styles.otherProductsHeaderText : styles.sectionHeaderText}>
                    {section.parentTitle}
                  </Text>
                  {section.parentKind === 'other' && <View style={styles.otherProductsHeaderLine} />}
                </View>
              )}
              {section.isCollapsible ? (
                <TouchableOpacity
                  onPress={() => toggleCategory(section.categoryKey, section.defaultExpanded)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !section.isCollapsed }}
                  accessibilityLabel={section.title}
                  style={styles.collapsibleCategoryHeader}
                >
                  <Text style={styles.categoryHeaderText}>
                    {section.title}
                  </Text>
                  <View style={styles.collapsibleCategoryMeta}>
                    <Text style={styles.categoryItemCount}>{section.matchingItemCount}</Text>
                    {section.isCollapsed ? (
                      <ChevronRightIcon width={18} height={18} viewBox="0 0 16 16" fill={theme.colors.textSecondary} />
                    ) : (
                      <ChevronDownIcon width={18} height={18} viewBox="0 0 16 16" fill={theme.colors.textSecondary} />
                    )}
                  </View>
                </TouchableOpacity>
              ) : (
                <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText}>{section.title}</Text>
                </View>
              )}
            </>
          )}
          contentContainerStyle={[
            styles.listContent,
            {
              paddingBottom: bottomFooterHeight + theme.spacing.lg,
            },
            (focusedField !== null || keepScrollSpace) && {
              // Gives short lists enough scroll range to lift a top field into view.
              paddingBottom: Math.max(
                bottomFooterHeight + theme.spacing.lg,
                320,
                viewportHeight * 0.6,
              ),
            },
          ]}
          />
        </View>
      )}

      {/* Hide fixed totals during numeric editing so the keyboard has unobstructed space. */}
      {focusedField === null && (
        <View
          style={styles.bottomFooter}
          onLayout={(event) => setBottomFooterHeight(event.nativeEvent.layout.height)}
        >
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
          onPress={requestFinalize}
          size="md"
        />
        </View>
      )}

      {focusedField === null ? (
        <FloatingQuickAddButton
          accessibilityLabel={t('quickAddTitle', { ns: 'purchase' })}
          bottomClearance={bottomFooterHeight + theme.spacing.lg}
          onPress={() => setIsQuickAddOpen(true)}
        />
      ) : null}

      <PurchaseQuickAddProductModal
        visible={isQuickAddOpen}
        categories={categories}
        defaultCategoryId={quickAddDefaultCategoryId}
        currency={currentCurrency}
        locale={i18n.language}
        onClose={() => setIsQuickAddOpen(false)}
        onSubmit={handleQuickAddProduct}
      />

      <AppNumericKeypad
        visible={quantityEditor !== null}
        title={t('labels.quantity', { ns: 'common' })}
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
      <MarketPickerSheet
        visible={market.isSheetOpen}
        ranking={market.ranking}
        isLivePurchase={market.isLivePurchase}
        hasPendingLookup={market.hasPendingLookup}
        onChoose={market.choose}
        onRegister={market.registerHere}
        onClose={market.closeSheet}
      />
      <LocationPermissionModal
        visible={market.isPermissionPromptOpen}
        onAllow={(osmConsent) => void market.allowLocation(osmConsent)}
        onDecline={market.declineLocation}
      />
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
  emptyState: {
    flex: 1,
  },
  emptyStateHeader: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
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
  clearBtnDisabled: {
    opacity: 0.5,
  },
  clearBtnText: {
    ...theme.typography.captionMedium,
    color: theme.colors.danger,
  },
  clearBtnTextDisabled: {
    color: theme.colors.textMuted,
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
    backgroundColor: 'transparent',
    paddingVertical: theme.spacing.xs,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  otherProductsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  otherProductsHeaderText: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    marginRight: theme.spacing.sm,
  },
  otherProductsHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.border,
  },
  collapsibleCategoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  collapsibleCategoryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: theme.spacing.sm,
  },
  categoryTitleContainer: {
    flex: 1,
    minWidth: 0,
  },
  categoryItemCount: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  sectionHeaderText: {
    ...theme.typography.captionMedium,
    color: theme.colors.primaryDark,
    textTransform: 'uppercase',
  },
  categoryHeaderText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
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
  itemSummaryRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing.xs,
  },
  productNameContainer: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  productCategoryContainer: {
    width: '30%',
    flexShrink: 0,
    marginLeft: theme.spacing.sm,
    alignItems: 'flex-start',
  },
  productName: {
    ...theme.typography.h3,
    color: theme.colors.textPrimary,
    minWidth: 0,
    flexShrink: 1,
  },
  productNameSelected: {
    color: theme.colors.primaryDark,
  },
  productCategory: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textAlign: 'left',
    flexShrink: 1,
  },
  lastPriceHint: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginTop: 2,
    flexShrink: 1,
  },
  itemTotalText: {
    ...theme.typography.h3,
    textAlign: 'right',
  },
  itemTotalContainer: {
    width: 90,
    flexShrink: 0,
    marginLeft: theme.spacing.sm,
    alignItems: 'flex-end',
  },
  itemControls: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  expandedDetails: {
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
  controlField: {
    flex: 1,
  },
  controlLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 4,
  },
  currencyInputContainer: {
    marginBottom: 0,
  },
  bottomFooter: {
    position: 'absolute',
    bottom: theme.spacing.sm,
    left: theme.spacing.md,
    right: theme.spacing.md,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.xl,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    ...theme.shadows.subtle,
  },
  projectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.sm,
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
    ...theme.typography.h2,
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
