import { AppClock } from '../../core/date/AppClock';
import {
  CartRepository,
  CategoryRepository,
  InflationIndexRepository,
  MarketCorrectionRepository,
  MarketLookupQueueRepository,
  MarketRepository,
  PlannedPurchaseRepository,
  PriceRecordRepository,
  ProductRepository,
  PurchaseRepository,
  SettingsRepository,
  ShoppingListRepository,
} from '../../core/domain/repositories/RepositoryContracts';
import { InflationIndexProvider, OFFLINE_INFLATION_INDEX_PROVIDER } from '../../core/pricing/InflationIndexProvider';
import { OFFLINE_PLACES_PROVIDER, PlacesProvider } from '../../core/domain/Places';
import { DatabaseDriver } from '../../infrastructure/database/driver/DatabaseDriver';
import { SqliteCartRepository } from '../../infrastructure/database/repositories/SqliteCartRepository';
import { SqliteInflationIndexRepository } from '../../infrastructure/database/repositories/SqliteInflationIndexRepository';
import {
  SqliteMarketCorrectionRepository,
  SqliteMarketLookupQueueRepository,
  SqliteMarketRepository,
  SqlitePriceRecordRepository,
} from '../../infrastructure/database/repositories/SqliteMarketRepositories';
import { SqliteSettingsRepository } from '../../infrastructure/database/repositories/SqliteSettingsRepository';
import { SqliteShoppingListRepository } from '../../infrastructure/database/repositories/SqliteShoppingListRepository';
import {
  GetIpcaCoverageUseCase,
  IgnoreIpcaSuggestionUseCase,
  IgnoredIpcaSuggestionStore,
  SearchIpcaNodesUseCase,
  GetIpcaNodesUseCase,
  SetCategoryIpcaCategoryUseCase,
  SetProductIpcaCategoryUseCase,
  SetProductMeasureUseCase,
  SuggestIpcaMappingsUseCase,
  SuggestProductIpcaNodeUseCase,
} from '../../modules/markets/application/IpcaMappingUseCases';
import { GetComparisonAreaUseCase } from '../../modules/markets/application/ComparisonAreaUseCases';
import { GetIpcaRegionsUseCase, RefreshInflationIndexUseCase } from '../../modules/markets/application/InflationIndexUseCases';
import {
  AnswerMarketQuestionUseCase,
  DiscardSessionLookupUseCase,
  FindSessionPlacesUseCase,
  GetMarketQuestionsUseCase,
  ProcessMarketLookupQueueUseCase,
} from '../../modules/markets/application/MarketLookupUseCases';
import { GetMarketSettingsUseCase, UpdateMarketSettingsUseCase } from '../../modules/markets/application/MarketSettingsUseCases';
import {
  ConfirmPurchaseMarketUseCase,
  CreateMarketUseCase,
  DeleteMarketUseCase,
  GetMarketsUseCase,
  LearnMarketLocation,
  RejectMarketSuggestionUseCase,
  RenameMarketUseCase,
  SuggestMarketsUseCase,
} from '../../modules/markets/application/MarketUseCases';
import {
  CheckTripPricesUseCase,
  GetAnchorItemsUseCase,
  GetMarketsOverviewUseCase,
  GetMarketPricesUseCase,
  GetProductMarketPriceHistoryUseCase,
  GetProductPriceInsightsUseCase,
} from '../../modules/markets/application/PriceInsightUseCases';
import { PriceModelService } from '../../modules/markets/application/PriceModelService';
import {
  AfterPurchaseFinalizedUseCase,
  AnswerPromotionQuestionUseCase,
  RecordShelfPriceUseCase,
  ResolveProbablePromotionsUseCase,
} from '../../modules/markets/application/PriceRecordingUseCases';
import { ProbablePromotionStore, PromotionAnswerStore } from '../../modules/markets/application/PromotionStores';
import {
  CompareListAcrossMarketsUseCase,
  CreateListFromPurchaseUseCase,
  CreateShoppingListUseCase,
  DeleteShoppingListUseCase,
  DuplicateShoppingListUseCase,
  GetPurchaseRecommendationsUseCase,
  GetShoppingListUseCase,
  GetShoppingListsUseCase,
  SaveCartAsListUseCase,
  StopUsingListUseCase,
  UpdateShoppingListUseCase,
  UseListForShoppingUseCase,
} from '../../modules/shoppingLists/application/ShoppingListUseCases';

