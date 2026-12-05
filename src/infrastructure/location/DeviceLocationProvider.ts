import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation, { GeolocationError, GeolocationResponse } from '@react-native-community/geolocation';
import { GeoFix } from '../../core/domain/entities';
import { LocationPermission, LocationProvider, LocationUnavailableError } from '../../core/domain/Location';

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAXIMUM_AGE_MS = 60000;
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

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

  getCurrentPosition(options: { readonly timeoutMs?: number; readonly maximumAgeMs?: number } = {}): Promise<GeoFix> {
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position: GeolocationResponse) => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          capturedAt: new Date(position.timestamp).toISOString(),
        }),
        (error: GeolocationError) => reject(new LocationUnavailableError(
          error.code === PERMISSION_DENIED ? 'permission' : error.code === TIMEOUT ? 'timeout' : 'unavailable',
        )),
        { enableHighAccuracy: true, timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS, maximumAge: options.maximumAgeMs ?? DEFAULT_MAXIMUM_AGE_MS },
      );
    });
  }
}
