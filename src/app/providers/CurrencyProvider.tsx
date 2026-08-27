import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CurrencyCode, DEFAULT_CURRENCY, inferCurrencyFromLocale } from '../../core/money/Money';

const STORAGE_KEY = '@yur-market/currency';

interface CurrencyContextValue {
  readonly currency: CurrencyCode;
  readonly setCurrency: (currency: CurrencyCode) => Promise<void>;
  readonly locale: string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function detectLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'pt-BR';
  } catch {
    return 'pt-BR';
  }
}

export const CurrencyProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const locale = useMemo(detectLocale, []);
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => inferCurrencyFromLocale(locale));

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored && Object.prototype.hasOwnProperty.call({ BRL: 1, USD: 1, EUR: 1, GBP: 1, JPY: 1, CAD: 1, AUD: 1 }, stored)) {
        setCurrencyState(stored as CurrencyCode);
      }
    }).catch(() => undefined);
  }, []);

  const setCurrency = async (next: CurrencyCode) => {
    setCurrencyState(next);
    await AsyncStorage.setItem(STORAGE_KEY, next);
  };

  return <CurrencyContext.Provider value={{ currency, setCurrency, locale }}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  const value = useContext(CurrencyContext);
  return value ?? {
    currency: DEFAULT_CURRENCY,
    locale: 'pt-BR',
    setCurrency: async () => undefined,
  };
}
