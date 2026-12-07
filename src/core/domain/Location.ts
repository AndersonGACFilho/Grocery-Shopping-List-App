import { GeoFix } from './entities';

export type LocationPermission = 'granted' | 'denied' | 'blocked';

/** `disabled`: the device location is switched off. */
export type LocationFailureReason = 'permission' | 'disabled' | 'unavailable' | 'timeout';

export class LocationUnavailableError extends Error {
  constructor(readonly reason: LocationFailureReason) {
    super(`Location unavailable: ${reason}`);
    this.name = 'LocationUnavailableError';
  }
}

/** The device position while the app is in use (no background tracking). */
export interface LocationProvider {
  checkPermission(): Promise<LocationPermission>;
  /** Shows the system prompt when it can still be shown. */
  requestPermission(): Promise<LocationPermission>;
  getCurrentPosition(options?: { readonly timeoutMs?: number; readonly maximumAgeMs?: number }): Promise<GeoFix>;
}
