import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme } from '../theme/theme';
import { useUiScale } from '../../app/providers/UiScaleProvider';

interface AppQuantityPickerProps {
  readonly visible: boolean;
  readonly value: number;
  readonly onClose: () => void;
  readonly onConfirm: (value: number) => void;
}

const MAX_WHOLE_UNITS = 999;
const WHEEL_ITEM_HEIGHT = 44;
const WHEEL_VISIBLE_ROWS = 5;
const wholeUnits = Array.from({ length: MAX_WHOLE_UNITS }, (_, index) => index + 1);

/** iOS-inspired wheel for whole-unit quantities with the Yur Market palette. */
export const AppQuantityPicker: React.FC<AppQuantityPickerProps> = ({
  visible,
  value,
  onClose,
  onConfirm,
}) => {
  const { t } = useTranslation('common');
  const { scale } = useUiScale();
  const wheelRef = useRef<Animated.FlatList<number>>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [scrollOffset, setScrollOffset] = useState(0);
  const [whole, setWhole] = useState(1);
  const wholeRef = useRef(1);

  const scrollToQuantity = (quantity: number, animated: boolean) => {
    wheelRef.current?.scrollToOffset({
      offset: (quantity - 1) * WHEEL_ITEM_HEIGHT,
      animated,
    });
  };

  useEffect(() => {
    if (!visible) return;
    const nextQuantity = Math.min(Math.max(1, Math.round(value)), MAX_WHOLE_UNITS);
    setWhole(nextQuantity);
    wholeRef.current = nextQuantity;
    const nextOffset = (nextQuantity - 1) * WHEEL_ITEM_HEIGHT;
    setScrollOffset(nextOffset);
    scrollY.setValue(nextOffset);
    requestAnimationFrame(() => scrollToQuantity(nextQuantity, false));
  }, [value, visible]);

  const handleScroll = (offsetY: number) => {
    setScrollOffset(offsetY);
    const index = Math.min(
      MAX_WHOLE_UNITS - 1,
      Math.max(0, Math.round(offsetY / WHEEL_ITEM_HEIGHT)),
    );
    const nextQuantity = wholeUnits[index] ?? 1;
    if (nextQuantity !== wholeRef.current) {
      wholeRef.current = nextQuantity;
      setWhole(nextQuantity);
      onConfirm(nextQuantity);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('actions.close')} />
        <View
          style={[styles.wheelCard, { width: `${100 / scale}%`, transform: [{ scale }] }]}
          accessibilityLabel={`${t('labels.quantity')}: ${whole}`}
          accessibilityValue={{ min: 1, max: MAX_WHOLE_UNITS, now: Math.round(scrollOffset / WHEEL_ITEM_HEIGHT) + 1 }}
        >
          <View style={styles.wheelViewport}>
            <Animated.FlatList
              ref={wheelRef}
              data={wholeUnits}
              keyExtractor={(item) => String(item)}
              renderItem={({ item }) => {
                const itemOffset = (item - 1) * WHEEL_ITEM_HEIGHT;
                const interpolationRange = [
                  itemOffset - WHEEL_ITEM_HEIGHT * 2,
                  itemOffset - WHEEL_ITEM_HEIGHT,
                  itemOffset,
                  itemOffset + WHEEL_ITEM_HEIGHT,
                  itemOffset + WHEEL_ITEM_HEIGHT * 2,
                ];
                return (
                  <View style={styles.wheelItem}>
                    <Animated.Text
                      style={[
                        styles.wheelValue,
                        {
                          color: scrollY.interpolate({
                            inputRange: interpolationRange,
                            outputRange: [theme.colors.textMuted, theme.colors.textSecondary, theme.colors.primaryDark, theme.colors.textSecondary, theme.colors.textMuted],
                            extrapolate: 'clamp',
                          }),
                          opacity: scrollY.interpolate({
                            inputRange: interpolationRange,
                            outputRange: [0.18, 0.52, 1, 0.52, 0.18],
                            extrapolate: 'clamp',
                          }),
                          fontSize: scrollY.interpolate({
                            inputRange: interpolationRange,
                            outputRange: [15, 17, 22, 17, 15],
                            extrapolate: 'clamp',
                          }),
                          lineHeight: scrollY.interpolate({
                            inputRange: interpolationRange,
                            outputRange: [20, 22, 26, 22, 20],
                            extrapolate: 'clamp',
                          }),
                        },
                      ]}
                    >
                      {item}
                    </Animated.Text>
                  </View>
                );
              }}
              getItemLayout={(_, index) => ({
                length: WHEEL_ITEM_HEIGHT,
                offset: WHEEL_ITEM_HEIGHT * index,
                index,
              })}
              contentContainerStyle={styles.wheelContent}
              showsVerticalScrollIndicator={false}
              snapToInterval={WHEEL_ITEM_HEIGHT}
              decelerationRate="fast"
              disableIntervalMomentum
              nestedScrollEnabled
              onScroll={(event) => {
                scrollY.setValue(event.nativeEvent.contentOffset.y);
                handleScroll(event.nativeEvent.contentOffset.y);
              }}
              scrollEventThrottle={16}
              accessibilityLabel={t('labels.quantity')}
            />
            <View pointerEvents="none" style={[styles.wheelFade, styles.wheelFadeTop]} />
            <View pointerEvents="none" style={[styles.wheelFade, styles.wheelFadeBottom]} />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.xl,
    backgroundColor: theme.colors.overlay,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  wheelCard: {
    borderWidth: 1,
    borderColor: theme.colors.primaryLight,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    maxWidth: 280,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 10,
  },
  wheelViewport: {
    height: WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS,
    overflow: 'hidden',
  },
  wheelContent: {
    paddingVertical: WHEEL_ITEM_HEIGHT * ((WHEEL_VISIBLE_ROWS - 1) / 2),
  },
  wheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelValue: {
    ...theme.typography.h3,
    color: theme.colors.textSecondary,
  },
  wheelValueSelected: {
    color: theme.colors.primaryDark,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
  },
  wheelValueAdjacent: {
    color: theme.colors.textPrimary,
    opacity: 0.55,
  },
  wheelValueDistant: {
    opacity: 0.18,
  },
  wheelFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT,
    backgroundColor: theme.colors.background,
    opacity: 0.6,
  },
  wheelFadeTop: {
    top: 0,
  },
  wheelFadeBottom: {
    bottom: 0,
  },
});
