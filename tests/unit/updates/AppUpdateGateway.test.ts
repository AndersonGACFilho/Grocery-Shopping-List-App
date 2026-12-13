import { AppUpdateGateway, AppUpdateNativeModule } from '../../../src/infrastructure/updates/AppUpdateGateway';

const native = (overrides: Partial<AppUpdateNativeModule> = {}): AppUpdateNativeModule => ({
  getInstalledVersion: jest.fn(async () => ({ versionName: '1.2.0', versionCode: 1002000 })),
  canRequestPackageInstalls: jest.fn(async () => true),
  openInstallPermissionSettings: jest.fn(async () => undefined),
  installApk: jest.fn(async () => undefined),
  ...overrides,
});

describe('AppUpdateGateway', () => {
  it('reads the installed versionName injected by the release build', async () => {
    const gateway = new AppUpdateGateway(native(), '1.1.0', jest.fn());
    expect(gateway.canInstallApks).toBe(true);
    expect(await gateway.getInstalledVersion()).toBe('1.2.0');
  });

  it('falls back to the bundle version when the native answer is missing or fails', async () => {
    const empty = new AppUpdateGateway(native({ getInstalledVersion: async () => ({ versionName: '', versionCode: 0 }) }), '1.1.0', jest.fn());
    expect(await empty.getInstalledVersion()).toBe('1.1.0');
    const failing = new AppUpdateGateway(native({ getInstalledVersion: async () => Promise.reject(new Error('x')) }), '1.1.0', jest.fn());
    expect(await failing.getInstalledVersion()).toBe('1.1.0');
  });

  it('delegates installation to the native module', async () => {
    const module = native();
    const gateway = new AppUpdateGateway(module, '1.1.0', jest.fn());
    expect(await gateway.canRequestInstall()).toBe(true);
    await gateway.openInstallPermissionSettings();
    await gateway.install('/cache/updates/yur-market-v1.2.0.apk');
    expect(module.openInstallPermissionSettings).toHaveBeenCalled();
    expect(module.installApk).toHaveBeenCalledWith('/cache/updates/yur-market-v1.2.0.apk');
  });

  it('only opens the release page without the native module', async () => {
    const openUrl = jest.fn(async () => true);
    const gateway = new AppUpdateGateway(null, '1.1.0', openUrl);
    expect(gateway.canInstallApks).toBe(false);
    expect(await gateway.getInstalledVersion()).toBe('1.1.0');
    expect(await gateway.canRequestInstall()).toBe(false);
    await expect(gateway.install('/x.apk')).rejects.toThrow('not available');
    await gateway.openReleasePage('https://github.com/o/r/releases/tag/v1.2.0');
    expect(openUrl).toHaveBeenCalledWith('https://github.com/o/r/releases/tag/v1.2.0');
  });
});
