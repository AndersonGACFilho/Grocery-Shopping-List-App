import { AppInstaller } from '../../../src/core/updates/AppInstaller';
import { AppRelease } from '../../../src/core/updates/AppRelease';
import { UpdateDownloadError, UpdateFileStore } from '../../../src/core/updates/UpdateFileStore';
import { DownloadAndInstallUpdateUseCase } from '../../../src/modules/updates/application/UpdateInstallUseCases';

const SHA = 'ab'.repeat(32);
const release = (overrides: Partial<AppRelease> = {}): AppRelease => ({
  version: '1.2.0', tagName: 'v1.2.0', title: 'v1.2.0', notes: '', publishedAt: null, pageUrl: 'https://page',
  apk: { name: 'yur-market-v1.2.0.apk', downloadUrl: 'https://apk', sizeBytes: 10, sha256: SHA },
  ...overrides,
});

function installer(overrides: Partial<AppInstaller> = {}): AppInstaller & { [K in keyof AppInstaller]: AppInstaller[K] } {
  return {
    canInstallApks: true,
    canRequestInstall: jest.fn(async () => true),
    openInstallPermissionSettings: jest.fn(async () => undefined),
    install: jest.fn(async () => undefined),
    openReleasePage: jest.fn(async () => undefined),
    ...overrides,
  };
}

function files(state: { existing?: boolean; hash?: string; downloadError?: Error } = {}) {
  const store = {
    pathFor: (name: string) => `/cache/updates/${name}`,
    exists: jest.fn(async () => state.existing ?? false),
    download: jest.fn(async (_url: string, _path: string, onProgress: (fraction: number) => void) => {
      if (state.downloadError) throw state.downloadError;
      onProgress(0.5);
    }),
    sha256: jest.fn(async () => state.hash ?? SHA),
    remove: jest.fn(async () => undefined),
    removeAll: jest.fn(async () => undefined),
  };
  return store satisfies UpdateFileStore;
}

describe('DownloadAndInstallUpdateUseCase', () => {
  it('downloads, verifies and opens the installer, reporting progress', async () => {
    const device = installer();
    const store = files();
    const progress: number[] = [];
    const result = await new DownloadAndInstallUpdateUseCase(device, store).execute(release(), (value) => progress.push(value));

    expect(result).toEqual({ status: 'installing' });
    expect(store.removeAll).toHaveBeenCalledWith('/cache/updates/yur-market-v1.2.0.apk');
    expect(store.download).toHaveBeenCalledWith('https://apk', '/cache/updates/yur-market-v1.2.0.apk', expect.any(Function));
    expect(progress).toEqual([0.5, 1]);
    expect(device.install).toHaveBeenCalledWith('/cache/updates/yur-market-v1.2.0.apk');
  });

  it('asks for the install permission before downloading anything', async () => {
    const store = files();
    const result = await new DownloadAndInstallUpdateUseCase(installer({ canRequestInstall: async () => false }), store).execute(release());
    expect(result).toEqual({ status: 'permission_required' });
    expect(store.download).not.toHaveBeenCalled();
  });

  it('opens the release page when the APK cannot be installed here', async () => {
    const device = installer({ canInstallApks: false });
    expect(await new DownloadAndInstallUpdateUseCase(device, files()).execute(release())).toEqual({ status: 'release_page' });
    expect(device.openReleasePage).toHaveBeenCalledWith('https://page');

    const withoutApk = installer();
    expect(await new DownloadAndInstallUpdateUseCase(withoutApk, files()).execute(release({ apk: null }))).toEqual({ status: 'release_page' });
  });

  it('reuses a verified previous download and re-downloads an unverifiable one', async () => {
    const verified = files({ existing: true });
    await new DownloadAndInstallUpdateUseCase(installer(), verified).execute(release());
    expect(verified.download).not.toHaveBeenCalled();

    const unverifiable = files({ existing: true });
    const noDigest = release({ apk: { name: 'a.apk', downloadUrl: 'https://apk', sizeBytes: 1, sha256: null } });
    await new DownloadAndInstallUpdateUseCase(installer(), unverifiable).execute(noDigest);
    expect(unverifiable.download).toHaveBeenCalled();
    expect(unverifiable.sha256).not.toHaveBeenCalled();
  });

  it('discards a file whose checksum does not match', async () => {
    const device = installer();
    const store = files({ hash: 'ff'.repeat(32) });
    expect(await new DownloadAndInstallUpdateUseCase(device, store).execute(release())).toEqual({ status: 'failed', reason: 'checksum_mismatch' });
    expect(store.remove).toHaveBeenCalledWith('/cache/updates/yur-market-v1.2.0.apk');
    expect(device.install).not.toHaveBeenCalled();
  });

  it('classifies download and installer failures', async () => {
    const offline = files({ downloadError: new UpdateDownloadError('offline') });
    expect(await new DownloadAndInstallUpdateUseCase(installer(), offline).execute(release())).toEqual({ status: 'failed', reason: 'offline' });
    expect(offline.remove).toHaveBeenCalled();
    const broken = files({ downloadError: new Error('disk full') });
    expect(await new DownloadAndInstallUpdateUseCase(installer(), broken).execute(release())).toEqual({ status: 'failed', reason: 'download_failed' });
    const refusing = installer({ install: async () => Promise.reject(new Error('no activity')) });
    expect(await new DownloadAndInstallUpdateUseCase(refusing, files()).execute(release())).toEqual({ status: 'failed', reason: 'install_failed' });
  });
});