export interface MarketRepositories {
  readonly marketRepo: MarketRepository;
  readonly marketCorrectionRepo: MarketCorrectionRepository;
  readonly priceRecordRepo: PriceRecordRepository;
  readonly shoppingListRepo: ShoppingListRepository;
  readonly cartRepo: CartRepository;
  readonly inflationIndexRepo: InflationIndexRepository;
  readonly marketLookupQueueRepo: MarketLookupQueueRepository;
  readonly settingsRepo: SettingsRepository;
}

export function createMarketRepositories(driver: DatabaseDriver): MarketRepositories {
  return {
    marketRepo: new SqliteMarketRepository(driver),
    marketCorrectionRepo: new SqliteMarketCorrectionRepository(driver),
    priceRecordRepo: new SqlitePriceRecordRepository(driver),
    shoppingListRepo: new SqliteShoppingListRepository(driver),
    cartRepo: new SqliteCartRepository(driver),
    inflationIndexRepo: new SqliteInflationIndexRepository(driver),
    marketLookupQueueRepo: new SqliteMarketLookupQueueRepository(driver),
    settingsRepo: new SqliteSettingsRepository(driver),
  };
}

/** Optional online sources; without them the features work offline only. */
export interface MarketGateways {
  readonly inflationProvider: InflationIndexProvider;
  readonly placesProvider: PlacesProvider;
}

interface CoreDependencies {
  readonly driver: DatabaseDriver;
  readonly clock: AppClock;
  readonly productRepo: ProductRepository;
  readonly categoryRepo: CategoryRepository;
  readonly purchaseRepo: PurchaseRepository;
  readonly plannedPurchaseRepo: PlannedPurchaseRepository;
}

