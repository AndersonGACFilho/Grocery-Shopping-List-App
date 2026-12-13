import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, DevSettings, Image, StyleSheet, View, Text } from 'react-native';
import { AppServices, createAppServices } from '../bootstrap/AppContainer';
import { PersistentSqliteDriver } from '../../infrastructure/database/driver/PersistentSqliteDriver';
import {
  clearTestDatabaseReset,
  readDatabaseChoice,
  requestTestDatabaseReset,
  setTestDatabaseEnabled,
} from '../debug/TestDatabaseChoice';
import { loadSampleBackupJson } from '../debug/sampleBackup';
import { theme } from '../../shared/theme/theme';
import i18n from '../i18n/i18n';
import { InitialWalletSetupScreen } from '../../modules/settings/presentation/screens/InitialWalletSetupScreen';
import { usePurchaseDraftStore } from '../../modules/purchases/presentation/usePurchaseDraftStore';

interface AppServicesContextValue {
  readonly services: AppServices;
  readonly reopenInitialSetup: () => Promise<void>;
  /** Debug builds: the app runs on the separate test database. */
  readonly isTestDatabase: boolean;
}

const AppServicesContext = createContext<AppServicesContextValue | null>(null);
const MINIMUM_SPLASH_DURATION_MS = 900;
const INITIAL_SETUP_KEY = '@yur-market/initial-wallet-setup-complete';

export interface AppServicesProviderProps {
  readonly children: React.ReactNode;
  readonly customServices?: AppServices;
}

export const AppServicesProvider: React.FC<AppServicesProviderProps> = ({
  children,
  customServices,
}) => {
  const [services, setServices] = useState<AppServices | null>(customServices ?? null);
  const [isInitializing, setIsInitializing] = useState(!customServices);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [isTestDatabase, setIsTestDatabase] = useState(false);

  const reopenInitialSetup = async () => {
    await AsyncStorage.removeItem(INITIAL_SETUP_KEY);
    setShowInitialSetup(true);
  };

  useEffect(() => {
    if (customServices) {
      setServices(customServices);
      setIsInitializing(false);
      return;
    }

    let mounted = true;
    const minimumSplashDuration = new Promise<void>((resolve) => {
      setTimeout(resolve, MINIMUM_SPLASH_DURATION_MS);
    });

    Promise.all([openServices(), minimumSplashDuration])
      .then(async ([{ srv, isTest }]) => {
        if (!mounted) return;
        // Initialize default categories on first boot
        await srv.initializeDefaultCategoriesUseCase.execute(i18n.language || 'pt-BR');
        if (isTest) await seedTestDatabase(srv);
        setIsTestDatabase(isTest);
        // The purchase in progress is back before the first screen renders.
        await usePurchaseDraftStore.getState().restore(srv.cart)
          .catch((error: unknown) => console.warn('Failed to restore the purchase in progress', error));
        const initialSetupComplete = await AsyncStorage.getItem(INITIAL_SETUP_KEY);
        if (mounted) setShowInitialSetup(initialSetupComplete !== 'true');
        setServices(srv);
        setIsInitializing(false);
        void srv.resolveExchangeRateUseCase.refreshAll().catch(() => undefined)
          .then(() => srv.reconvertPendingPurchasesUseCase.execute())
          .catch(() => undefined);
        void srv.markets.refreshInflationIndex.execute().catch(() => undefined);
      })
      .catch((err) => {
        console.error('Failed to initialize app services', err);
        if (mounted) setIsInitializing(false);
      });

    return () => {
      mounted = false;
    };
  }, [customServices]);

  if (isInitializing || !services) {
    return (
      <View style={styles.loadingContainer}>
        <Image
          source={require('../../assets/app-icon.png')}
          style={styles.loadingIcon}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="Yur Market"
        />
        <Text style={styles.appName}>Yur Market</Text>
        <ActivityIndicator
          size="large"
          color={theme.colors.primary}
          style={styles.loadingIndicator}
          accessibilityLabel="Carregando aplicativo"
        />
        <Text style={styles.loadingText}>Iniciando aplicativo offline...</Text>
      </View>
    );
  }

  return (
    <AppServicesContext.Provider value={{ services, reopenInitialSetup, isTestDatabase }}>
      {showInitialSetup ? (
        <InitialWalletSetupScreen
          services={services}
          onComplete={() => {
            void AsyncStorage.setItem(INITIAL_SETUP_KEY, 'true');
            setShowInitialSetup(false);
          }}
        />
      ) : children}
    </AppServicesContext.Provider>
  );
};

/** Opens the database chosen in debug builds (the user's one otherwise). */
async function openServices(): Promise<{ srv: AppServices; isTest: boolean }> {
  const choice = await readDatabaseChoice(AsyncStorage, __DEV__);
  if (choice.resetTestDatabase) {
    await PersistentSqliteDriver.deleteTestDatabase();
    await clearTestDatabaseReset(AsyncStorage);
  }
  const srv = await createAppServices(await PersistentSqliteDriver.open(choice.file));
  return { srv, isTest: choice.isTest };
}

async function seedTestDatabase(srv: AppServices): Promise<void> {
  const json = loadSampleBackupJson();
  if (!json) return;
  await srv.seedSampleDataUseCase.execute(() => json)
    .catch((error: unknown) => console.warn('Failed to load the sample data into the test database', error));
}

export interface TestDatabaseControls {
  readonly isActive: boolean;
  /** Switches database and restarts the app (debug builds only). */
  readonly setEnabled: (enabled: boolean) => Promise<void>;
  /** Deletes the test database and refills it with the sample data on restart. */
  readonly reset: () => Promise<void>;
}

export function useTestDatabaseControls(): TestDatabaseControls {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useTestDatabaseControls must be used within AppServicesProvider');
  }
  return {
    isActive: context.isTestDatabase,
    setEnabled: async (enabled) => {
      await setTestDatabaseEnabled(AsyncStorage, enabled);
      DevSettings.reload('Switching database');
    },
    reset: async () => {
      await requestTestDatabaseReset(AsyncStorage);
      DevSettings.reload('Resetting the test database');
    },
  };
}

export function useAppServices(): AppServices {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useAppServices must be used within an AppServicesProvider');
  }
  return context.services;
}

export function useInitialSetupControls(): Pick<AppServicesContextValue, 'reopenInitialSetup'> {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useInitialSetupControls must be used within AppServicesProvider');
  }
  return { reopenInitialSetup: context.reopenInitialSetup };
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  loadingIcon: {
    width: 168,
    height: 168,
    marginBottom: theme.spacing.md,
  },
  loadingIndicator: {
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  appName: {
    color: theme.colors.textPrimary,
    ...theme.typography.h2,
  },
  loadingText: {
    marginTop: theme.spacing.md,
    color: theme.colors.textSecondary,
    ...theme.typography.body,
  },
});
