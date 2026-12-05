import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PurchaseScreen } from '../../modules/purchases/presentation/screens/PurchaseScreen';
import { PurchaseStackParamList } from './types';
import { stackScreenOptions } from './stackScreenOptions';

const Stack = createNativeStackNavigator<PurchaseStackParamList>();

export const PurchaseStack: React.FC = () => (
  <Stack.Navigator screenOptions={stackScreenOptions}>
    <Stack.Screen name="PurchaseHome" component={PurchaseScreen} options={{ headerShown: false }} />
  </Stack.Navigator>
);
