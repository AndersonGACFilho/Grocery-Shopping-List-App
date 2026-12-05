import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppServicesProvider } from './src/app/providers/AppServicesProvider';
import { RootNavigator } from './src/app/navigation/RootNavigator';
import { UiScaleProvider } from './src/app/providers/UiScaleProvider';
import { CurrencyProvider } from './src/app/providers/CurrencyProvider';
import { UsageGuideProvider } from './src/app/providers/UsageGuideProvider';
import { theme } from './src/shared/theme/theme';
import './src/app/i18n/i18n';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <UiScaleProvider>
          <AppServicesProvider>
            <UsageGuideProvider>
              <CurrencyProvider>
                <NavigationContainer>
                  <SafeAreaView
                    style={{ flex: 1, backgroundColor: theme.colors.surface }}
                    edges={['left', 'right']}
                  >
                    <RootNavigator />
                  </SafeAreaView>
                </NavigationContainer>
              </CurrencyProvider>
            </UsageGuideProvider>
          </AppServicesProvider>
        </UiScaleProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
