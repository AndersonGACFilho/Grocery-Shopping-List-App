import { AppRelease, ReleaseApk, ReleaseSource, UpdateSourceError } from '../../core/updates/AppRelease';
import { formatSemVer, parseSemVer } from '../../core/version/SemVer';
import { HttpFetcher, HttpJsonResponse, NetworkUnavailableError, defaultHttpFetcher, requestJson } from '../http/fetchWithTimeout';

const API = 'https://api.github.com';
const TIMEOUT_MS = 10000;
/** Assets named by the release workflow; any other `.apk` is a fallback. */
const PREFERRED_APK = /^yur-market-v.+\.apk$/i;
const SHA256_DIGEST = /^sha256:([0-9a-f]{64})$/i;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export interface GitHubRepository {
  readonly owner: string;
  readonly repo: string;
}

/**
 * Latest release of a public GitHub repository (REST, unauthenticated).
 * `releases/latest` already skips drafts and pre-releases.
 */
export class GitHubReleaseClient implements ReleaseSource {
  constructor(
    private readonly repository: GitHubRepository,
    private readonly userAgent: string,
    private readonly fetcher: HttpFetcher = defaultHttpFetcher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getLatestRelease(): Promise<AppRelease> {
    const { owner, repo } = this.repository;
    let response: HttpJsonResponse;
    try {
      response = await requestJson(this.fetcher, `${API}/repos/${owner}/${repo}/releases/latest`, {
        timeoutMs: TIMEOUT_MS,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': this.userAgent,
        },
      });
    } catch (error) {
      if (error instanceof NetworkUnavailableError) throw new UpdateSourceError('offline');
      throw error;
    }
    if (isRateLimited(response)) throw new UpdateSourceError('rate_limited', this.retryAt(response));
    if (response.status === 404) throw new UpdateSourceError('no_release');
    if (!response.ok) throw new UpdateSourceError('unavailable');
    if (response.body.kind !== 'json') throw new UpdateSourceError('invalid_response');
    const release = parseRelease(response.body.value);
    if (!release) throw new UpdateSourceError('invalid_response');
    return release;
  }

  /** `x-ratelimit-reset` is an epoch in seconds; `retry-after` a delay in seconds. */
  private retryAt(response: HttpJsonResponse): string | null {
    const reset = Number(response.header('x-ratelimit-reset'));
    if (Number.isFinite(reset) && reset > 0) return new Date(reset * 1000).toISOString();
    const delay = Number(response.header('retry-after'));
    if (Number.isFinite(delay) && delay > 0) return new Date(this.now().getTime() + delay * 1000).toISOString();
    return null;
  }
}

function isRateLimited(response: HttpJsonResponse): boolean {
  return response.status === 429 || (response.status === 403 && response.header('x-ratelimit-remaining') === '0');
}

export function parseRelease(value: unknown): AppRelease | null {
  if (!isObject(value)) return null;
  const tagName = text(value.tag_name);
  const version = tagName ? parseSemVer(tagName) : null;
  const pageUrl = text(value.html_url);
  if (!tagName || !version || !pageUrl) return null;
  return {
    version: formatSemVer({ ...version, build: [] }),
    tagName,
    title: text(value.name) || tagName,
    notes: text(value.body) ?? '',
    publishedAt: text(value.published_at),
    pageUrl,
    apk: pickApk(Array.isArray(value.assets) ? value.assets : []),
  };
}

function pickApk(assets: ReadonlyArray<unknown>): ReleaseApk | null {
  const apks = assets.flatMap((asset): ReleaseApk[] => {
    if (!isObject(asset)) return [];
    const name = text(asset.name);
    const downloadUrl = text(asset.browser_download_url);
    if (!name || !downloadUrl || !name.toLowerCase().endsWith('.apk')) return [];
    const digest = SHA256_DIGEST.exec(text(asset.digest) ?? '');
    return [{
      name,
      downloadUrl,
      sizeBytes: typeof asset.size === 'number' && asset.size > 0 ? asset.size : 0,
      sha256: digest?.[1]?.toLowerCase() ?? null,
    }];
  });
  return apks.find((apk) => PREFERRED_APK.test(apk.name)) ?? apks[0] ?? null;
}
