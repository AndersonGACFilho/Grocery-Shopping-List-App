/** An installable Android package attached to a release. */
export interface ReleaseApk {
  readonly name: string;
  readonly downloadUrl: string;
  readonly sizeBytes: number;
  /** Lowercase hex SHA-256 published with the asset, when available. */
  readonly sha256: string | null;
}

/** The latest published version of the app. */
export interface AppRelease {
  /** Semantic version without the tag's leading `v`. */
  readonly version: string;
  readonly tagName: string;
  readonly title: string;
  /** Release notes as published (Markdown), possibly empty. */
  readonly notes: string;
  readonly publishedAt: string | null;
  /** Web page of the release, the fallback when the APK cannot be installed here. */
  readonly pageUrl: string;
  /** Null when the release has no APK attached (yet). */
  readonly apk: ReleaseApk | null;
}

export type UpdateFailureReason =
  | 'offline'
  | 'rate_limited'
  | 'no_release'
  | 'invalid_response'
  | 'unavailable';

/** A release lookup that did not produce a release. */
export class UpdateSourceError extends Error {
  constructor(
    readonly reason: UpdateFailureReason,
    /** When a rate limit resets (ISO 8601), if the service said so. */
    readonly retryAt: string | null = null,
  ) {
    super(reason);
    this.name = 'UpdateSourceError';
  }
}

/** Where releases are published. */
export interface ReleaseSource {
  getLatestRelease(): Promise<AppRelease>;
}

/** The version of the app actually installed on the device. */
export interface InstalledVersionSource {
  getInstalledVersion(): Promise<string>;
}
