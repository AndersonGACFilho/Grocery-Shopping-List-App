# Module: In-App Updates

## 1. Purpose & Responsibilities

The app is distributed as an APK attached to GitHub Releases, outside any app store. This module lets the user keep it up to date from **Settings → Updates**. It covers:

- showing the installed version;
- checking the latest published release, on request and optionally once a day;
- showing the release notes, downloading the APK with progress, verifying its SHA-256 and handing it to the Android installer;
- guiding the user through Android's "Install unknown apps" permission;
- explaining every failure (offline, GitHub rate limit, missing APK, checksum mismatch) with an action.

Updating keeps all data: Android preserves app-private files when an APK signed with the same key is installed over the app (see [Android updates without data loss](../development/android-updates.md)).

## 2. Non-Responsibilities

- **No silent installation.** Android always shows its own confirmation screen; the app only hands the file over.
- **No background service.** Checks run only while the app is in the foreground.
- **No accounts or tokens.** The GitHub REST API is called unauthenticated.
- **Publishing releases** belongs to CI (see [Android Build Guide](../development/build.md#5-continuous-integration-github-actions) and [ADR 024](../adr/024-semantic-versioning-and-in-app-updates.md)).

## 3. Domain Concepts

- **Semantic version** (`core/version/SemVer.ts`): `MAJOR.MINOR.PATCH`, an optional pre-release and build metadata, with an optional leading `v`, compared by [SemVer 2.0.0](https://semver.org) precedence. A pre-release ranks below its release, so the legacy CI tags `v1.1.0-build.N` are never offered to a device that has 1.1.0. Build metadata is ignored.
- **`AppRelease`** (`core/updates/AppRelease.ts`): version (tag without `v`), tag, title, Markdown notes, publication date, release page and the APK, if any (`name`, `downloadUrl`, `sizeBytes`, `sha256`).
- **Ports**:
  - `ReleaseSource` gives the latest release;
  - `InstalledVersionSource` gives the version actually installed;
  - `AppInstaller` checks and opens the install permission, installs an APK or opens the release page;
  - `UpdateFileStore` downloads, hashes and removes APKs in the private update folder.

## 4. Flows

### 4.1 Checking (`CheckForUpdateUseCase`)

1. Reads the installed version: `versionName` from the native module on Android, otherwise the JS bundle version (`package.json`).
2. Asks `GET https://api.github.com/repos/<owner>/<repo>/releases/latest` (10 s timeout, `User-Agent: YurMarket/<version>`). `releases/latest` already skips drafts and pre-releases. The repository is configured in `APP_CONFIG.github`.
3. Returns one of:
   - `available` when the release is newer by SemVer precedence;
   - `up_to_date` otherwise, including when nothing has been published yet (404);
   - `failed` with a reason.

Failure reasons:

| Reason | When | Shown as |
|---|---|---|
| `offline` | no connection or timeout | "No internet connection" |
| `rate_limited` | HTTP 429, or 403 with `x-ratelimit-remaining: 0` | "Try again after HH:MM", from `x-ratelimit-reset` or `retry-after` |
| `invalid_response` | unexpected body or tag that is not a version | "Unexpected answer" |
| `unavailable` | any other HTTP error | "Not available right now" |

The check never throws, and concurrent calls share one request.

The APK asset is picked by name: `yur-market-v<version>.apk` (what CI publishes) first, any other `.apk` as a fallback. Its checksum comes from the asset's `digest` (`sha256:<hex>`) when GitHub provides it.

### 4.2 Downloading and installing (`DownloadAndInstallUpdateUseCase`)

1. **No APK, or a platform without the native module**: the release page opens in the browser instead.
2. **Install permission** (`canRequestPackageInstalls`) is checked **before** downloading, because granting it can restart the app. Without it the card explains the step and opens the system screen. The user comes back and taps "Download and install" again.
3. Older APKs in the update folder are removed. A file already downloaded for this version is reused only if its SHA-256 still matches the published one.
4. The APK is downloaded to `<cache>/updates/yur-market-v<version>.apk` with progress. A failed download is deleted.
5. When a checksum is published and the file does not match, the file is deleted and the result is `checksum_mismatch`.
6. The native module hands the file to the system installer through a `FileProvider` (`<applicationId>.updates`, folder `cache/updates/` only). It refuses any path outside that folder.

Results: `installing`, `permission_required`, `release_page` or `failed` (`offline`, `download_failed`, `checksum_mismatch`, `install_failed`).

Only the download blocks other actions. If the user cancels the system installer, "Download and install" works again and reuses the verified file. Once a check finds the installed version up to date, leftover APKs are deleted.

### 4.3 Daily automatic check (`RunAutomaticUpdateCheckUseCase`)

- **On by default**, with a switch in the Updates card. Stored in `settings` (`updates.autoCheck`).
- `useAutomaticUpdateCheck`, mounted in the root navigator, asks while the app is in the foreground: on start, on returning to the foreground and every hour. The use case runs a real check **at most once every 24 hours** (`updates.lastCheckedAt`).
- An attempt that failed for lack of connection does not count, so the next online foreground time tries again.
- A new version is announced **once** (`updates.notifiedVersion`), with a discreet snackbar "Version X is available · See" that opens Settings. Background failures are never shown.

## 5. Public API & Use Cases

Created in `createUpdateServices()` (`app/bootstrap/createUpdateServices.ts`) and exposed as `AppServices.updates`:

| Service | Use case |
|---|---|
| `getInstalledVersion` | installed version |
| `checkForUpdate` | `CheckForUpdateUseCase` |
| `downloadAndInstall` | `DownloadAndInstallUpdateUseCase` |
| `openInstallPermissionSettings` | `OpenInstallPermissionSettingsUseCase` |
| `openReleasePage` | `OpenReleasePageUseCase` |
| `discardDownloads` | `DiscardDownloadedUpdatesUseCase` |
| `getPreferences` / `setAutomaticCheck` | `GetUpdatePreferencesUseCase` / `SetAutomaticUpdateCheckUseCase` |
| `runAutomaticCheck` | `RunAutomaticUpdateCheckUseCase` |
| `canInstallApks` | whether this platform can install an APK (Android with the native module) |

Infrastructure:

- `GitHubReleaseClient` implements `ReleaseSource` over the shared `requestJson`.
- `AppUpdateGateway` implements `AppInstaller` and `InstalledVersionSource`. It wraps the `AppUpdate` native module (`android/app/src/main/java/com/yurmarket/update/`) and falls back to the release page without it.
- `RnfsUpdateFileStore` implements `UpdateFileStore` with `react-native-fs`.

## 6. Presentation

- **`UpdatesCard`** in Settings shows:
  - the installed version and "Check for updates";
  - "You have the latest version", or the new version with its date and notes (Markdown reduced to plain text, collapsible);
  - "Download and install", or "Open release page" when installing here is not possible;
  - an accessible progress bar while downloading;
  - the permission step and the localized errors;
  - the "Check automatically" switch.
- **`useAppUpdateStore`** (Zustand) holds the phase shared by the card and the automatic check: `idle`, `checking`, `up_to_date`, `available`, `downloading`, `permission_required`, `installing`, `check_failed`, `install_failed`.
- Texts live in the `updates` i18n namespace (`en` and `pt-BR`).

## 7. Privacy & Network

The check sends no personal data: only the request for the public latest release, with a generic `User-Agent: YurMarket/<version>`. The APK is downloaded from the asset URL GitHub returns. Nothing is contacted when the automatic check is off and the user does not tap "Check for updates".

## 8. Testing

- `tests/unit/SemVer.test.ts`: parsing and precedence (spec §11 example), and legacy build tags.
- `tests/unit/updates/GitHubReleaseClient.test.ts`: parsing, APK choice, digest, 404, rate limits and offline.
- `tests/unit/updates/CheckForUpdate.test.ts`: results and shared concurrent calls.
- `tests/unit/updates/DownloadAndInstallUpdate.test.ts`: permission first, checksum, reuse, cleanup and fallbacks.
- `tests/unit/updates/AppUpdateGateway.test.ts`: the native module and the fallback without it.
- `tests/unit/updates/AutomaticUpdateCheck.test.ts`: 24-hour interval, offline attempts, a single notification, the switch.
- `tests/unit/updates/UpdatePresentation.test.ts`: store phases and release notes text.
- `tests/unit/release/nextVersion.test.ts`: the CI version calculation (see [ADR 024](../adr/024-semantic-versioning-and-in-app-updates.md)).

The Kotlin module, the `FileProvider` and the installer run only on a device. Verify them with the manual procedure in [Android updates without data loss](../development/android-updates.md#in-app-update-verification).
