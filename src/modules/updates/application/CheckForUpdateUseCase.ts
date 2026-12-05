import {
  AppRelease,
  InstalledVersionSource,
  ReleaseSource,
  UpdateFailureReason,
  UpdateSourceError,
} from '../../../core/updates/AppRelease';
import { isNewerVersion } from '../../../core/version/SemVer';

export type UpdateCheckResult =
  | { readonly status: 'up_to_date'; readonly installedVersion: string; readonly latestVersion: string }
  | { readonly status: 'available'; readonly installedVersion: string; readonly release: AppRelease }
  | {
    readonly status: 'failed';
    readonly installedVersion: string;
    readonly reason: UpdateFailureReason;
    readonly retryAt: string | null;
  };

/**
 * Compares the installed version with the latest published release. Never
 * throws: failures are part of the result. Concurrent calls share one lookup.
 */
export class CheckForUpdateUseCase {
  private running: Promise<UpdateCheckResult> | null = null;

  constructor(private readonly source: ReleaseSource, private readonly installed: InstalledVersionSource) {}

  execute(): Promise<UpdateCheckResult> {
    if (!this.running) {
      this.running = this.check().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async check(): Promise<UpdateCheckResult> {
    const installedVersion = await this.installed.getInstalledVersion();
    try {
      const release = await this.source.getLatestRelease();
      return isNewerVersion(release.version, installedVersion)
        ? { status: 'available', installedVersion, release }
        : { status: 'up_to_date', installedVersion, latestVersion: release.version };
    } catch (error) {
      if (error instanceof UpdateSourceError) {
        // No release published yet means there is nothing newer to install.
        if (error.reason === 'no_release') return { status: 'up_to_date', installedVersion, latestVersion: installedVersion };
        return { status: 'failed', installedVersion, reason: error.reason, retryAt: error.retryAt };
      }
      return { status: 'failed', installedVersion, reason: 'unavailable', retryAt: null };
    }
  }
}
