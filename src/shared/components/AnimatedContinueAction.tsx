import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import ArrowRightIcon from 'react-native-bootstrap-icons/icons/arrow-right';
import Svg, { Circle } from 'react-native-svg';
import { theme } from '../theme/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

const TOUCH_TARGET_SIZE = 64;
const CONTROL_SIZE = 48;
const RING_SIZE = 56;
const RING_STROKE_WIDTH = 2;
const ICON_SIZE = 23;
const RING_RADIUS = (RING_SIZE - RING_STROKE_WIDTH) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const IDLE_DURATION_MS = 2000;
const PROGRESS_DURATION_MS = 1600;
const COMPLETED_PAUSE_MS = 650;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
    if (reduceMotion || disabled) return;

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(IDLE_DURATION_MS),
        Animated.timing(progress, {
          toValue: 1,
          duration: PROGRESS_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.delay(COMPLETED_PAUSE_MS),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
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
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.touchTarget, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={styles.root} pointerEvents="none">
        <Svg
          width={RING_SIZE}
          height={RING_SIZE}
          viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
          style={styles.ring}
          accessible={false}
        >
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke={theme.colors.primaryLight}
            strokeWidth={RING_STROKE_WIDTH}
          />
          {!reduceMotion && !disabled && (
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={theme.colors.primaryDark}
              strokeWidth={RING_STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
              strokeDashoffset={progress.interpolate({
                inputRange: [0, 1],
                outputRange: [RING_CIRCUMFERENCE, 0],
              })}
              rotation={-90}
              origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
            />
          )}
        </Svg>
        <View style={styles.control}>
          <ArrowRightIcon
            width={ICON_SIZE}
            height={ICON_SIZE}
            viewBox="0 0 16 16"
            fill={theme.colors.surface}
          />
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  touchTarget: {
    alignSelf: 'center',
    width: TOUCH_TARGET_SIZE,
    height: TOUCH_TARGET_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  control: {
    position: 'absolute',
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { ...StyleSheet.absoluteFillObject },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.6 },
});
