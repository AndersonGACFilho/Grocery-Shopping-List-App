import { AppInstaller } from '../../../core/updates/AppInstaller';
import { AppRelease } from '../../../core/updates/AppRelease';
import { UpdateDownloadError, UpdateFileStore } from '../../../core/updates/UpdateFileStore';

export type InstallFailureReason = 'offline' | 'download_failed' | 'checksum_mismatch' | 'install_failed';

export type InstallUpdateResult =
  /** The system installer is open; Android asks the user to confirm. */
  | { readonly status: 'installing' }
  /** The user must allow this app to install packages first. */
  | { readonly status: 'permission_required' }
  /** The APK cannot be installed from here; the release page was opened. */
  | { readonly status: 'release_page' }
  | { readonly status: 'failed'; readonly reason: InstallFailureReason };

const apkFileName = (release: AppRelease) => `yur-market-v${release.version}.apk`;

/**
 * Downloads the release APK into the private update folder, checks its
 * published SHA-256 and hands it to the system installer. The permission is
 * checked before downloading: granting it can restart the app on Android.
 */
export class DownloadAndInstallUpdateUseCase {
  constructor(private readonly installer: AppInstaller, private readonly files: UpdateFileStore) {}

  async execute(release: AppRelease, onProgress: (fraction: number) => void = () => undefined): Promise<InstallUpdateResult> {
    const apk = release.apk;
    if (!apk || !this.installer.canInstallApks) {
      await this.installer.openReleasePage(release.pageUrl);
      return { status: 'release_page' };
    }
    if (!(await this.installer.canRequestInstall())) return { status: 'permission_required' };

    const path = this.files.pathFor(apkFileName(release));
    await this.files.removeAll(path).catch(() => undefined);
    if (!(await this.isVerifiedDownload(path, apk.sha256))) {
      try {
        await this.files.download(apk.downloadUrl, path, onProgress);
      } catch (error) {
        await this.files.remove(path).catch(() => undefined);
        return { status: 'failed', reason: error instanceof UpdateDownloadError ? error.reason : 'download_failed' };
      }
      if (apk.sha256 && (await this.files.sha256(path)) !== apk.sha256) {
        await this.files.remove(path).catch(() => undefined);
        return { status: 'failed', reason: 'checksum_mismatch' };
      }
    }
    onProgress(1);
    try {
      await this.installer.install(path);
      return { status: 'installing' };
    } catch {
      return { status: 'failed', reason: 'install_failed' };
    }
  }

  /** A previous download is reused only when its checksum can be verified. */
  private async isVerifiedDownload(path: string, sha256: string | null): Promise<boolean> {
    if (!sha256 || !(await this.files.exists(path))) return false;
    return (await this.files.sha256(path).catch(() => null)) === sha256;
  }
}

export class OpenInstallPermissionSettingsUseCase {
  constructor(private readonly installer: AppInstaller) {}

  execute(): Promise<void> {
    return this.installer.openInstallPermissionSettings();
  }
}

export class OpenReleasePageUseCase {
  constructor(private readonly installer: AppInstaller) {}

  execute(release: AppRelease): Promise<void> {
    return this.installer.openReleasePage(release.pageUrl);
  }
}

/** Frees the space of downloaded APKs once they are no longer needed. */
export class DiscardDownloadedUpdatesUseCase {
  constructor(private readonly files: UpdateFileStore) {}

  execute(): Promise<void> {
    return this.files.removeAll().catch(() => undefined);
  }
}
