import { type ViewStyle } from 'react-native';
import { theme } from '../../shared/theme/theme';

export const createRootTabBarStyle = (bottomInset: number): ViewStyle => ({
  position: 'absolute',
  left: theme.spacing.md,
  right: theme.spacing.md,
  bottom: Math.max(bottomInset, theme.spacing.sm),
  backgroundColor: theme.colors.surface,
  borderTopWidth: 0,
  height: 68,
  borderRadius: theme.radius.xl,
  paddingBottom: 6,
  paddingTop: 6,
  ...theme.shadows.floating,
});
