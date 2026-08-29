import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Basket2Icon from 'react-native-bootstrap-icons/icons/basket2';
import CheckLgIcon from 'react-native-bootstrap-icons/icons/check-lg';
import ChevronLeftIcon from 'react-native-bootstrap-icons/icons/chevron-left';
import ChevronRightIcon from 'react-native-bootstrap-icons/icons/chevron-right';
import ClockHistoryIcon from 'react-native-bootstrap-icons/icons/clock-history';
import ListCheckIcon from 'react-native-bootstrap-icons/icons/list-check';
import { AppModal } from './AppModal';
import { theme } from '../theme/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

export interface UsageGuideProps {
  readonly visible: boolean;
  readonly onClose: () => void;
}

const STEP_KEYS = ['usageGuideStep1', 'usageGuideStep2', 'usageGuideStep3'] as const;
const STEP_ICONS = [ListCheckIcon, Basket2Icon, ClockHistoryIcon] as const;
const STEP_TRANSITION_DISTANCE = 32;
const EXIT_DURATION_MS = 110;
const ENTER_DURATION_MS = 170;
const SWIPE_THRESHOLD = 48;

interface GuideNavigationButtonProps {
  readonly accessibilityLabel: string;
  readonly kind: 'back' | 'next' | 'finish';
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

const GuideNavigationButton: React.FC<GuideNavigationButtonProps> = ({
  accessibilityLabel,
  kind,
  onPress,
  disabled = false,
}) => {
  const Icon = kind === 'back' ? ChevronLeftIcon : kind === 'next' ? ChevronRightIcon : CheckLgIcon;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.navigationTouchTarget,
        pressed && styles.navigationPressed,
        disabled && styles.navigationDisabled,
      ]}
    >
      <View style={[styles.navigationSurface, kind === 'back' && styles.navigationSurfaceSecondary]} pointerEvents="none">
        <Icon
          width={20}
          height={20}
          viewBox="0 0 16 16"
          fill={kind === 'back' ? theme.colors.primaryDark : theme.colors.surface}
        />
      </View>
    </Pressable>
  );
};

export const UsageGuide: React.FC<UsageGuideProps> = ({ visible, onClose }) => {
  const { t } = useTranslation('settings');
  const reduceMotion = useReduceMotion();
  const [step, setStep] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const animationRunning = useRef(false);
  const swipeStartX = useRef<number | null>(null);

  const close = useCallback(() => {
    translateX.stopAnimation();
    opacity.stopAnimation();
    translateX.setValue(0);
    opacity.setValue(1);
    animationRunning.current = false;
    setIsAnimating(false);
    setStep(0);
    onClose();
  }, [onClose, opacity, translateX]);

  useEffect(() => {
    if (!visible) {
      setStep(0);
      translateX.setValue(0);
      opacity.setValue(1);
    }
  }, [opacity, translateX, visible]);

  const moveToStep = useCallback((nextStep: number) => {
    if (nextStep < 0 || nextStep >= STEP_KEYS.length || animationRunning.current) return;

    if (reduceMotion) {
      setStep(nextStep);
      return;
    }

    const direction = nextStep > step ? 1 : -1;
    animationRunning.current = true;
    setIsAnimating(true);

    Animated.parallel([
      Animated.timing(translateX, {
        toValue: -direction * STEP_TRANSITION_DISTANCE,
        duration: EXIT_DURATION_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: EXIT_DURATION_MS,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished) {
        animationRunning.current = false;
        setIsAnimating(false);
        return;
      }

      setStep(nextStep);
      translateX.setValue(direction * STEP_TRANSITION_DISTANCE);

      Animated.parallel([
        Animated.timing(translateX, {
          toValue: 0,
          duration: ENTER_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: ENTER_DURATION_MS,
          useNativeDriver: true,
        }),
      ]).start(() => {
        animationRunning.current = false;
        setIsAnimating(false);
      });
    });
  }, [opacity, reduceMotion, step, translateX]);

  const StepIcon = STEP_ICONS[step]!;
  const isLastStep = step === STEP_KEYS.length - 1;

  return (
    <AppModal
      visible={visible}
      title={t('usageGuideTitle')}
      onClose={close}
      contentContainerStyle={styles.modal}
      headerStyle={styles.modalHeader}
      titleStyle={styles.modalTitle}
      bodyContentStyle={styles.modalBody}
      scrollEnabled={false}
    >
      <View
        onTouchStart={(event) => {
          swipeStartX.current = event.nativeEvent.pageX;
        }}
        onTouchCancel={() => {
          swipeStartX.current = null;
        }}
        onTouchEnd={(event) => {
          if (swipeStartX.current === null) return;
          const distance = event.nativeEvent.pageX - swipeStartX.current;
          swipeStartX.current = null;

          if (distance <= -SWIPE_THRESHOLD && step < STEP_KEYS.length - 1) {
            moveToStep(step + 1);
          } else if (distance >= SWIPE_THRESHOLD && step > 0) {
            moveToStep(step - 1);
          }
        }}
      >
        <Animated.View style={[styles.stepContent, { opacity, transform: [{ translateX }] }]}>
          <View style={styles.iconSurface} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <StepIcon
              width={28}
              height={28}
              viewBox="0 0 16 16"
              fill={theme.colors.primaryDark}
            />
          </View>
          <Text style={styles.body}>{t(STEP_KEYS[step]!)}</Text>
        </Animated.View>

        <View
          style={styles.pageIndicator}
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          accessibilityLabel={t('usageGuideStepProgress', {
            current: step + 1,
            total: STEP_KEYS.length,
          })}
        >
          {STEP_KEYS.map((key, index) => (
            <View
              key={key}
              style={[styles.dot, index === step && styles.dotActive]}
              importantForAccessibility="no"
            />
          ))}
        </View>

        <View style={styles.actions}>
          <View style={styles.actionSlot}>
            {step > 0 && (
              <GuideNavigationButton
                kind="back"
                accessibilityLabel={t('usageGuideBack')}
                onPress={() => moveToStep(step - 1)}
                disabled={isAnimating}
              />
            )}
          </View>
          <GuideNavigationButton
            kind={isLastStep ? 'finish' : 'next'}
            accessibilityLabel={t(isLastStep ? 'usageGuideFinish' : 'usageGuideNext')}
            onPress={() => isLastStep ? close() : moveToStep(step + 1)}
            disabled={isAnimating}
          />
        </View>
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  modal: {
    maxWidth: 420,
    maxHeight: '78%',
  },
  modalHeader: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  modalTitle: {
    fontSize: 19,
    lineHeight: 24,
  },
  modalBody: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  stepContent: {
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSurface: {
    width: 52,
    height: 52,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    maxWidth: 300,
  },
  pageIndicator: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: theme.colors.primary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: theme.spacing.xs,
  },
  actionSlot: {
    width: 48,
    height: 48,
  },
  navigationTouchTarget: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navigationSurface: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navigationSurfaceSecondary: {
    backgroundColor: theme.colors.primaryLight,
  },
  navigationPressed: { opacity: 0.72 },
  navigationDisabled: { opacity: 0.5 },
});
