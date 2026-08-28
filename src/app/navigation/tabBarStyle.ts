import { type ViewStyle } from 'react-native';
import { theme } from '../../shared/theme/theme';

export const createRootTabBarStyle = (bottomInset: number): ViewStyle => ({
  backgroundColor: theme.colors.surface,
  borderTopWidth: 1,
  borderTopColor: theme.colors.border,
  height: 68 + bottomInset,
  paddingBottom: 8 + bottomInset,
  paddingTop: 6,
});
