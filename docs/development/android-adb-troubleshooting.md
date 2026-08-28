# Android / ADB Troubleshooting

Use this guide when the app shows **Could not connect to development server** or when `adb devices` does not list the phone.

## 1. Start ADB and verify the device

In PowerShell, run the SDK's ADB directly if it is not on `PATH`:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb start-server
& $adb devices
```

The device should appear with status `device`:

```text
RQCX801S6WY    device
```

If it says `unauthorized`, unlock the phone and accept the **Allow USB debugging** prompt. If no device appears, enable Developer options and USB debugging, reconnect the cable, and choose **File transfer** on the phone.

Wireless debugging is supported. A paired phone can appear with an mDNS serial similar to this:

```text
adb-RQCX801S6WY-xxxx._adb-tls-connect._tcp    device
```

Use that complete serial as `<SERIAL>` in every `adb` command below. The phone and development computer must be on the same Wi-Fi network. A USB cable is not required after pairing.

## 2. Connect the device to Metro

Start Metro from the project root and keep that terminal open:

```powershell
npm start
```

In another PowerShell window, forward the default Metro port:

```powershell
& $adb -s <SERIAL> reverse tcp:8081 tcp:8081
& $adb -s <SERIAL> reverse --list
```

Confirm Metro is running:

```powershell
(Invoke-WebRequest -UseBasicParsing http://localhost:8081/status).Content
```

The response should be `packager-status:running`. Then reload the app (`R`, `R` in the Metro terminal or Reload in the dev menu).

`adb reverse` works over Wireless debugging too. It makes the phone's
`localhost:8081` reach Metro on the development computer, so leave the React
Native debug-server host setting empty (or set it to `localhost:8081`). Do not
use the computer's LAN IP while this reverse tunnel is active.

## 3. If port 8081 is already occupied

Stop the old Metro process or use another port consistently:

```powershell
npm start -- --port 8082
& $adb -s <SERIAL> reverse tcp:8082 tcp:8082
```

The phone's React Native developer setting must use the same host and port, for example `127.0.0.1:8082` when using USB reverse.

## 4. Reset a stale connection

```powershell
& $adb -s <SERIAL> reverse --remove-all
& $adb -s <SERIAL> reverse tcp:8081 tcp:8081
& $adb -s <SERIAL> shell am force-stop com.yurmarket
```

Then start Metro and reload the app again. `adb reverse` is required again after changing cables, restarting ADB, reconnecting Wireless debugging, or rebooting the phone.

## 5. Rebuild versus reload

JavaScript-only changes require Metro reload. Changes to native dependencies (for example clipboard, file sharing, AsyncStorage, or icons) require:

```powershell
npx react-native run-android
```
