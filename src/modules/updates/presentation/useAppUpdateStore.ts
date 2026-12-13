import { create } from 'zustand';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { AppRelease, UpdateFailureReason } from '../../../core/updates/AppRelease';
import { UpdateCheckResult } from '../application/CheckForUpdateUseCase';
import { InstallFailureReason } from '../application/UpdateInstallUseCases';

export type UpdatePhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'up_to_date'; readonly latestVersion: string }
  | { readonly kind: 'available'; readonly release: AppRelease }
  | { readonly kind: 'downloading'; readonly release: AppRelease; readonly percent: number }
  | { readonly kind: 'permission_required'; readonly release: AppRelease }
  | { readonly kind: 'installing'; readonly release: AppRelease }
  | { readonly kind: 'check_failed'; readonly reason: UpdateFailureReason; readonly retryAt: string | null }
  | { readonly kind: 'install_failed'; readonly release: AppRelease; readonly reason: InstallFailureReason };

interface AppUpdateState {
  installedVersion: string | null;
  phase: UpdatePhase;
  loadInstalledVersion: (services: AppServices) => Promise<void>;
  /**
   * Looks for a newer release. A background check never shows "checking" or a
   * failure, and never interrupts a download in progress.
   */
  check: (services: AppServices, options?: { readonly background?: boolean }) => Promise<UpdateCheckResult>;
  /** Shows the result of a check made elsewhere (the automatic daily check). */
  receive: (services: AppServices, result: UpdateCheckResult, options?: { readonly background?: boolean }) => void;
  install: (services: AppServices, release: AppRelease) => Promise<void>;
}

/** Only a download blocks other actions; the system installer can be cancelled and retried. */
const isBusy = (phase: UpdatePhase) => phase.kind === 'downloading';

function phaseOf(result: UpdateCheckResult): UpdatePhase {
  switch (result.status) {
    case 'up_to_date':
      return { kind: 'up_to_date', latestVersion: result.latestVersion };
    case 'available':
      return { kind: 'available', release: result.release };
    case 'failed':
      return { kind: 'check_failed', reason: result.reason, retryAt: result.retryAt };
  }
}

/** Update state shared by the Settings card and the automatic check. */
export const useAppUpdateStore = create<AppUpdateState>((set, get) => ({
  installedVersion: null,
  phase: { kind: 'idle' },

  loadInstalledVersion: async (services) => {
    const installedVersion = await services.updates.getInstalledVersion.execute().catch(() => null);
    if (installedVersion) set({ installedVersion });
  },

  check: async (services, options = {}) => {
    if (options.background !== true && !isBusy(get().phase)) set({ phase: { kind: 'checking' } });
    const result = await services.updates.checkForUpdate.execute();
    get().receive(services, result, options);
    return result;
  },

  receive: (services, result, options = {}) => {
    set({ installedVersion: result.installedVersion });
    if (result.status === 'up_to_date') void services.updates.discardDownloads.execute();
    const keepCurrent = isBusy(get().phase) || (options.background === true && result.status === 'failed');
    if (!keepCurrent) set({ phase: phaseOf(result) });
  },

  install: async (services, release) => {
    if (isBusy(get().phase)) return;
    set({ phase: { kind: 'downloading', release, percent: 0 } });
    const result = await services.updates.downloadAndInstall.execute(release, (fraction) => {
      const percent = Math.round(fraction * 100);
      const phase = get().phase;
      if (phase.kind === 'downloading' && phase.percent !== percent) set({ phase: { ...phase, percent } });
    });
    switch (result.status) {
      case 'installing':
        set({ phase: { kind: 'installing', release } });
        break;
      case 'permission_required':
        set({ phase: { kind: 'permission_required', release } });
        break;
      case 'release_page':
        set({ phase: { kind: 'available', release } });
        break;
      case 'failed':
        set({ phase: { kind: 'install_failed', release, reason: result.reason } });
        break;
    }
  },
}));
