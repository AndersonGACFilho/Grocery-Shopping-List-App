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
The workflow `.github/workflows/android-apk.yml` runs for every push to `master` (or manually via **workflow_dispatch**). It first completes the `lint` job, then installs dependencies, runs Jest, installs the Android SDK/NDK versions used by the project, builds `assembleRelease`, and uploads `app-release.apk` as an artifact for 14 days. Download it from **Actions → Android APK → Artifacts** in GitHub.

The workflow requires the permanent protected release keystore configured in
the repository secrets. It never generates a temporary signing key and refuses
to build a distributable release APK when the secrets are absent. See
[Android updates without data loss](android-updates.md) for the secret names,
versioning policy and the `adb install -r` verification procedure.

After the build and tests succeed on `master`, the workflow automatically creates
a GitHub Release tagged `v<package-version>-build.<run-number>` and attaches the
signed `app-release.apk`. Re-running the same workflow updates the existing asset
instead of creating a duplicate release. The job uses only the workflow's
`GITHUB_TOKEN` with `contents: write` permission.

For Metro connection errors, missing devices, or port 8081 conflicts, see [Android / ADB Troubleshooting](android-adb-troubleshooting.md).

## 6. Lint e pre-commit

`npm run lint` executa o typecheck estrito do TypeScript. O workflow `.github/workflows/android-apk.yml` usa o lint como pré-requisito do build no `master`; `.github/workflows/lint.yml` valida pull requests direcionados à `master`. O hook `.husky/pre-commit` executa o mesmo comando antes de cada commit; se houver erro, o commit é interrompido. O Husky é instalado automaticamente pelo script `prepare` durante `npm install` ou `npm ci`.
