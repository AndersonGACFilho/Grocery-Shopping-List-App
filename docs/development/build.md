# Android Build & Release Guide

## 1. Running on Android Emulator / Physical Device
```bash
npx react-native run-android
```

## 2. Generating Release APK
Use the release variant for a standalone APK. It embeds the JavaScript bundle and does not require Metro:

```bash
# Navigate to android folder
cd android

# Generate release APK via Gradle
./gradlew assembleRelease
```

### Output APK Location:
```text
android/app/build/outputs/apk/release/app-release.apk
```

## 3. Generating a Local Debug APK

From PowerShell on Windows:

```powershell
cd android
./gradlew.bat assembleDebug
```

The installable debug APK is generated at:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

The repository includes both `android/gradlew` (Linux/macOS and CI) and
`android/gradlew.bat` (Windows), so the same Gradle commands work locally and
in GitHub Actions.

Generated APKs and Gradle output are intentionally ignored by Git.

## 4. Offline Operation Guarantee
The compiled APK runs completely offline without requiring internet access, remote backend connections, or cloud authentication.

## 5. Continuous Integration (GitHub Actions)
The workflow `.github/workflows/android-apk.yml` runs for every push to `master` (or manually via **workflow_dispatch**). It first completes the `lint` job, then installs dependencies, runs Jest, computes the app version, installs the Android SDK/NDK versions used by the project, builds `assembleRelease` with that version, and uploads `yur-market-v<version>.apk` as an artifact for 14 days. Download it from **Actions → Android APK → Artifacts** in GitHub.

The workflow requires the permanent protected release keystore configured in
the repository secrets. It never generates a temporary signing key and refuses
to build a distributable release APK when the secrets are absent. See
[Android updates without data loss](android-updates.md) for the secret names,
versioning policy and the `adb install -r` verification procedure.

The version comes from the Conventional Commits since the last release tag
(`scripts/release/nextVersion.js`): breaking → major, `feat` → minor,
`fix`/`perf` → patch, anything else → no release. When a release is due on
`master`, the workflow creates the tag and GitHub Release `vX.Y.Z` and attaches
the signed `yur-market-vX.Y.Z.apk`, which the app's updater installs. Re-running
the workflow uploads the asset again instead of creating a duplicate release.
A manual run on `master` can force a `patch`, `minor` or `major` bump; manual
runs on other branches only build the artifact. Running builds are never
cancelled, so a release is not cut off halfway. The job uses only the workflow's
`GITHUB_TOKEN` with `contents: write` permission. See
[Release process](android-updates.md#release-process) and
[ADR 024](../adr/024-semantic-versioning-and-in-app-updates.md).

For Metro connection errors, missing devices, or port 8081 conflicts, see [Android / ADB Troubleshooting](android-adb-troubleshooting.md).

## 6. Lint e pre-commit

`npm run lint` executa o typecheck estrito do TypeScript. O workflow `.github/workflows/android-apk.yml` usa o lint como pré-requisito do build no `master`; `.github/workflows/lint.yml` valida pull requests direcionados à `master`. O hook `.husky/pre-commit` executa o mesmo comando antes de cada commit; se houver erro, o commit é interrompido. O Husky é instalado automaticamente pelo script `prepare` durante `npm install` ou `npm ci`.