export function createMarketServices(core: CoreDependencies, repos: MarketRepositories, gateways: Partial<MarketGateways> = {}) {
  const { driver, clock, productRepo, categoryRepo, purchaseRepo, plannedPurchaseRepo } = core;
  const inflationProvider = gateways.inflationProvider ?? OFFLINE_INFLATION_INDEX_PROVIDER;
  const placesProvider = gateways.placesProvider ?? OFFLINE_PLACES_PROVIDER;
  const getMarketSettings = new GetMarketSettingsUseCase(repos.settingsRepo);
  const getMarkets = new GetMarketsUseCase(repos.marketRepo, purchaseRepo);
  const priceModels = new PriceModelService(repos.priceRecordRepo, productRepo, categoryRepo, repos.inflationIndexRepo, getMarketSettings, clock);
  const promotionAnswers = new PromotionAnswerStore(repos.settingsRepo);
  const probablePromotions = new ProbablePromotionStore(repos.settingsRepo);
  const ignoredIpca = new IgnoredIpcaSuggestionStore(repos.settingsRepo);
  const createList = new CreateShoppingListUseCase(repos.shoppingListRepo, clock);
  const resolveProbablePromotions = new ResolveProbablePromotionsUseCase(repos.priceRecordRepo, probablePromotions, priceModels, clock);
  const createMarket = new CreateMarketUseCase(repos.marketRepo, clock);
  const confirmPurchaseMarket = new ConfirmPurchaseMarketUseCase(
    driver, repos.marketRepo, purchaseRepo, repos.priceRecordRepo, repos.marketCorrectionRepo, priceModels, clock,
  );
  const suggestMarkets = new SuggestMarketsUseCase(repos.marketRepo, purchaseRepo, repos.marketCorrectionRepo, getMarketSettings, clock);
  const afterPurchaseFinalized = new AfterPurchaseFinalizedUseCase(
    resolveProbablePromotions,
    new LearnMarketLocation(repos.marketRepo, purchaseRepo, clock),
    priceModels,
  );

  return {
    priceModels,
    afterPurchaseFinalized,
    markets: {
      getSettings: getMarketSettings,
      updateSettings: new UpdateMarketSettingsUseCase(repos.settingsRepo, priceModels),
      getMarkets,
      getComparisonArea: new GetComparisonAreaUseCase(getMarketSettings, purchaseRepo, clock),
      createMarket,
      renameMarket: new RenameMarketUseCase(repos.marketRepo, clock),
      deleteMarket: new DeleteMarketUseCase(driver, repos.marketRepo, purchaseRepo, repos.priceRecordRepo, repos.marketCorrectionRepo, priceModels),
      confirmPurchaseMarket,
      rejectMarketSuggestion: new RejectMarketSuggestionUseCase(repos.marketCorrectionRepo, clock),
      suggestMarkets,
      findSessionPlaces: new FindSessionPlacesUseCase(placesProvider, repos.marketLookupQueueRepo, getMarketSettings, clock),
      processLookupQueue: new ProcessMarketLookupQueueUseCase(
        placesProvider, repos.marketLookupQueueRepo, purchaseRepo, repos.cartRepo, getMarketSettings, clock,
      ),
      getMarketQuestions: new GetMarketQuestionsUseCase(repos.marketLookupQueueRepo, purchaseRepo, suggestMarkets),
      answerMarketQuestion: new AnswerMarketQuestionUseCase(repos.marketLookupQueueRepo, createMarket, confirmPurchaseMarket),
      discardSessionLookup: new DiscardSessionLookupUseCase(repos.cartRepo, repos.marketLookupQueueRepo),
      getProductPriceInsights: new GetProductPriceInsightsUseCase(priceModels, repos.priceRecordRepo, productRepo, repos.marketRepo),
      getMarketsOverview: new GetMarketsOverviewUseCase(priceModels, getMarkets),
      getMarketPrices: new GetMarketPricesUseCase(priceModels, repos.priceRecordRepo, productRepo, repos.marketRepo),
      getProductMarketPriceHistory: new GetProductMarketPriceHistoryUseCase(repos.priceRecordRepo, repos.marketRepo),
      checkTripPrices: new CheckTripPricesUseCase(priceModels, productRepo, promotionAnswers),
      getAnchorItems: new GetAnchorItemsUseCase(purchaseRepo, repos.priceRecordRepo, productRepo, clock),
      recordShelfPrice: new RecordShelfPriceUseCase(repos.priceRecordRepo, productRepo, repos.marketRepo, priceModels, clock),
      answerPromotionQuestion: new AnswerPromotionQuestionUseCase(repos.priceRecordRepo, promotionAnswers, probablePromotions, priceModels),
      resolveProbablePromotions,
      suggestIpcaMappings: new SuggestIpcaMappingsUseCase(productRepo, categoryRepo, repos.inflationIndexRepo, ignoredIpca),
      suggestProductIpcaNode: new SuggestProductIpcaNodeUseCase(repos.inflationIndexRepo),
      ignoreIpcaSuggestion: new IgnoreIpcaSuggestionUseCase(ignoredIpca),
      searchIpcaNodes: new SearchIpcaNodesUseCase(repos.inflationIndexRepo),
      getIpcaNodes: new GetIpcaNodesUseCase(repos.inflationIndexRepo),
      setProductIpcaCategory: new SetProductIpcaCategoryUseCase(productRepo, priceModels, clock),
      setProductMeasure: new SetProductMeasureUseCase(productRepo, priceModels, clock),
      setCategoryIpcaCategory: new SetCategoryIpcaCategoryUseCase(categoryRepo, priceModels, clock),
      getIpcaCoverage: new GetIpcaCoverageUseCase(productRepo, categoryRepo, repos.inflationIndexRepo),
      refreshInflationIndex: new RefreshInflationIndexUseCase(
        inflationProvider, repos.inflationIndexRepo, productRepo, categoryRepo, getMarketSettings, repos.settingsRepo, priceModels, clock,
      ),
      getIpcaRegions: new GetIpcaRegionsUseCase(inflationProvider),
    },
    shoppingLists: {
      getLists: new GetShoppingListsUseCase(repos.shoppingListRepo),
      getList: new GetShoppingListUseCase(repos.shoppingListRepo),
      createList,
      updateList: new UpdateShoppingListUseCase(repos.shoppingListRepo, clock),
      duplicateList: new DuplicateShoppingListUseCase(repos.shoppingListRepo, createList),
      deleteList: new DeleteShoppingListUseCase(repos.shoppingListRepo, repos.cartRepo),
      createListFromPurchase: new CreateListFromPurchaseUseCase(purchaseRepo, createList),
      saveCartAsList: new SaveCartAsListUseCase(repos.cartRepo, createList),
      useListForShopping: new UseListForShoppingUseCase(repos.shoppingListRepo, plannedPurchaseRepo, repos.cartRepo, clock),
      stopUsingList: new StopUsingListUseCase(repos.shoppingListRepo, repos.cartRepo, clock),
      getRecommendations: new GetPurchaseRecommendationsUseCase(repos.shoppingListRepo, purchaseRepo, plannedPurchaseRepo, repos.cartRepo),
      compareListAcrossMarkets: new CompareListAcrossMarketsUseCase(priceModels, productRepo, repos.marketRepo),
    },
  };
}

export type MarketServices = ReturnType<typeof createMarketServices>;
