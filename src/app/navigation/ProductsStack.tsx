import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ProductsScreen } from '../../modules/products/presentation/screens/ProductsScreen';
import { IpcaMappingReviewScreen } from '../../modules/markets/presentation/screens/IpcaMappingReviewScreen';
import { MarketDetailScreen } from '../../modules/markets/presentation/screens/MarketDetailScreen';
import { ProductPriceHistoryScreen } from '../../modules/markets/presentation/screens/ProductPriceHistoryScreen';
import { ProductsStackParamList } from './types';
import { stackScreenOptions } from './stackScreenOptions';

const Stack = createNativeStackNavigator<ProductsStackParamList>();

export const ProductsStack: React.FC = () => {
  const { t } = useTranslation('markets');
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="ProductsHome" component={ProductsScreen} options={{ headerShown: false }} />
      {/* Market and product screens replace these titles with the loaded name. */}
      <Stack.Screen name="MarketDetail" component={MarketDetailScreen} options={{ title: t('segment.markets') }} />
      <Stack.Screen name="ProductPriceHistory" component={ProductPriceHistoryScreen} options={{ title: t('history.title') }} />
      <Stack.Screen name="IpcaMappingReview" component={IpcaMappingReviewScreen} options={{ title: t('review.title') }} />
    </Stack.Navigator>
  );
};
