import { NavigatorScreenParams } from '@react-navigation/native';

/** Screens stacked inside the Purchase tab. */
export type PurchaseStackParamList = {
  PurchaseHome: undefined;
  ShoppingLists: undefined;
  ShoppingListEditor: { readonly listId: string };
};

/** Screens stacked inside the Products tab. */
export type ProductsStackParamList = {
  ProductsHome: undefined;
  MarketDetail: { readonly marketId: string };
  ProductPriceHistory: { readonly productId: string };
  IpcaMappingReview: undefined;
};

export type RootTabParamList = {
  Wallet: undefined;
  Products: NavigatorScreenParams<ProductsStackParamList> | undefined;
  Purchase: NavigatorScreenParams<PurchaseStackParamList> | undefined;
  History: undefined;
  Settings: undefined;
};
