import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import ArrowRightIcon from 'react-native-bootstrap-icons/icons/arrow-right';
import { theme } from '../theme/theme';

const START_DELAY_MS = 900;
const FILL_DURATION_MS = 1400;
const RESET_DELAY_MS = 500;

interface AnimatedContinueActionProps {
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

/** Visual-only progress affordance. It never invokes onPress by itself. */
export const AnimatedContinueAction: React.FC<AnimatedContinueActionProps> = ({
  accessibilityLabel,
  onPress,
  disabled = false,
}) => {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
    if (reduceMotion || disabled) return;

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(START_DELAY_MS),
        Animated.timing(progress, {
          toValue: 1,
          duration: FILL_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(RESET_DELAY_MS),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [disabled, progress, reduceMotion]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        if (!reduceMotion && !disabled) {
          progress.stopAnimation();
          Animated.timing(progress, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();
        }
      }}
      style={({ pressed }) => [styles.touchTarget, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={styles.control} pointerEvents="none">
        <Animated.View
          style={[styles.fill, { transform: [{ scaleX: progress }] }]}
        />
        <View style={styles.iconCenter}>
          <ArrowRightIcon width={24} height={24} fill={theme.colors.surface} />
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  touchTarget: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  control: {
    width: 48,
    height: 48,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.primaryDark,
    transformOrigin: 'left',
  },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.6 },
  iconCenter: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
