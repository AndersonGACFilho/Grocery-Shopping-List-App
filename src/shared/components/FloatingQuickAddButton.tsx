import React from 'react';
import {
  Animated,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { theme } from '../theme/theme';
import { useQuickAddFabStore } from '../presentation/useQuickAddFabStore';

const BUTTON_SIZE = 58;
const EDGE_GUTTER = 12;
const TAP_SLOP = 6;

export interface FloatingQuickAddButtonProps {
  readonly onPress: () => void;
  readonly accessibilityLabel: string;
  readonly bottomClearance?: number;
}

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), Math.max(minimum, maximum));

/** Draggable quick action whose normalized position is shared across tab screens. */
export const FloatingQuickAddButton: React.FC<FloatingQuickAddButtonProps> = ({
  onPress,
  accessibilityLabel,
  bottomClearance = theme.layout.tabBarClearance,
}) => {
  const position = useQuickAddFabStore((state) => state.position);
  const setPosition = useQuickAddFabStore((state) => state.setPosition);
  const animatedPosition = React.useRef(new Animated.ValueXY()).current;
  const boundsRef = React.useRef({ width: 0, height: 0 });
  const currentRef = React.useRef({ x: 0, y: 0 });
  const dragStartRef = React.useRef({ x: 0, y: 0 });
  const onPressRef = React.useRef(onPress);
  onPressRef.current = onPress;

  const availableBounds = React.useCallback(() => ({
    maxX: Math.max(EDGE_GUTTER, boundsRef.current.width - BUTTON_SIZE - EDGE_GUTTER),
    maxY: Math.max(EDGE_GUTTER, boundsRef.current.height - BUTTON_SIZE - bottomClearance),
  }), [bottomClearance]);

  const syncFromStoredPosition = React.useCallback(() => {
    const { maxX, maxY } = availableBounds();
    const x = EDGE_GUTTER + position.xRatio * Math.max(0, maxX - EDGE_GUTTER);
    const y = EDGE_GUTTER + position.yRatio * Math.max(0, maxY - EDGE_GUTTER);
    currentRef.current = { x, y };
    animatedPosition.setValue({ x, y });
  }, [animatedPosition, availableBounds, position]);

  React.useEffect(syncFromStoredPosition, [syncFromStoredPosition]);

  const panResponder = React.useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      dragStartRef.current = currentRef.current;
    },
    onPanResponderMove: (_event, gesture) => {
      const { maxX, maxY } = availableBounds();
      const x = clamp(dragStartRef.current.x + gesture.dx, EDGE_GUTTER, maxX);
      const y = clamp(dragStartRef.current.y + gesture.dy, EDGE_GUTTER, maxY);
      currentRef.current = { x, y };
      animatedPosition.setValue({ x, y });
    },
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) <= TAP_SLOP && Math.abs(gesture.dy) <= TAP_SLOP) {
        onPressRef.current();
        return;
      }
      const { maxX, maxY } = availableBounds();
      setPosition({
        xRatio: (currentRef.current.x - EDGE_GUTTER) / Math.max(1, maxX - EDGE_GUTTER),
        yRatio: (currentRef.current.y - EDGE_GUTTER) / Math.max(1, maxY - EDGE_GUTTER),
      });
    },
    onPanResponderTerminate: () => syncFromStoredPosition(),
  }), [animatedPosition, availableBounds, setPosition, syncFromStoredPosition]);

  const handleLayout = (event: LayoutChangeEvent) => {
    boundsRef.current = event.nativeEvent.layout;
    syncFromStoredPosition();
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={handleLayout}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.button, { transform: animatedPosition.getTranslateTransform() }]}
        {...panResponder.panHandlers}
      >
        <Text style={styles.plus}>+</Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderWidth: 3,
    borderColor: theme.colors.surface,
    zIndex: 100,
    ...theme.shadows.floating,
  },
  plus: {
    color: theme.colors.surface,
    fontSize: 34,
    fontWeight: '300',
    lineHeight: 38,
  },
});
