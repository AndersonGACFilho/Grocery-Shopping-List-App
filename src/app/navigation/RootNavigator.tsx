import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Wallet2Icon from 'react-native-bootstrap-icons/icons/wallet2';
import TagsIcon from 'react-native-bootstrap-icons/icons/tags';
import Cart3Icon from 'react-native-bootstrap-icons/icons/cart3';
import ClockHistoryIcon from 'react-native-bootstrap-icons/icons/clock-history';
import GearIcon from 'react-native-bootstrap-icons/icons/gear';

import { WalletScreen } from '../../modules/wallet/presentation/screens/WalletScreen';
import { HistoryScreen } from '../../modules/history/presentation/screens/HistoryScreen';
import { SettingsScreen } from '../../modules/settings/presentation/screens/SettingsScreen';
import { useMarketLookupQueue } from '../../modules/markets/presentation/hooks/useMarketLookupQueue';
import { useAutomaticUpdateCheck } from '../../modules/updates/presentation/hooks/useAutomaticUpdateCheck';
import { theme } from '../../shared/theme/theme';
import { AppSnackbar } from '../../shared/components/AppSnackbar';
import { createRootTabBarStyle, getRootTabSceneBottomInset } from './tabBarStyle';
import { ProductsStack } from './ProductsStack';
import { PurchaseStack } from './PurchaseStack';
import { RootTabParamList } from './types';

export type { RootTabParamList } from './types';

const Tab = createBottomTabNavigator<RootTabParamList>();

const OutlinedTabIcon: React.FC<{ readonly tab: keyof RootTabParamList; readonly color: string; readonly focused: boolean }> = ({
  tab,
  color,
  focused,
}) => {
  const props = {
    width: 24,
    height: 24,
    viewBox: '0 0 16 16',
    fill: color,
    pointerEvents: 'none' as const,
  };

  let icon: React.ReactNode;
  switch (tab) {
    case 'Wallet':
      icon = <Wallet2Icon {...props} />;
      break;
    case 'Products':
      icon = <TagsIcon {...props} />;
      break;
    case 'Purchase':
      icon = <Cart3Icon {...props} />;
      break;
    case 'History':
      icon = <ClockHistoryIcon {...props} />;
      break;
    case 'Settings':
      icon = <GearIcon {...props} />;
      break;
  }

  return <View style={[styles.tabIcon, focused && styles.tabIconFocused]}>{icon}</View>;
};

export const RootNavigator: React.FC = () => {
  const { t } = useTranslation('common');
  const { bottom: bottomInset } = useSafeAreaInsets();
  const tabBarStyle = createRootTabBarStyle(bottomInset);
  const sceneBottomInset = getRootTabSceneBottomInset(bottomInset);
  useMarketLookupQueue();
  useAutomaticUpdateCheck();

  return (
    <View style={styles.root}>
      <Tab.Navigator
        initialRouteName="Wallet"
        sceneContainerStyle={{
          backgroundColor: theme.colors.background,
          paddingBottom: sceneBottomInset,
        }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.colors.primary,
          tabBarInactiveTintColor: theme.colors.textMuted,
          tabBarStyle,
          tabBarLabelStyle: styles.tabBarLabel,
          tabBarHideOnKeyboard: true,
        }}
      >
        <Tab.Screen
          name="Wallet"
          options={{
            tabBarLabel: t('nav.wallet'),
            tabBarIcon: ({ color, focused }) => <OutlinedTabIcon tab="Wallet" color={color} focused={focused} />,
          }}
        >
          {({ navigation }) => (
            <WalletScreen onNavigateToPurchase={() => navigation.navigate('Purchase')} />
          )}
        </Tab.Screen>

        <Tab.Screen
          name="Products"
          component={ProductsStack}
          options={{
            tabBarLabel: t('nav.products'),
            tabBarIcon: ({ color, focused }) => <OutlinedTabIcon tab="Products" color={color} focused={focused} />,
          }}
        />

        <Tab.Screen
          name="Purchase"
          component={PurchaseStack}
          options={{
            tabBarLabel: t('nav.purchase'),
            tabBarIcon: ({ color, focused }) => <OutlinedTabIcon tab="Purchase" color={color} focused={focused} />,
          }}
        />

        <Tab.Screen
          name="History"
          component={HistoryScreen}
          options={{
            tabBarLabel: t('nav.history'),
            tabBarIcon: ({ color, focused }) => <OutlinedTabIcon tab="History" color={color} focused={focused} />,
          }}
        />

        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            tabBarLabel: t('nav.settings'),
            tabBarIcon: ({ color, focused }) => <OutlinedTabIcon tab="Settings" color={color} focused={focused} />,
          }}
        />
      </Tab.Navigator>
      <AppSnackbar bottomOffset={sceneBottomInset} />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabIcon: {
    width: 38,
    height: 30,
    borderRadius: theme.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconFocused: {
    backgroundColor: theme.colors.primaryLight,
  },
  tabBarLabel: {
    ...theme.typography.captionMedium,
    fontSize: 11,
  },
});
