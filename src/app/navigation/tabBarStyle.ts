import { type ViewStyle } from 'react-native';
import { theme } from '../../shared/theme/theme';

export const rootTabBarStyle: ViewStyle = {
  backgroundColor: theme.colors.surface,
  borderTopWidth: 1,
  borderTopColor: theme.colors.border,
  height: 68,
  paddingBottom: 8,
  paddingTop: 6,
};
