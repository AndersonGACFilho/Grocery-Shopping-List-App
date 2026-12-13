package com.yurmarket.update

import androidx.core.content.FileProvider

/**
 * A dedicated subclass so this provider never clashes, in the merged
 * manifest, with a FileProvider declared by a library.
 */
class AppUpdateFileProvider : FileProvider()
