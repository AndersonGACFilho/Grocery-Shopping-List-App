package com.yurmarket.update

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

/**
 * Installs an APK downloaded by the in-app updater. Android always shows its
 * own confirmation screen: the app can only hand the file to the installer.
 */
class AppUpdateModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  /** versionName and versionCode of the installed package (set by the release build). */
  @ReactMethod
  fun getInstalledVersion(promise: Promise) {
    try {
      val info = packageInfo()
      val result = Arguments.createMap()
      result.putString("versionName", info.versionName ?: "")
      result.putDouble("versionCode", versionCodeOf(info).toDouble())
      promise.resolve(result)
    } catch (error: Exception) {
      promise.reject("E_VERSION", error)
    }
  }

  /** Whether the user allowed this app to install packages (always true before Android 8). */
  @ReactMethod
  fun canRequestPackageInstalls(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      promise.resolve(reactContext.packageManager.canRequestPackageInstalls())
    } else {
      promise.resolve(true)
    }
  }

  /** Opens "Install unknown apps" for this app. */
  @ReactMethod
  fun openInstallPermissionSettings(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(null)
      return
    }
    val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${reactContext.packageName}"))
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      reactContext.startActivity(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_SETTINGS", error)
    }
  }

  /** Hands an APK from the app's update cache folder to the system installer. */
  @ReactMethod
  fun installApk(path: String, promise: Promise) {
    val file = File(path)
    val updatesDir = File(reactContext.cacheDir, UPDATES_DIR).canonicalFile
    if (!file.isFile || file.canonicalFile.parentFile != updatesDir) {
      promise.reject("E_APK_PATH", "The APK must be a file in the update cache folder.")
      return
    }
    try {
      val uri = FileProvider.getUriForFile(reactContext, "${reactContext.packageName}$AUTHORITY_SUFFIX", file)
      val intent = Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, APK_MIME_TYPE)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_INSTALL", error)
    }
  }

  private fun packageInfo(): PackageInfo {
    val packageManager = reactContext.packageManager
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      packageManager.getPackageInfo(reactContext.packageName, PackageManager.PackageInfoFlags.of(0))
    } else {
      @Suppress("DEPRECATION")
      packageManager.getPackageInfo(reactContext.packageName, 0)
    }
  }

  private fun versionCodeOf(info: PackageInfo): Long =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.longVersionCode
    } else {
      @Suppress("DEPRECATION")
      info.versionCode.toLong()
    }

  companion object {
    const val NAME = "AppUpdate"
    /** Must match `res/xml/app_update_paths.xml` and the JS download folder. */
    const val UPDATES_DIR = "updates"
    const val AUTHORITY_SUFFIX = ".updates"
    private const val APK_MIME_TYPE = "application/vnd.android.package-archive"
  }
}
