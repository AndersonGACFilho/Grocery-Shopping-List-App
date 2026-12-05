import { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { theme } from '../../shared/theme/theme';

/** Shared look of the screens pushed inside a tab. */
export const stackScreenOptions: NativeStackNavigationOptions = {
  headerShadowVisible: false,
  headerStyle: { backgroundColor: theme.colors.background },
  headerTintColor: theme.colors.textPrimary,
  headerTitleStyle: { ...theme.typography.h3 },
  contentStyle: { backgroundColor: theme.colors.background },
};
