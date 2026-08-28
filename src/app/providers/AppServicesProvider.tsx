import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, Text } from 'react-native';
import { AppServices, createAppServices } from '../bootstrap/AppContainer';
import { theme } from '../../shared/theme/theme';
import i18n from '../i18n/i18n';

const AppServicesContext = createContext<AppServices | null>(null);
const MINIMUM_SPLASH_DURATION_MS = 900;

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

    Promise.all([createAppServices(), minimumSplashDuration])
      .then(async ([srv]) => {
        if (!mounted) return;
        // Initialize default categories on first boot
        await srv.initializeDefaultCategoriesUseCase.execute(i18n.language || 'pt-BR');
        setServices(srv);
        setIsInitializing(false);
        void srv.resolveExchangeRateUseCase.refreshAll().catch(() => undefined);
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
    <AppServicesContext.Provider value={services}>
      {children}
    </AppServicesContext.Provider>
  );
};

export function useAppServices(): AppServices {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useAppServices must be used within an AppServicesProvider');
  }
  return context;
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
