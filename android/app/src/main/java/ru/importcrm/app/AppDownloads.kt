package ru.importcrm.app

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import java.io.File
import java.net.URLDecoder

/**
 * WebView сам файлы не сохраняет. Кладём их в системные «Загрузки» через DownloadManager:
 * отдельное разрешение на файлы для этого не нужно и в настройках приложения не появляется.
 */
object AppDownloads {
    fun shouldHandle(uri: Uri): Boolean {
        if (!isFirstParty(uri)) return false
        return uri.getQueryParameter("download") != null
    }

    fun isFirstParty(uri: Uri): Boolean {
        if (uri.scheme != "https") return false
        val host = uri.host ?: return false
        return host == "importcrm.ru" || host.endsWith(".importcrm.ru")
    }

    fun enqueue(
        context: Context,
        url: String,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?,
    ): Long? {
        val uri = Uri.parse(url)
        if (!isFirstParty(uri)) return null
        val manager = context.getSystemService(DownloadManager::class.java) ?: return null
        val fileName = fileName(contentDisposition, url, mimeType)
        val cookie = CookieManager.getInstance().getCookie(url)
        val request = DownloadManager.Request(uri).apply {
            setTitle(fileName)
            setDescription("Import CRM")
            mimeType?.takeIf { it.isNotBlank() }?.let { setMimeType(it) }
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            setAllowedOverMetered(true)
            setAllowedOverRoaming(true)
            if (!userAgent.isNullOrBlank()) addRequestHeader("User-Agent", userAgent)
            if (!cookie.isNullOrBlank()) addRequestHeader("Cookie", cookie)
        }
        return try {
            manager.enqueue(request)
        } catch (_: SecurityException) {
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            try {
                manager.enqueue(request)
            } catch (_: Exception) {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun saveDataUrl(context: Context, dataUrl: String, contentDisposition: String?): Boolean {
        val comma = dataUrl.indexOf(',')
        if (!dataUrl.startsWith("data:") || comma < 0) return false
        val meta = dataUrl.substring(5, comma)
        val payload = dataUrl.substring(comma + 1)
        val mime = meta.substringBefore(';').ifBlank { "application/octet-stream" }
        val bytes = if (meta.contains(";base64", ignoreCase = true)) {
            try {
                Base64.decode(payload, Base64.DEFAULT)
            } catch (_: IllegalArgumentException) {
                return false
            }
        } else {
            return false
        }
        if (bytes.isEmpty() || bytes.size > MAX_DATA_BYTES) return false
        val name = fileName(contentDisposition, "file", mime)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveToDownloads(context, name, mime, bytes)
        } else {
            saveToAppDownloads(context, name, bytes)
        }
    }

    fun blobScript(url: String): String {
        val quoted = JSONString.quote(url)
        return """
            (function() {
              fetch($quoted).then(function(response) { return response.blob(); }).then(function(blob) {
                var reader = new FileReader();
                reader.onloadend = function() {
                  if (window.ImportCrmAndroid && reader.result) {
                    window.ImportCrmAndroid.saveDataDownload(String(reader.result));
                  }
                };
                reader.readAsDataURL(blob);
              }).catch(function() {});
            })();
        """.trimIndent()
    }

    private fun saveToDownloads(context: Context, name: String, mime: String, bytes: ByteArray): Boolean {
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, mime)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
        return try {
            resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return false
            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            true
        } catch (_: Exception) {
            resolver.delete(uri, null, null)
            false
        }
    }

    private fun saveToAppDownloads(context: Context, name: String, bytes: ByteArray): Boolean {
        return try {
            val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.cacheDir
            dir.mkdirs()
            File(dir, name).writeBytes(bytes)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun fileName(contentDisposition: String?, url: String, mimeType: String?): String {
        val fromHeader = dispositionName(contentDisposition)
        val fromUrl = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val raw = fromHeader ?: fromUrl
        val cleaned = raw
            .substringAfterLast('/')
            .substringAfterLast('\\')
            .replace(Regex("[\\\\/:*?\"<>|]"), "_")
            .trim()
            .take(120)
            .ifBlank { "importcrm" }
        if (cleaned.contains('.')) return cleaned
        val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType ?: "") ?: "bin"
        return "$cleaned.$ext"
    }

    private fun dispositionName(header: String?): String? {
        if (header.isNullOrBlank()) return null
        val star = Regex("filename\\*=(?:UTF-8'')?([^;]+)", RegexOption.IGNORE_CASE).find(header)
        if (star != null) {
            val decoded = try {
                URLDecoder.decode(star.groupValues[1].trim().trim('"'), "UTF-8")
            } catch (_: Exception) {
                null
            }
            if (!decoded.isNullOrBlank()) return decoded
        }
        val plain = Regex("filename=\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(header)
        return plain?.groupValues?.get(1)?.trim()?.takeIf { it.isNotEmpty() && it != "_" && it != "file" }
    }

    private object JSONString {
        fun quote(value: String): String {
            val out = StringBuilder(value.length + 2)
            out.append('"')
            for (char in value) {
                when (char) {
                    '\\', '"' -> out.append('\\').append(char)
                    '\n' -> out.append("\\n")
                    '\r' -> out.append("\\r")
                    else -> out.append(char)
                }
            }
            out.append('"')
            return out.toString()
        }
    }

    private const val MAX_DATA_BYTES = 25 * 1024 * 1024
}
