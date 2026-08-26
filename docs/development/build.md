# Android Build & Release Guide

## 1. Running on Android Emulator / Physical Device
```bash
npx react-native run-android
```

## 2. Generating Release APK
To build a standalone release APK for direct installation on Android devices:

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

## 3. Offline Operation Guarantee
The compiled APK runs completely offline without requiring internet access, remote backend connections, or cloud authentication.
