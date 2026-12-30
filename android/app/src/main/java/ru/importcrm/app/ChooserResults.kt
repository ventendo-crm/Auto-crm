package ru.importcrm.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build

/**
 * WebView отдаёт несколько выбранных файлов в ClipData.
 * FileChooserParams.parseResult читает только Intent.data и оставляет один файл.
 */
object ChooserResults {
    fun uris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != Activity.RESULT_OK || data == null) return null
        val found = linkedSetOf<Uri>()
        data.clipData?.let { clip ->
            for (index in 0 until clip.itemCount) {
                clip.getItemAt(index).uri?.let { found.add(it) }
            }
        }
        data.data?.let { found.add(it) }
        streamUris(data).forEach { found.add(it) }
        return if (found.isEmpty()) null else found.toTypedArray()
    }

    private fun streamUris(data: Intent): List<Uri> {
        val many = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            data.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            data.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
        }
        if (!many.isNullOrEmpty()) return many.filterNotNull()

        val one = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            data.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            data.getParcelableExtra(Intent.EXTRA_STREAM)
        }
        return listOfNotNull(one)
    }
}
