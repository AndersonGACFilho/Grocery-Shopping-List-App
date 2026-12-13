import packageInfo from '../../../package.json';

/** Static facts about the app shared by the composition root. */
export const APP_CONFIG = {
  version: packageInfo.version,
  /** Generic identification for online services; never carries user data. */
  userAgent: `YurMarket/${packageInfo.version}`,
  /** Public repository whose releases distribute the Android APK. */
  github: {
    owner: 'AndersonGACFilho',
    repo: 'Grocery-Shopping-List-App',
  },
} as const;
