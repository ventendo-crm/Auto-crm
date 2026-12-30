package ru.importcrm.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import java.io.File

/**
 * Галерея возвращает файл отдельной задаче. У главного экрана launchMode singleTask,
 * и на части телефонов результат выбора до него не доходит: файл отмечен, загрузка не стартует.
 * Этот экран обычный, забирает файл, копирует его к себе и отдаёт уже читаемую ссылку.
 */
class FileChooserActivity : AppCompatActivity() {
    private val picker =
        registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()) { result ->
            Thread {
                val uris = readableCopies(result.resultCode, result.data)
                runOnUiThread {
                    if (isDestroyed) return@runOnUiThread
                    finishWith(uris)
                }
            }.start()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) return
        val target = targetIntent()
        if (target == null) {
            finishWith(null)
            return
        }
        try {
            picker.launch(target)
        } catch (_: ActivityNotFoundException) {
            finishWith(null)
        }
    }

    private fun targetIntent(): Intent? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(EXTRA_TARGET, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(EXTRA_TARGET)
        }
    }

    private fun readableCopies(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != Activity.RESULT_OK) return null
        val source = ChooserResults.uris(resultCode, data) ?: return null
        val copied = source.mapIndexed { index, uri -> copyIntoCache(uri, index) ?: uri }
        return copied.toTypedArray()
    }

    private fun copyIntoCache(uri: Uri, index: Int): Uri? {
        return try {
            val mime = contentResolver.getType(uri)
            val name = displayName(uri)
            val extension = extensionFor(name, mime)
            val base = name
                ?.substringBeforeLast('.')
                ?.take(40)
                ?.replace(Regex("[^\\p{L}\\p{N}._-]"), "_")
                ?.trim('_', '.')
                ?.ifBlank { null }
                ?: "upload"
            val dir = File(cacheDir, "uploads").apply { mkdirs() }
            dir.listFiles()?.forEach { file ->
                if (file.isFile && System.currentTimeMillis() - file.lastModified() > UPLOAD_KEEP_MS) {
                    file.delete()
                }
            }
            val file = File(dir, "${System.currentTimeMillis()}-$index-$base$extension")
            contentResolver.openInputStream(uri)?.use { input ->
                file.outputStream().use { output -> input.copyTo(output) }
            } ?: return null
            if (file.length() == 0L) {
                file.delete()
                return null
            }
            FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
        } catch (_: Exception) {
            null
        }
    }

    private fun displayName(uri: Uri): String? {
        if (uri.scheme != "content") return uri.lastPathSegment
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (!cursor.moveToFirst()) return uri.lastPathSegment
                val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (index < 0) uri.lastPathSegment else cursor.getString(index)
            }
        } catch (_: Exception) {
            uri.lastPathSegment
        }
    }

    private fun extensionFor(name: String?, mime: String?): String {
        val fromName = name
            ?.substringAfterLast('.', "")
            ?.lowercase()
            ?.takeIf { name.contains('.') && it.length in 1..8 && it.all { char -> char.isLetterOrDigit() } }
        if (fromName != null) return ".$fromName"
        val fromMime = mime?.let { MimeTypeMap.getSingleton().getExtensionFromMimeType(it) }
        if (!fromMime.isNullOrBlank()) return ".$fromMime"
        return ""
    }

    private fun finishWith(uris: Array<Uri>?) {
        if (uris.isNullOrEmpty()) {
            setResult(Activity.RESULT_CANCELED)
            finish()
            return
        }
        grantToWebView(uris)
        val data = Intent().apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            this.data = uris[0]
            val clip = ClipData.newUri(contentResolver, "upload", uris[0])
            for (index in 1 until uris.size) {
                clip.addItem(contentResolver, ClipData.Item(uris[index]))
            }
            clipData = clip
        }
        setResult(Activity.RESULT_OK, data)
        finish()
    }

    private fun grantToWebView(uris: Array<Uri>) {
        val webPackage = try {
            WebView.getCurrentWebViewPackage()?.packageName
        } catch (_: Exception) {
            null
        }
        for (uri in uris) {
            try {
                grantUriPermission(packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                if (!webPackage.isNullOrBlank()) {
                    grantUriPermission(webPackage, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
            } catch (_: Exception) {
            }
        }
    }

    companion object {
        const val EXTRA_TARGET = "ru.importcrm.app.extra.FILE_CHOOSER_TARGET"
        private const val UPLOAD_KEEP_MS = 2 * 60 * 60 * 1000L
    }
}
