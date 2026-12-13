import { AppServices } from '../../../src/app/bootstrap/AppContainer';
import { AppRelease } from '../../../src/core/updates/AppRelease';
import { UpdateCheckResult } from '../../../src/modules/updates/application/CheckForUpdateUseCase';
import { InstallUpdateResult } from '../../../src/modules/updates/application/UpdateInstallUseCases';
import { formatClockTime, plainReleaseNotes } from '../../../src/modules/updates/presentation/releaseNotes';
import { useAppUpdateStore } from '../../../src/modules/updates/presentation/useAppUpdateStore';

const release: AppRelease = { version: '1.2.0', tagName: 'v1.2.0', title: 'v1.2.0', notes: '', publishedAt: null, pageUrl: 'https://page', apk: null };

function servicesWith(checks: UpdateCheckResult[], install: (onProgress: (fraction: number) => void) => Promise<InstallUpdateResult> = async () => ({ status: 'installing' })) {
  const discard = jest.fn(async () => undefined);
  const services = {
    updates: {
      canInstallApks: true,
      getInstalledVersion: { execute: async () => '1.1.0' },
      checkForUpdate: { execute: jest.fn(async () => checks.shift() ?? { status: 'up_to_date', installedVersion: '1.1.0', latestVersion: '1.1.0' }) },
      downloadAndInstall: { execute: jest.fn(async (_release: AppRelease, onProgress: (fraction: number) => void) => install(onProgress)) },
      discardDownloads: { execute: discard },
    },
  } as unknown as AppServices;
  return { services, discard };
}

describe('release notes presentation', () => {
  it('turns GitHub Markdown into plain text', () => {
    const markdown = "## What's Changed\r\n* feat: **shopping lists** by @dev in [#12](https://github.com/o/r/pull/12)\n- fix: `offline` message\n\n\n\n**Full Changelog**: v1.1.0...v1.2.0";
    expect(plainReleaseNotes(markdown)).toBe("What's Changed\n• feat: shopping lists by @dev in #12\n• fix: offline message\n\nFull Changelog: v1.1.0...v1.2.0");
  });

  it('formats the rate limit reset as local wall-clock time', () => {
    const iso = new Date(2026, 11, 5, 9, 7).toISOString();
    expect(formatClockTime(iso)).toBe('09:07');
    expect(formatClockTime('not a date')).toBeNull();
  });
});

describe('useAppUpdateStore', () => {
  beforeEach(() => useAppUpdateStore.setState({ installedVersion: null, phase: { kind: 'idle' } }));

  it('shows a manual check result and frees old downloads when up to date', async () => {
    const { services, discard } = servicesWith([{ status: 'up_to_date', installedVersion: '1.2.0', latestVersion: '1.2.0' }]);
    const pending = useAppUpdateStore.getState().check(services);
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'checking' });
    await pending;
    expect(useAppUpdateStore.getState()).toMatchObject({ installedVersion: '1.2.0', phase: { kind: 'up_to_date', latestVersion: '1.2.0' } });
    expect(discard).toHaveBeenCalled();
  });

  it('keeps a background check quiet on failure but shows an available release', async () => {
    const { services } = servicesWith([
      { status: 'failed', installedVersion: '1.1.0', reason: 'offline', retryAt: null },
      { status: 'available', installedVersion: '1.1.0', release },
    ]);
    await useAppUpdateStore.getState().check(services, { background: true });
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'idle' });
    await useAppUpdateStore.getState().check(services, { background: true });
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'available', release });
  });

  it('tracks download progress, never lets a check interrupt it and allows retrying the installer', async () => {
    let finish: (result: InstallUpdateResult) => void = () => undefined;
    let report: (fraction: number) => void = () => undefined;
    let calls = 0;
    const { services } = servicesWith(
      [{ status: 'available', installedVersion: '1.1.0', release }],
      (onProgress) => {
        calls += 1;
        if (calls > 1) return Promise.resolve({ status: 'installing' });
        report = onProgress;
        return new Promise((resolve) => {
          finish = resolve;
        });
      },
    );
    const installing = useAppUpdateStore.getState().install(services, release);
    report(0.424);
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'downloading', release, percent: 42 });
    await useAppUpdateStore.getState().check(services);
    expect(useAppUpdateStore.getState().phase.kind).toBe('downloading');
    finish({ status: 'installing' });
    await installing;
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'installing', release });

    await useAppUpdateStore.getState().install(services, release);
    expect(services.updates.downloadAndInstall.execute).toHaveBeenCalledTimes(2);
  });

  it('maps permission and failure results', async () => {
    const results: InstallUpdateResult[] = [{ status: 'permission_required' }, { status: 'failed', reason: 'checksum_mismatch' }, { status: 'release_page' }];
    const { services } = servicesWith([], async () => results.shift() ?? { status: 'installing' });
    await useAppUpdateStore.getState().install(services, release);
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'permission_required', release });
    await useAppUpdateStore.getState().install(services, release);
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'install_failed', release, reason: 'checksum_mismatch' });
    await useAppUpdateStore.getState().install(services, release);
    expect(useAppUpdateStore.getState().phase).toEqual({ kind: 'available', release });
  });
});
