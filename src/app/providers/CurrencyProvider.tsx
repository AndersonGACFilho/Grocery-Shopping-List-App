import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CurrencyCode, DEFAULT_CURRENCY, inferCurrencyFromLocale, isCurrencyCode } from '../../core/money/Money';
import { useAppServices } from './AppServicesProvider';

interface CurrencyContextValue {
  readonly currency: CurrencyCode;
  readonly setCurrency: (currency: CurrencyCode) => Promise<void>;
  readonly locale: string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);
const LEGACY_CURRENCY_STORAGE_KEY = '@yur-market/currency';

function detectLocale(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().locale || 'pt-BR'; } catch { return 'pt-BR'; }
}

/** Presentation state backed by the wallet's single persisted currency preference. */
export const CurrencyProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const services = useAppServices();
  const locale = useMemo(detectLocale, []);
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      // This is a one-time migration from releases that used AsyncStorage.
      // After initialization, SQLite (wallets.currency_code) is authoritative.
      const legacy = await AsyncStorage.getItem(LEGACY_CURRENCY_STORAGE_KEY).catch(() => null);
      const initialCurrency = isCurrencyCode(legacy) ? legacy : inferCurrencyFromLocale(locale);
      const wallet = await services.initializeCurrencyPreferenceUseCase.execute(initialCurrency);
      await AsyncStorage.removeItem(LEGACY_CURRENCY_STORAGE_KEY).catch(() => undefined);
      if (active) setCurrencyState(wallet.currencyCode ?? DEFAULT_CURRENCY);
    };
    void initialize().catch(() => undefined);
    return () => { active = false; };
  }, [services]);

  const setCurrency = async (next: CurrencyCode) => {
    const { wallet } = await services.getWalletSummaryUseCase.execute();
    await services.updateWalletConfigUseCase.execute({
      name: wallet.name,
      defaultBudgetInCents: wallet.defaultBudgetInCents,
      cycleStartDay: wallet.cycleStartDay,
      currencyCode: next,
    });
    setCurrencyState(next);
  };

  return <CurrencyContext.Provider value={{ currency, setCurrency, locale }}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  const value = useContext(CurrencyContext);
  return value ?? { currency: DEFAULT_CURRENCY, locale: 'pt-BR', setCurrency: async () => undefined };
}
