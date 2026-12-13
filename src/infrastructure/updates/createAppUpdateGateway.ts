import { Linking, NativeModules, Platform } from 'react-native';
import { AppUpdateGateway, AppUpdateNativeModule } from './AppUpdateGateway';

export function createAppUpdateGateway(bundleVersion: string): AppUpdateGateway {
  const native = Platform.OS === 'android' ? (NativeModules.AppUpdate as AppUpdateNativeModule | undefined) ?? null : null;
  return new AppUpdateGateway(native, bundleVersion, (url) => Linking.openURL(url));
}
