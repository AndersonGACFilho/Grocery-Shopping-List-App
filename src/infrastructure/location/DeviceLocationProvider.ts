import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation, { GeolocationError, GeolocationResponse } from '@react-native-community/geolocation';
import { GeoFix } from '../../core/domain/entities';
import { LocationFailureReason, LocationPermission, LocationProvider, LocationUnavailableError } from '../../core/domain/Location';

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAXIMUM_AGE_MS = 60000;
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
/** Share of the timeout spent on a precise reading before also accepting a network position. */
const PRECISE_SHARE = 0.6;
/** Messages of both native managers when the device location is switched off. */
const LOCATION_OFF_MESSAGES = ['/settings', 'No location provider available'];

/**
 * How a geolocation error ends a reading. `null` means "keep waiting": the
 * fused provider reports "location not available" before its first fix.
 */
export function classifyGeolocationError(error: Pick<GeolocationError, 'code' | 'message'>): LocationFailureReason | null {
  if (error.code === PERMISSION_DENIED) return 'permission';
  if (error.code === POSITION_UNAVAILABLE) {
    return LOCATION_OFF_MESSAGES.some((text) => error.message?.includes(text)) ? 'disabled' : null;
  }
  return null;
}

/**
 * The phone's own GPS/network location (works without internet). Only asked
 * while the app is in use; the app explains why before the system prompt.
 */
export class DeviceLocationProvider implements LocationProvider {
  constructor() {
    // 'playServices' is the fused provider (Wi-Fi, cell towers and GPS), which finds a
    // position indoors. 'auto' keeps the plain Android manager, whose precise mode is
    // GPS only. Without Play Services the library keeps the Android manager.
    Geolocation.setRNConfiguration({ skipPermissionRequests: true, authorizationLevel: 'whenInUse', locationProvider: 'playServices' });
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
   * Watches until the first position or the timeout, precise first and then
   * also accepting a network position. The library's one-shot
   * getCurrentPosition fails on the first transient "not available" notice and,
   * with Play Services, ignores the timeout, so it is not used.
   */
  getCurrentPosition(options: { readonly timeoutMs?: number; readonly maximumAgeMs?: number } = {}): Promise<GeoFix> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maximumAge = options.maximumAgeMs ?? DEFAULT_MAXIMUM_AGE_MS;
    return new Promise((resolve, reject) => {
      let watchId: number | null = null;
      let settled = false;
      const timers: Array<ReturnType<typeof setTimeout>> = [];
      const stopWatching = () => {
        if (watchId === null) return;
        Geolocation.clearWatch(watchId);
        watchId = null;
      };
      const finish = (outcome: () => void) => {
        if (settled) return;
        settled = true;
        timers.forEach(clearTimeout);
        stopWatching();
        outcome();
      };
      const watch = (enableHighAccuracy: boolean) => {
        stopWatching();
        const id = Geolocation.watchPosition(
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
          { enableHighAccuracy, maximumAge, distanceFilter: 0, interval: 1000, fastestInterval: 500 },
        );
        // A position or failure delivered synchronously settled the reading before the id was known.
        if (settled) Geolocation.clearWatch(id);
        else watchId = id;
      };
      timers.push(setTimeout(() => finish(() => reject(new LocationUnavailableError('timeout'))), timeoutMs));
      timers.push(setTimeout(() => {
        if (!settled) watch(false);
      }, Math.round(timeoutMs * PRECISE_SHARE)));
      watch(true);
    });
  }
}
