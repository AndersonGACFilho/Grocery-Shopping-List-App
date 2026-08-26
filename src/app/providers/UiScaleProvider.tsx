import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

export const UI_SCALE_OPTIONS = [1, 1.15, 1.3] as const;
export type UiScale = (typeof UI_SCALE_OPTIONS)[number];

interface UiScaleContextValue {
  readonly scale: UiScale;
  readonly setScale: (scale: UiScale) => Promise<void>;
}

const STORAGE_KEY = '@shopping-list/ui-scale';
const UiScaleContext = createContext<UiScaleContextValue | null>(null);

export const UiScaleProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [scale, setCurrentScale] = useState<UiScale>(1);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((savedScale) => {
      const parsedScale = Number(savedScale);
      if (UI_SCALE_OPTIONS.includes(parsedScale as UiScale)) {
        setCurrentScale(parsedScale as UiScale);
      }
    }).catch(() => undefined);
  }, []);

  const setScale = useCallback(async (nextScale: UiScale) => {
    setCurrentScale(nextScale);
    await AsyncStorage.setItem(STORAGE_KEY, String(nextScale));
  }, []);

  const value = useMemo(() => ({ scale, setScale }), [scale, setScale]);

  return (
    <UiScaleContext.Provider value={value}>
      <View style={styles.viewport}>
        <View
          style={{
            width: width / scale,
            height: height / scale,
            transform: [{ scale }],
            transformOrigin: 'top left',
          }}
        >
          {children}
        </View>
      </View>
    </UiScaleContext.Provider>
  );
};

export function useUiScale(): UiScaleContextValue {
  const context = useContext(UiScaleContext);
  if (!context) throw new Error('useUiScale must be used within UiScaleProvider');
  return context;
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
});
