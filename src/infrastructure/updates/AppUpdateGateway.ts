import { AppInstaller } from '../../core/updates/AppInstaller';
import { InstalledVersionSource } from '../../core/updates/AppRelease';

/** The `AppUpdate` native module (android/.../update/AppUpdateModule.kt). */
export interface AppUpdateNativeModule {
  getInstalledVersion(): Promise<{ readonly versionName: string; readonly versionCode: number }>;
  canRequestPackageInstalls(): Promise<boolean>;
  openInstallPermissionSettings(): Promise<void>;
  installApk(path: string): Promise<void>;
}

/**
 * Installed version and APK installation through the native module. Without
 * it (iOS, tests, an old build) the version comes from the JS bundle and the
 * release page is opened instead of installing.
 */
export class AppUpdateGateway implements AppInstaller, InstalledVersionSource {
  readonly canInstallApks: boolean;

  constructor(
    private readonly native: AppUpdateNativeModule | null,
    private readonly bundleVersion: string,
    private readonly openUrl: (url: string) => Promise<unknown>,
  ) {
    this.canInstallApks = native !== null;
  }

  async getInstalledVersion(): Promise<string> {
    if (!this.native) return this.bundleVersion;
    const installed = await this.native.getInstalledVersion().catch(() => null);
    return installed?.versionName || this.bundleVersion;
  }

  async canRequestInstall(): Promise<boolean> {
    return this.native ? this.native.canRequestPackageInstalls() : false;
  }

  async openInstallPermissionSettings(): Promise<void> {
    await this.native?.openInstallPermissionSettings();
  }

  async install(apkPath: string): Promise<void> {
    if (!this.native) throw new Error('APK installation is not available on this platform.');
    await this.native.installApk(apkPath);
  }

  async openReleasePage(url: string): Promise<void> {
    await this.openUrl(url);
  }
}
