import React, { useRef } from 'react';
import { AccessibilityActionEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { theme } from '../theme/theme';

const ACTION_WIDTH = 112;

export interface SwipeableRowProps {
  readonly children: React.ReactNode;
  /** Called after a full swipe to the left, a tap on the revealed action or the accessibility action. */
  readonly onRemove: () => void;
  /** Visible text of the revealed action and name of the accessibility action. */
  readonly removeLabel: string;
  readonly enabled?: boolean;
}

/**
 * Swipe left to remove. The same action is offered to screen readers as an
 * accessibility action, so removing never depends on the gesture. Pair it
 * with an "Undo" snackbar.
 */
export const SwipeableRow: React.FC<SwipeableRowProps> = ({ children, onRemove, removeLabel, enabled = true }) => {
  const swipeable = useRef<SwipeableMethods>(null);

  const remove = () => {
    swipeable.current?.reset();
    onRemove();
  };

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'remove') onRemove();
  };

  return (
    <ReanimatedSwipeable
      ref={swipeable}
      enabled={enabled}
      friction={1.5}
      rightThreshold={ACTION_WIDTH * 0.6}
      overshootRight={false}
      onSwipeableOpen={remove}
      renderRightActions={() => (
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={remove}
          style={styles.action}
        >
          <Text style={styles.actionText} numberOfLines={2}>{removeLabel}</Text>
        </Pressable>
      )}
    >
      <View
        accessibilityActions={enabled ? [{ name: 'remove', label: removeLabel }] : undefined}
        onAccessibilityAction={onAccessibilityAction}
      >
        {children}
      </View>
    </ReanimatedSwipeable>
  );
};

const styles = StyleSheet.create({
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
    backgroundColor: theme.colors.danger,
    borderRadius: theme.radius.md,
  },
  actionText: {
    color: theme.colors.surface,
    textAlign: 'center',
    ...theme.typography.bodyBold,
  },
});
