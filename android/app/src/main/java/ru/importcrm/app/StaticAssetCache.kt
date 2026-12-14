package ru.importcrm.app

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

/**
 * Дисковый кэш файлов /_next/static/. Имена там с хешем сборки,
 * поэтому повторное открытие не ждёт сеть. HTML, API и данные сделок не кэшируются.
 */
class StaticAssetCache(context: Context) {
    private val dir = File(context.filesDir, "static-cache").apply { mkdirs() }
    private val locks = ConcurrentHashMap<String, Any>()

    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        if (!request.method.equals("GET", ignoreCase = true)) return null
        if (!request.requestHeaders["Range"].isNullOrEmpty()) return null

        val uri = request.url ?: return null
        if (!isCacheable(uri)) return null

        val key = cacheKey(uri)
        val lock = locks.computeIfAbsent(key) { Any() }
        val file = synchronized(lock) {
            val target = File(dir, key)
            if (!target.isFile || target.length() == 0L) {
                if (!download(uri, target)) return null
                trim()
            }
            target.setLastModified(System.currentTimeMillis())
            target
        }

        val mime = mimeFor(uri)
        val encoding = if (mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")) {
            "utf-8"
        } else {
            null
        }
        return WebResourceResponse(
            mime,
            encoding,
            200,
            "OK",
            mapOf("Cache-Control" to "public, max-age=31536000, immutable"),
            FileInputStream(file),
        )
    }

    private fun isCacheable(uri: Uri): Boolean {
        if (uri.scheme != "https") return false
        val host = uri.host ?: return false
        if (host != "importcrm.ru" && !host.endsWith(".importcrm.ru")) return false
        val path = uri.path ?: return false
        return path.startsWith("/_next/static/")
    }

    private fun download(uri: Uri, target: File): Boolean {
        val tmp = File(dir, target.name + ".tmp")
        var connection: HttpURLConnection? = null
        try {
            connection = (URL(uri.toString()).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = true
                connectTimeout = 10_000
                readTimeout = 20_000
                setRequestProperty("User-Agent", "ImportCrmAndroid/1.0")
            }
            if (connection.responseCode != 200) {
                return false
            }
            connection.inputStream.use { input ->
                tmp.outputStream().use { output -> input.copyTo(output) }
            }
            if (tmp.length() == 0L || !tmp.renameTo(target)) {
                tmp.delete()
                return false
            }
            return true
        } catch (_: Exception) {
            tmp.delete()
            return false
        } finally {
            connection?.disconnect()
        }
    }

    private fun trim() {
        val now = System.currentTimeMillis()
        val files = dir.listFiles()?.toList().orEmpty()
        for (file in files) {
            if (file.name.endsWith(".tmp") && now - file.lastModified() > 60_000) {
                file.delete()
            }
        }
        val cached = files.filter { it.isFile && !it.name.endsWith(".tmp") }
        var total = cached.sumOf { it.length() }
        if (total <= MAX_BYTES) return
        for (file in cached.sortedBy { it.lastModified() }) {
            if (total <= MAX_BYTES) break
            val length = file.length()
            if (file.delete()) total -= length
        }
    }

    private fun cacheKey(uri: Uri): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(uri.toString().toByteArray())
        return digest.joinToString("") { byte -> "%02x".format(byte) }
    }

    private fun mimeFor(uri: Uri): String {
        val path = uri.path.orEmpty().substringBefore("?")
        return when {
            path.endsWith(".js") -> "application/javascript"
            path.endsWith(".css") -> "text/css"
            path.endsWith(".json") -> "application/json"
            path.endsWith(".woff2") -> "font/woff2"
            path.endsWith(".woff") -> "font/woff"
            path.endsWith(".ttf") -> "font/ttf"
            path.endsWith(".png") -> "image/png"
            path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
            path.endsWith(".webp") -> "image/webp"
            path.endsWith(".svg") -> "image/svg+xml"
            path.endsWith(".gif") -> "image/gif"
            path.endsWith(".ico") -> "image/x-icon"
            else -> "application/octet-stream"
        }
    }

    private companion object {
        const val MAX_BYTES = 80L * 1024 * 1024
    }
}
