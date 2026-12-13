import { FixedClock } from '../../../src/core/date/AppClock';
import { AppRelease } from '../../../src/core/updates/AppRelease';
import {
  GetUpdatePreferencesUseCase,
  RunAutomaticUpdateCheckUseCase,
  SetAutomaticUpdateCheckUseCase,
} from '../../../src/modules/updates/application/AutomaticUpdateCheckUseCases';
import { UpdateCheckResult } from '../../../src/modules/updates/application/CheckForUpdateUseCase';

const release = (version: string): AppRelease => ({
  version, tagName: `v${version}`, title: version, notes: '', publishedAt: null, pageUrl: 'https://page', apk: null,
});
const available = (version: string): UpdateCheckResult => ({ status: 'available', installedVersion: '1.1.0', release: release(version) });

function memorySettings(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function setup(results: UpdateCheckResult[], initial: Record<string, string> = {}, now = '2026-12-05T12:00:00Z') {
  const settings = memorySettings(initial);
  const checker = { execute: jest.fn(async () => results.shift() ?? { status: 'up_to_date' as const, installedVersion: '1.1.0', latestVersion: '1.1.0' }) };
  const clock = new FixedClock(now);
  return { settings, checker, useCase: new RunAutomaticUpdateCheckUseCase(checker, settings, clock) };
}

describe('automatic update check', () => {
  it('is on by default and can be turned off', async () => {
    const settings = memorySettings();
    expect(await new GetUpdatePreferencesUseCase(settings).execute()).toEqual({ automaticCheck: true });
    await new SetAutomaticUpdateCheckUseCase(settings).execute(false);
    expect(await new GetUpdatePreferencesUseCase(settings).execute()).toEqual({ automaticCheck: false });

    const { checker, useCase } = setup([], { 'updates.autoCheck': 'false' });
    expect(await useCase.execute()).toEqual({ ran: false });
    expect(checker.execute).not.toHaveBeenCalled();
  });

  it('checks at most once a day', async () => {
    const recent = setup([], { 'updates.lastCheckedAt': '2026-12-04T13:00:00.000Z' });
    expect(await recent.useCase.execute()).toEqual({ ran: false });

    const due = setup([], { 'updates.lastCheckedAt': '2026-12-04T11:59:00.000Z' });
    expect(await due.useCase.execute()).toMatchObject({ ran: true, notify: false });
    expect(due.settings.values.get('updates.lastCheckedAt')).toBe('2026-12-05T12:00:00.000Z');
  });

  it('does not count an offline attempt, but counts other failures', async () => {
    const offline = setup([{ status: 'failed', installedVersion: '1.1.0', reason: 'offline', retryAt: null }]);
    expect(await offline.useCase.execute()).toMatchObject({ ran: true, notify: false });
    expect(offline.settings.values.has('updates.lastCheckedAt')).toBe(false);

    const limited = setup([{ status: 'failed', installedVersion: '1.1.0', reason: 'rate_limited', retryAt: null }]);
    await limited.useCase.execute();
    expect(limited.settings.values.has('updates.lastCheckedAt')).toBe(true);
  });

  it('announces each new version once', async () => {
    const first = setup([available('1.2.0')]);
    expect(await first.useCase.execute()).toMatchObject({ ran: true, notify: true });
    expect(first.settings.values.get('updates.notifiedVersion')).toBe('1.2.0');

    const again = setup([available('1.2.0')], { 'updates.notifiedVersion': '1.2.0' });
    expect(await again.useCase.execute()).toMatchObject({ ran: true, notify: false });

    const newer = setup([available('1.3.0')], { 'updates.notifiedVersion': '1.2.0' });
    expect(await newer.useCase.execute()).toMatchObject({ ran: true, notify: true });
  });
});
