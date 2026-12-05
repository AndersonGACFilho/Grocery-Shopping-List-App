import { UpdateSourceError } from '../../../src/core/updates/AppRelease';
import { GitHubReleaseClient, parseRelease } from '../../../src/infrastructure/updates/GitHubReleaseClient';

type FetchInit = { headers?: Record<string, string> };
const response = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  json: async () => body,
});

const DIGEST = 'A'.repeat(64);
const release = {
  tag_name: 'v1.2.0',
  name: 'Yur Market v1.2.0',
  body: '## Features\n- Shopping lists',
  published_at: '2026-12-05T12:00:00Z',
  html_url: 'https://github.com/o/r/releases/tag/v1.2.0',
  assets: [
    { name: 'notes.txt', browser_download_url: 'https://x/notes.txt', size: 10 },
    { name: 'app-release.apk', browser_download_url: 'https://x/app-release.apk', size: 100 },
    { name: 'yur-market-v1.2.0.apk', browser_download_url: 'https://x/yur.apk', size: 30_000_000, digest: `sha256:${DIGEST}` },
  ],
};

async function failure(client: GitHubReleaseClient): Promise<UpdateSourceError> {
  try {
    await client.getLatestRelease();
  } catch (error) {
    expect(error).toBeInstanceOf(UpdateSourceError);
    return error as UpdateSourceError;
  }
  throw new Error('expected a failure');
}

const clientFor = (fetcher: (url: string, init?: FetchInit) => Promise<unknown>) =>
  new GitHubReleaseClient({ owner: 'o', repo: 'r' }, 'YurMarket/1.1.0', fetcher as never, () => new Date('2026-12-05T12:00:00Z'));

describe('GitHubReleaseClient', () => {
  it('reads the latest release with a generic user agent and prefers the named APK', async () => {
    const fetcher = jest.fn(async (_url: string, _init?: FetchInit) => response(200, release));
    const result = await clientFor(fetcher).getLatestRelease();

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe('https://api.github.com/repos/o/r/releases/latest');
    expect(init?.headers).toMatchObject({ 'User-Agent': 'YurMarket/1.1.0', Accept: 'application/vnd.github+json' });
    expect(result).toEqual({
      version: '1.2.0',
      tagName: 'v1.2.0',
      title: 'Yur Market v1.2.0',
      notes: '## Features\n- Shopping lists',
      publishedAt: '2026-12-05T12:00:00Z',
      pageUrl: 'https://github.com/o/r/releases/tag/v1.2.0',
      apk: { name: 'yur-market-v1.2.0.apk', downloadUrl: 'https://x/yur.apk', sizeBytes: 30_000_000, sha256: DIGEST.toLowerCase() },
    });
  });

  it('falls back to any APK and tolerates missing digests, names and notes', () => {
    const parsed = parseRelease({ ...release, name: '', body: null, assets: [release.assets[1]] });
    expect(parsed).toMatchObject({ title: 'v1.2.0', notes: '', apk: { name: 'app-release.apk', sha256: null } });
    expect(parseRelease({ ...release, assets: [] })?.apk).toBeNull();
  });

  it('rejects releases whose tag is not a semantic version', () => {
    expect(parseRelease({ ...release, tag_name: 'latest' })).toBeNull();
    expect(parseRelease({ ...release, html_url: undefined })).toBeNull();
    expect(parseRelease([])).toBeNull();
  });

  it('classifies failures', async () => {
    expect((await failure(clientFor(async () => {
      throw new TypeError('Network request failed');
    }))).reason).toBe('offline');
    expect((await failure(clientFor(async () => response(404, { message: 'Not Found' })))).reason).toBe('no_release');
    expect((await failure(clientFor(async () => response(500, {})))).reason).toBe('unavailable');
    expect((await failure(clientFor(async () => response(403, { message: 'Forbidden' })))).reason).toBe('unavailable');
    expect((await failure(clientFor(async () => ({ ...response(200, null), json: async () => {
      throw new SyntaxError('bad json');
    } })))).reason).toBe('invalid_response');
    expect((await failure(clientFor(async () => response(200, { tag_name: 'nightly' })))).reason).toBe('invalid_response');
  });

  it('reports when a rate limit resets', async () => {
    const limited = await failure(clientFor(async () => response(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1796472000' })));
    expect(limited).toMatchObject({ reason: 'rate_limited', retryAt: new Date(1796472000 * 1000).toISOString() });
    const tooMany = await failure(clientFor(async () => response(429, {}, { 'retry-after': '60' })));
    expect(tooMany).toMatchObject({ reason: 'rate_limited', retryAt: '2026-12-05T12:01:00.000Z' });
  });
});
