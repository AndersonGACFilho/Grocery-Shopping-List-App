import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation, { GeolocationError, GeolocationResponse } from '@react-native-community/geolocation';
import { GeoFix } from '../../core/domain/entities';
import { LocationFailureReason, LocationPermission, LocationProvider, LocationUnavailableError } from '../../core/domain/Location';

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAXIMUM_AGE_MS = 60000;
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
/** Message of the Play Services manager when the device location is off. */
const SETTINGS_FAILURE = '/settings';

/**
 * How a geolocation error ends a reading. `null` means "keep waiting": the
 * fused provider reports "location not available" before its first fix.
 */
export function classifyGeolocationError(error: Pick<GeolocationError, 'code' | 'message'>): LocationFailureReason | null {
  if (error.code === PERMISSION_DENIED) return 'permission';
  if (error.code === POSITION_UNAVAILABLE) return error.message?.includes(SETTINGS_FAILURE) ? 'disabled' : null;
  return null;
}

/**
 * The phone's own GPS/network location (works without internet). Only asked
 * while the app is in use; the app explains why before the system prompt.
 */
export class DeviceLocationProvider implements LocationProvider {
  constructor() {
    Geolocation.setRNConfiguration({ skipPermissionRequests: true, authorizationLevel: 'whenInUse', locationProvider: 'auto' });
  }

  async checkPermission(): Promise<LocationPermission> {
    if (Platform.OS !== 'android') return 'granted';
    const [fine, coarse] = await Promise.all([
      PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
      PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION),
    ]);
    return fine || coarse ? 'granted' : 'denied';
  }

  async requestPermission(): Promise<LocationPermission> {
    if (Platform.OS !== 'android') {
      return new Promise((resolve) => Geolocation.requestAuthorization(() => resolve('granted'), () => resolve('denied')));
    }
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    const values = Object.values(results);
    if (values.includes(PermissionsAndroid.RESULTS.GRANTED)) return 'granted';
    return values.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ? 'blocked' : 'denied';
  }

  /**
   * Watches until the first position or the timeout. The library's own
   * getCurrentPosition (Play Services) fails on the first transient
   * "location not available" and ignores `timeout`, so it is not used.
   */
  getCurrentPosition(options: { readonly timeoutMs?: number; readonly maximumAgeMs?: number } = {}): Promise<GeoFix> {
    return new Promise((resolve, reject) => {
      let watchId: number | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let settled = false;
      const finish = (outcome: () => void) => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        if (watchId !== null) Geolocation.clearWatch(watchId);
        outcome();
      };
      timer = setTimeout(() => finish(() => reject(new LocationUnavailableError('timeout'))), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      watchId = Geolocation.watchPosition(
        (position: GeolocationResponse) => finish(() => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          capturedAt: new Date(position.timestamp).toISOString(),
        })),
        (error: GeolocationError) => {
          const reason = classifyGeolocationError(error);
          if (reason) finish(() => reject(new LocationUnavailableError(reason)));
        },
        { enableHighAccuracy: true, maximumAge: options.maximumAgeMs ?? DEFAULT_MAXIMUM_AGE_MS, distanceFilter: 0, interval: 1000, fastestInterval: 500 },
      );
      // A position delivered synchronously settled the promise before the id was known.
      if (settled) Geolocation.clearWatch(watchId);
    });
  }
}
