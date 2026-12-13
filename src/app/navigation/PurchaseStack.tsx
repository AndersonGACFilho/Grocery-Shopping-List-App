import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PurchaseScreen } from '../../modules/purchases/presentation/screens/PurchaseScreen';
import { ShoppingListsScreen } from '../../modules/shoppingLists/presentation/screens/ShoppingListsScreen';
import { ShoppingListEditorScreen } from '../../modules/shoppingLists/presentation/screens/ShoppingListEditorScreen';
import { PurchaseStackParamList } from './types';
import { stackScreenOptions } from './stackScreenOptions';

const Stack = createNativeStackNavigator<PurchaseStackParamList>();

export const PurchaseStack: React.FC = () => {
  const { t } = useTranslation('lists');
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="PurchaseHome" component={PurchaseScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ShoppingLists" component={ShoppingListsScreen} options={{ title: t('title') }} />
      {/* The editor replaces this title with the list name once it loads. */}
      <Stack.Screen name="ShoppingListEditor" component={ShoppingListEditorScreen} options={{ title: t('title') }} />
    </Stack.Navigator>
  );
};
