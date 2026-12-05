import { AppInstaller } from '../../core/updates/AppInstaller';
import { InstalledVersionSource, ReleaseSource } from '../../core/updates/AppRelease';
import { UpdateFileStore } from '../../core/updates/UpdateFileStore';
import { CheckForUpdateUseCase } from '../../modules/updates/application/CheckForUpdateUseCase';
import {
  DiscardDownloadedUpdatesUseCase,
  DownloadAndInstallUpdateUseCase,
  OpenInstallPermissionSettingsUseCase,
  OpenReleasePageUseCase,
} from '../../modules/updates/application/UpdateInstallUseCases';

export interface UpdateDependencies {
  readonly releases: ReleaseSource;
  readonly device: AppInstaller & InstalledVersionSource;
  readonly files: UpdateFileStore;
}

/** In-app updates: release lookup, download, verification and installation. */
export function createUpdateServices({ releases, device, files }: UpdateDependencies) {
  return {
    /** False where the app can only open the release page (not Android). */
    canInstallApks: device.canInstallApks,
    getInstalledVersion: { execute: () => device.getInstalledVersion() },
    checkForUpdate: new CheckForUpdateUseCase(releases, device),
    downloadAndInstall: new DownloadAndInstallUpdateUseCase(device, files),
    openInstallPermissionSettings: new OpenInstallPermissionSettingsUseCase(device),
    openReleasePage: new OpenReleasePageUseCase(device),
    discardDownloads: new DiscardDownloadedUpdatesUseCase(files),
  };
}

export type UpdateServices = ReturnType<typeof createUpdateServices>;
