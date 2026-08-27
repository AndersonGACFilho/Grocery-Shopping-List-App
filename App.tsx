import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { AppServicesProvider } from './src/app/providers/AppServicesProvider';
import { RootNavigator } from './src/app/navigation/RootNavigator';
import { UiScaleProvider } from './src/app/providers/UiScaleProvider';
import { CurrencyProvider } from './src/app/providers/CurrencyProvider';
import './src/app/i18n/i18n';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <AppServicesProvider>
        <CurrencyProvider>
          <UiScaleProvider>
            <NavigationContainer>
              <RootNavigator />
            </NavigationContainer>
          </UiScaleProvider>
        </CurrencyProvider>
      </AppServicesProvider>
    </SafeAreaProvider>
  );
}
