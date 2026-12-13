/** Hands a downloaded APK to the operating system. */
export interface AppInstaller {
  /** False where the app cannot install APKs itself (not Android, or no native module). */
  readonly canInstallApks: boolean;
  /** Whether the user allowed this app to install packages. */
  canRequestInstall(): Promise<boolean>;
  /** Opens the system screen where that permission is granted. */
  openInstallPermissionSettings(): Promise<void>;
  /** Starts the system installer; Android always asks the user to confirm. */
  install(apkPath: string): Promise<void>;
  /** The fallback: the release page in the browser. */
  openReleasePage(url: string): Promise<void>;
}
