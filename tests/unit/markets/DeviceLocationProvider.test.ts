import { LocationUnavailableError } from '../../../src/core/domain/Location';

type Success = (position: unknown) => void;
type Failure = (error: { code: number; message: string }) => void;
type WatchOptions = { enableHighAccuracy?: boolean };

const watchers = new Map<number, { success: Success; error: Failure; options: WatchOptions }>();
let nextWatchId = 1;
const geolocation = {
  setRNConfiguration: jest.fn(),
  watchPosition: jest.fn((success: Success, error: Failure, options: WatchOptions) => {
    const id = nextWatchId;
    nextWatchId += 1;
    watchers.set(id, { success, error, options });
    return id;
  }),
  clearWatch: jest.fn((id: number) => watchers.delete(id)),
};

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, PermissionsAndroid: {} }), { virtual: true });
jest.mock('@react-native-community/geolocation', () => ({ __esModule: true, default: geolocation }));

import { classifyGeolocationError, DeviceLocationProvider } from '../../../src/infrastructure/location/DeviceLocationProvider';

const POSITION = { coords: { latitude: -30.05, longitude: -51.13, accuracy: 18 }, timestamp: Date.parse('2026-12-07T15:00:00Z') };
const NOT_AVAILABLE = { code: 2, message: 'Location not available (FusedLocationProvider/lastLocation).' };
const SETTINGS_OFF = { code: 2, message: 'Location not available (FusedLocationProvider/settings).' };
const NO_PROVIDER = { code: 2, message: 'No location provider available.' };

function current() {
  const entry = [...watchers.values()][0];
  if (!entry) throw new Error('no active watch');
  return entry;
}

async function failureOf(promise: Promise<unknown>) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(LocationUnavailableError);
  return (error as LocationUnavailableError).reason;
}

describe('classifyGeolocationError', () => {
  it('ends a reading on a denied permission or switched-off location and waits on transient errors', () => {
    expect(classifyGeolocationError({ code: 1, message: 'denied' })).toBe('permission');
    expect(classifyGeolocationError(SETTINGS_OFF)).toBe('disabled');
    expect(classifyGeolocationError(NO_PROVIDER)).toBe('disabled');
    expect(classifyGeolocationError(NOT_AVAILABLE)).toBeNull();
    expect(classifyGeolocationError({ code: 3, message: 'timeout' })).toBeNull();
  });
});

describe('DeviceLocationProvider.getCurrentPosition', () => {
  it('uses the fused provider (Wi-Fi, cell towers and GPS)', () => {
    new DeviceLocationProvider();
    expect(geolocation.setRNConfiguration).toHaveBeenCalledWith(expect.objectContaining({ locationProvider: 'playServices' }));
  });

  beforeEach(() => {
    jest.useFakeTimers();
    watchers.clear();
    geolocation.clearWatch.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('resolves with the first position and stops watching', async () => {
    const reading = new DeviceLocationProvider().getCurrentPosition();
    current().success(POSITION);
    await expect(reading).resolves.toEqual({ latitude: -30.05, longitude: -51.13, accuracyMeters: 18, capturedAt: '2026-12-07T15:00:00.000Z' });
    expect(watchers.size).toBe(0);
  });

  it('keeps waiting through the transient "location not available" before the first fix', async () => {
    const reading = new DeviceLocationProvider().getCurrentPosition({ timeoutMs: 10000 });
    current().error(NOT_AVAILABLE);
    jest.advanceTimersByTime(5000);
    current().success(POSITION);
    await expect(reading).resolves.toEqual(expect.objectContaining({ latitude: -30.05 }));
  });

  it('fails at once when the location is switched off or the permission is denied', async () => {
    const off = new DeviceLocationProvider().getCurrentPosition();
    current().error(SETTINGS_OFF);
    expect(await failureOf(off)).toBe('disabled');

    const denied = new DeviceLocationProvider().getCurrentPosition();
    current().error({ code: 1, message: 'denied' });
    expect(await failureOf(denied)).toBe('permission');
    expect(watchers.size).toBe(0);
  });

  it('also accepts a network position when no precise one came in time', async () => {
    const reading = new DeviceLocationProvider().getCurrentPosition({ timeoutMs: 10000 });
    expect(current().options.enableHighAccuracy).toBe(true);
    jest.advanceTimersByTime(6000);
    expect(watchers.size).toBe(1);
    expect(current().options.enableHighAccuracy).toBe(false);
    current().success({ ...POSITION, coords: { ...POSITION.coords, accuracy: 40 } });
    await expect(reading).resolves.toEqual(expect.objectContaining({ accuracyMeters: 40 }));
    expect(watchers.size).toBe(0);
  });

  it('times out and stops watching when no position arrives', async () => {
    const reading = new DeviceLocationProvider().getCurrentPosition({ timeoutMs: 8000 });
    current().error(NOT_AVAILABLE);
    jest.advanceTimersByTime(8000);
    expect(await failureOf(reading)).toBe('timeout');
    expect(watchers.size).toBe(0);
    expect(geolocation.clearWatch).toHaveBeenCalledTimes(2);
  });
});
