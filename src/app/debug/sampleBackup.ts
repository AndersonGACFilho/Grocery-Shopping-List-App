/**
 * The sample backup (docs/samples/sample-backup-v4.json) as JSON text, or null
 * in a release build. The require sits behind `__DEV__` so the release bundler
 * drops the file: release builds never ship the sample data.
 */
export function loadSampleBackupJson(): string | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return __DEV__ ? JSON.stringify(require('../../../docs/samples/sample-backup-v4.json')) : null;
}
