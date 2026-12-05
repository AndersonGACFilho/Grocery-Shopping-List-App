import { AppClock } from '../../../core/date/AppClock';
import { SettingsRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { UpdateCheckResult } from './CheckForUpdateUseCase';

const KEYS = {
  enabled: 'updates.autoCheck',
  lastCheckedAt: 'updates.lastCheckedAt',
  notifiedVersion: 'updates.notifiedVersion',
} as const;

/** At most one automatic check a day. */
export const AUTOMATIC_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface UpdatePreferences {
  /** Daily automatic check; on by default, can be turned off in Settings. */
  readonly automaticCheck: boolean;
}

type Settings = Pick<SettingsRepository, 'get' | 'set'>;

interface UpdateChecker {
  execute(): Promise<UpdateCheckResult>;
}

export class GetUpdatePreferencesUseCase {
  constructor(private readonly settings: Settings) {}

  async execute(): Promise<UpdatePreferences> {
    return { automaticCheck: (await this.settings.get(KEYS.enabled)) !== 'false' };
  }
}

export class SetAutomaticUpdateCheckUseCase {
  constructor(private readonly settings: Settings) {}

  execute(enabled: boolean): Promise<void> {
    return this.settings.set(KEYS.enabled, enabled ? 'true' : 'false');
  }
}

export type AutomaticCheckOutcome =
  | { readonly ran: false }
  /** `notify` is true the first time a given version is found. */
  | { readonly ran: true; readonly result: UpdateCheckResult; readonly notify: boolean };

/**
 * The daily background check. It does nothing when turned off or when a check
 * ran in the last 24 hours. A failed attempt without a connection does not
 * count, so the next time the app is in the foreground online it tries again.
 * Each new version is announced once.
 */
export class RunAutomaticUpdateCheckUseCase {
  constructor(
    private readonly checker: UpdateChecker,
    private readonly settings: Settings,
    private readonly clock: AppClock,
  ) {}

  async execute(): Promise<AutomaticCheckOutcome> {
    if ((await this.settings.get(KEYS.enabled)) === 'false') return { ran: false };
    const now = this.clock.now();
    const lastCheckedAt = Date.parse((await this.settings.get(KEYS.lastCheckedAt)) ?? '');
    if (Number.isFinite(lastCheckedAt) && now.getTime() - lastCheckedAt < AUTOMATIC_CHECK_INTERVAL_MS) return { ran: false };

    const result = await this.checker.execute();
    if (!(result.status === 'failed' && result.reason === 'offline')) await this.settings.set(KEYS.lastCheckedAt, now.toISOString());
    if (result.status !== 'available') return { ran: true, result, notify: false };

    const notify = (await this.settings.get(KEYS.notifiedVersion)) !== result.release.version;
    if (notify) await this.settings.set(KEYS.notifiedVersion, result.release.version);
    return { ran: true, result, notify };
  }
}
