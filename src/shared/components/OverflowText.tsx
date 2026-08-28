import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

const START_DELAY_MS = 900;
const END_PAUSE_MS = 700;
const PIXELS_PER_SECOND = 28;

export interface OverflowTextProps {
  readonly children: string;
  readonly style?: StyleProp<TextStyle>;
  readonly containerStyle?: StyleProp<ViewStyle>;
  readonly accessibilityLabel?: string;
}

/** Single-line text that reveals overflow unless the user requests reduced motion. */
export const OverflowText: React.FC<OverflowTextProps> = ({
  children,
  style,
  containerStyle,
  accessibilityLabel,
}) => {
  const offset = useRef(new Animated.Value(0)).current;
  const [containerWidth, setContainerWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const isOverflowing = contentWidth > containerWidth && containerWidth > 0;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    offset.stopAnimation();
    offset.setValue(0);
    if (!isOverflowing || reduceMotion) return;

    const travelDistance = contentWidth - containerWidth;
    const travelDuration = Math.max(1000, (travelDistance / PIXELS_PER_SECOND) * 1000);
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(START_DELAY_MS),
        Animated.timing(offset, {
          toValue: -travelDistance,
          duration: travelDuration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.delay(END_PAUSE_MS),
        Animated.timing(offset, {
          toValue: 0,
          duration: travelDuration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [containerWidth, contentWidth, isOverflowing, offset, reduceMotion]);

  const measureContainer = (event: LayoutChangeEvent) => setContainerWidth(event.nativeEvent.layout.width);
  const measureContent = (width: number) => setContentWidth(width);

  return (
    <View style={[styles.container, containerStyle]} onLayout={measureContainer}>
      <ScrollView
        horizontal
        scrollEnabled={false}
        pointerEvents="none"
        accessible={false}
        style={styles.measurementViewport}
        onContentSizeChange={measureContent}
      >
        <Text style={[style, styles.measurementText]} numberOfLines={1}>{children}</Text>
      </ScrollView>
      <Animated.View
        style={[
          styles.animatedContent,
          { width: contentWidth > 0 ? contentWidth : '100%' },
          { transform: [{ translateX: offset }] },
        ]}
      >
        <Text
          style={[style, contentWidth > 0 ? { width: contentWidth } : null]}
          numberOfLines={1}
          ellipsizeMode={reduceMotion ? 'tail' : 'clip'}
          accessibilityLabel={accessibilityLabel ?? children}
        >
          {children}
        </Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    minWidth: 0,
    flexShrink: 1,
  },
  measurementViewport: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  measurementText: {
    width: undefined,
    flexShrink: 0,
  },
  animatedContent: {
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
});
