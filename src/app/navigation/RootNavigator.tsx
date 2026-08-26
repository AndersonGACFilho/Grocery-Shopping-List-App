import React from 'react';
import { StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import Wallet2Icon from 'react-native-bootstrap-icons/icons/wallet2';
import TagsIcon from 'react-native-bootstrap-icons/icons/tags';
import Cart3Icon from 'react-native-bootstrap-icons/icons/cart3';
import ClockHistoryIcon from 'react-native-bootstrap-icons/icons/clock-history';
import GearIcon from 'react-native-bootstrap-icons/icons/gear';

import { WalletScreen } from '../../modules/wallet/presentation/screens/WalletScreen';
import { ProductsScreen } from '../../modules/products/presentation/screens/ProductsScreen';
import { PurchaseScreen } from '../../modules/purchases/presentation/screens/PurchaseScreen';
import { HistoryScreen } from '../../modules/history/presentation/screens/HistoryScreen';
import { SettingsScreen } from '../../modules/settings/presentation/screens/SettingsScreen';
import { theme } from '../../shared/theme/theme';

export type RootTabParamList = {
  Wallet: undefined;
  Products: undefined;
  Purchase: undefined;
  History: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const OutlinedTabIcon: React.FC<{ readonly tab: keyof RootTabParamList; readonly color: string }> = ({
  tab,
  color,
}) => {
  const props = { width: 28, height: 28, fill: color };

  switch (tab) {
    case 'Wallet':
      return <Wallet2Icon {...props} />;
    case 'Products':
      return <TagsIcon {...props} />;
    case 'Purchase':
      return <Cart3Icon {...props} />;
    case 'History':
      return <ClockHistoryIcon {...props} />;
    case 'Settings':
      return <GearIcon {...props} />;
  }
};

export const RootNavigator: React.FC = () => {
  const { t } = useTranslation('common');

  return (
    <Tab.Navigator
      initialRouteName="Wallet"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tab.Screen
        name="Wallet"
        component={WalletScreen}
        options={{
          tabBarLabel: t('nav.wallet'),
          tabBarIcon: ({ color }) => <OutlinedTabIcon tab="Wallet" color={color} />,
        }}
      />

      <Tab.Screen
        name="Products"
        component={ProductsScreen}
        options={{
          tabBarLabel: t('nav.products'),
          tabBarIcon: ({ color }) => <OutlinedTabIcon tab="Products" color={color} />,
        }}
      />

      <Tab.Screen
        name="Purchase"
        component={PurchaseScreen}
        options={{
          tabBarLabel: t('nav.purchase'),
          tabBarIcon: ({ color }) => <OutlinedTabIcon tab="Purchase" color={color} />,
        }}
      />

      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          tabBarLabel: t('nav.history'),
          tabBarIcon: ({ color }) => <OutlinedTabIcon tab="History" color={color} />,
        }}
      />

      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: t('nav.settings'),
          tabBarIcon: ({ color }) => <OutlinedTabIcon tab="Settings" color={color} />,
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    height: 68,
    paddingBottom: 8,
    paddingTop: 6,
  },
  tabBarLabel: {
    ...theme.typography.captionMedium,
    fontSize: 11,
  },
});
