import RNFS from 'react-native-fs';
import { UpdateDownloadError, UpdateFileStore } from '../../core/updates/UpdateFileStore';

/** Must match `UPDATES_DIR` in AppUpdateModule.kt and `res/xml/app_update_paths.xml`. */
const UPDATES_DIR = `${RNFS.CachesDirectoryPath}/updates`;
const TIMEOUT_MS = 30000;

/** APKs live in the app's private cache, the only folder the installer provider shares. */
export class RnfsUpdateFileStore implements UpdateFileStore {
  constructor(private readonly userAgent: string) {}

  pathFor(fileName: string): string {
    return `${UPDATES_DIR}/${fileName.replace(/[^0-9A-Za-z._-]/g, '_')}`;
  }

  exists(path: string): Promise<boolean> {
    return RNFS.exists(path);
  }

  async download(url: string, path: string, onProgress: (fraction: number) => void): Promise<void> {
    await RNFS.mkdir(UPDATES_DIR);
    let result: RNFS.DownloadResult;
    try {
      result = await RNFS.downloadFile({
        fromUrl: url,
        toFile: path,
        headers: { 'User-Agent': this.userAgent },
        connectionTimeout: TIMEOUT_MS,
        readTimeout: TIMEOUT_MS,
        progressInterval: 250,
        begin: () => undefined,
        progress: ({ bytesWritten, contentLength }) => {
          if (contentLength > 0) onProgress(Math.min(1, bytesWritten / contentLength));
        },
      }).promise;
    } catch {
      throw new UpdateDownloadError('offline');
    }
    if (result.statusCode < 200 || result.statusCode >= 300) throw new UpdateDownloadError('download_failed');
  }

  async sha256(path: string): Promise<string> {
    return (await RNFS.hash(path, 'sha256')).toLowerCase();
  }

  async remove(path: string): Promise<void> {
    if (await RNFS.exists(path)) await RNFS.unlink(path);
  }

  async removeAll(keepPath?: string): Promise<void> {
    if (!(await RNFS.exists(UPDATES_DIR))) return;
    const entries = await RNFS.readDir(UPDATES_DIR);
    await Promise.all(entries.filter((entry) => entry.path !== keepPath).map((entry) => RNFS.unlink(entry.path)));
  }
}
