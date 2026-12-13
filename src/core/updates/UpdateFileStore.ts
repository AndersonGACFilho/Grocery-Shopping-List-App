export type UpdateDownloadFailure = 'offline' | 'download_failed';

/** A download that did not produce the file. */
export class UpdateDownloadError extends Error {
  constructor(readonly reason: UpdateDownloadFailure) {
    super(reason);
    this.name = 'UpdateDownloadError';
  }
}

/** Where downloaded APKs are kept until the installer takes them. */
export interface UpdateFileStore {
  /** Absolute path of a file inside the private update folder. */
  pathFor(fileName: string): string;
  exists(path: string): Promise<boolean>;
  /** Downloads to `path`; `onProgress` receives a fraction between 0 and 1 when the size is known. */
  download(url: string, path: string, onProgress: (fraction: number) => void): Promise<void>;
  /** Lowercase hex SHA-256 of a file. */
  sha256(path: string): Promise<string>;
  remove(path: string): Promise<void>;
  /** Deletes every downloaded update except `keepPath`, when given. */
  removeAll(keepPath?: string): Promise<void>;
}
