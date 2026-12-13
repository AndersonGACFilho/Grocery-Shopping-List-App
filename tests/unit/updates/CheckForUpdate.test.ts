import { AppRelease, UpdateSourceError } from '../../../src/core/updates/AppRelease';
import { CheckForUpdateUseCase } from '../../../src/modules/updates/application/CheckForUpdateUseCase';

const release = (version: string): AppRelease => ({
  version, tagName: `v${version}`, title: `v${version}`, notes: '', publishedAt: null, pageUrl: 'https://x', apk: null,
});
const installed = (version: string) => ({ getInstalledVersion: async () => version });
const source = (result: AppRelease | Error) => ({
  getLatestRelease: jest.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  }),
});

describe('CheckForUpdateUseCase', () => {
  it('offers a newer release', async () => {
    const result = await new CheckForUpdateUseCase(source(release('1.2.0')), installed('1.1.0')).execute();
    expect(result).toMatchObject({ status: 'available', installedVersion: '1.1.0', release: { version: '1.2.0' } });
  });

  it('is up to date with the same, an older or a legacy pre-release build', async () => {
    for (const version of ['1.1.0', '1.0.9', '1.1.0-build.16']) {
      const result = await new CheckForUpdateUseCase(source(release(version)), installed('1.1.0')).execute();
      expect(result).toEqual({ status: 'up_to_date', installedVersion: '1.1.0', latestVersion: version });
    }
  });

  it('treats a repository without releases as up to date and reports other failures', async () => {
    expect(await new CheckForUpdateUseCase(source(new UpdateSourceError('no_release')), installed('1.1.0')).execute())
      .toEqual({ status: 'up_to_date', installedVersion: '1.1.0', latestVersion: '1.1.0' });
    expect(await new CheckForUpdateUseCase(source(new UpdateSourceError('rate_limited', '2026-12-05T13:00:00Z')), installed('1.1.0')).execute())
      .toEqual({ status: 'failed', installedVersion: '1.1.0', reason: 'rate_limited', retryAt: '2026-12-05T13:00:00Z' });
    expect(await new CheckForUpdateUseCase(source(new Error('boom')), installed('1.1.0')).execute())
      .toMatchObject({ status: 'failed', reason: 'unavailable' });
  });

  it('shares one lookup between concurrent checks', async () => {
    const releases = source(release('1.2.0'));
    const useCase = new CheckForUpdateUseCase(releases, installed('1.1.0'));
    await Promise.all([useCase.execute(), useCase.execute()]);
    expect(releases.getLatestRelease).toHaveBeenCalledTimes(1);
    await useCase.execute();
    expect(releases.getLatestRelease).toHaveBeenCalledTimes(2);
  });
});
