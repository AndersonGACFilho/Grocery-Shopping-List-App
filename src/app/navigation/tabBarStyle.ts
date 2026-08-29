import { type ViewStyle } from 'react-native';
import { theme } from '../../shared/theme/theme';

const ROOT_TAB_BAR_HEIGHT = 68;
const ROOT_TAB_BAR_GAP = theme.spacing.sm;

export const getRootTabSceneBottomInset = (bottomInset: number) =>
  Math.max(bottomInset, ROOT_TAB_BAR_GAP) + ROOT_TAB_BAR_HEIGHT + ROOT_TAB_BAR_GAP;

export const createRootTabBarStyle = (bottomInset: number): ViewStyle => ({
  position: 'absolute',
  left: theme.spacing.md,
  right: theme.spacing.md,
  bottom: Math.max(bottomInset, theme.spacing.sm),
  backgroundColor: theme.colors.surface,
  borderTopWidth: 0,
  height: ROOT_TAB_BAR_HEIGHT,
  borderRadius: theme.radius.xl,
  paddingBottom: 6,
  paddingTop: 6,
  ...theme.shadows.floating,
});
