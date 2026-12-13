import { AppClock } from '../../core/date/AppClock';
import { SettingsRepository } from '../../core/domain/repositories/RepositoryContracts';
import { AppInstaller } from '../../core/updates/AppInstaller';
import { InstalledVersionSource, ReleaseSource } from '../../core/updates/AppRelease';
import { UpdateFileStore } from '../../core/updates/UpdateFileStore';
import {
  GetUpdatePreferencesUseCase,
  RunAutomaticUpdateCheckUseCase,
  SetAutomaticUpdateCheckUseCase,
} from '../../modules/updates/application/AutomaticUpdateCheckUseCases';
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
  readonly settings: SettingsRepository;
  readonly clock: AppClock;
}

/** In-app updates: release lookup, download, verification and installation. */
export function createUpdateServices({ releases, device, files, settings, clock }: UpdateDependencies) {
  const checkForUpdate = new CheckForUpdateUseCase(releases, device);
  return {
    /** False where the app can only open the release page (not Android). */
    canInstallApks: device.canInstallApks,
    getInstalledVersion: { execute: () => device.getInstalledVersion() },
    checkForUpdate,
    getPreferences: new GetUpdatePreferencesUseCase(settings),
    setAutomaticCheck: new SetAutomaticUpdateCheckUseCase(settings),
    runAutomaticCheck: new RunAutomaticUpdateCheckUseCase(checkForUpdate, settings, clock),
    downloadAndInstall: new DownloadAndInstallUpdateUseCase(device, files),
    openInstallPermissionSettings: new OpenInstallPermissionSettingsUseCase(device),
    openReleasePage: new OpenReleasePageUseCase(device),
    discardDownloads: new DiscardDownloadedUpdatesUseCase(files),
  };
}

export type UpdateServices = ReturnType<typeof createUpdateServices>;
