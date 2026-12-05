import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ProductsScreen } from '../../modules/products/presentation/screens/ProductsScreen';
import { ProductsStackParamList } from './types';
import { stackScreenOptions } from './stackScreenOptions';

const Stack = createNativeStackNavigator<ProductsStackParamList>();

export const ProductsStack: React.FC = () => (
  <Stack.Navigator screenOptions={stackScreenOptions}>
    <Stack.Screen name="ProductsHome" component={ProductsScreen} options={{ headerShown: false }} />
  </Stack.Navigator>
);
