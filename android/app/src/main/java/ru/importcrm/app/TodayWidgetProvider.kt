package ru.importcrm.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.webkit.CookieManager
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

class TodayWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val cookie = try {
            CookieManager.getInstance().getCookie(AppConfig.BASE_URL)
        } catch (_: Exception) {
            null
        }
        val pending = goAsync()
        Thread {
            try {
                val content = loadContent(context, cookie)
                for (widgetId in appWidgetIds) {
                    appWidgetManager.updateAppWidget(widgetId, render(context, widgetId, content))
                }
            } finally {
                pending.finish()
            }
        }.start()
    }

    companion object {
        private const val PREFS = "today_widget"
        private const val CACHE_KEY = "reminders"
        private const val LATE_COLOR = 0xFFB91C1C.toInt()
        private const val WHEN_COLOR = 0xFF78716C.toInt()

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, TodayWidgetProvider::class.java))
            if (ids.isEmpty()) return
            val intent = Intent(context, TodayWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            context.sendBroadcast(intent)
        }

        private fun loadContent(context: Context, cookie: String?): WidgetContent {
            val loaded = fetchReminders(cookie)
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            return when (loaded) {
                is FetchResult.Ready -> {
                    prefs.edit().putString(CACHE_KEY, encode(loaded.items)).apply()
                    WidgetContent.Reminders(loaded.items)
                }
                FetchResult.SignedOut -> {
                    prefs.edit().remove(CACHE_KEY).apply()
                    WidgetContent.Message(context.getString(R.string.widget_sign_in))
                }
                FetchResult.Failed -> {
                    val cached = decode(prefs.getString(CACHE_KEY, null))
                    if (cached != null) WidgetContent.Reminders(cached)
                    else WidgetContent.Message(context.getString(R.string.widget_failed))
                }
            }
        }

        private fun fetchReminders(cookie: String?): FetchResult {
            if (cookie.isNullOrBlank() || !cookie.contains("auth-token=")) {
                return FetchResult.SignedOut
            }

            val connection = (URL("${AppConfig.BASE_URL}/api/today").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cookie", cookie)
                setRequestProperty("User-Agent", "ImportCrmAndroid/1.0")
            }

            return try {
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                if (code == 401 || code == 403) return FetchResult.SignedOut
                if (code !in 200..299) return FetchResult.Failed
                val root = JSONObject(body)
                if (!root.optBoolean("success")) return FetchResult.Failed
                val reminders = root.getJSONObject("data").optJSONArray("reminders")
                    ?: return FetchResult.Ready(emptyList())
                val items = buildList {
                    val limit = minOf(2, reminders.length())
                    for (index in 0 until limit) {
                        add(parseReminder(reminders.getJSONObject(index)) ?: continue)
                    }
                }
                FetchResult.Ready(items)
            } catch (_: Exception) {
                FetchResult.Failed
            } finally {
                connection.disconnect()
            }
        }

        private fun parseReminder(item: JSONObject): ReminderLine? {
            val dealId = item.optString("dealId").ifBlank {
                item.optJSONObject("deal")?.optString("id").orEmpty()
            }
            if (dealId.isBlank()) return null
            val title = item.optString("title").ifBlank { "Напоминание" }
            val client = item.optJSONObject("deal")?.optString("clientName").orEmpty()
            val due = item.optString("dueDate")
            val overdue = isOverdue(due)
            return ReminderLine(
                whenLabel = if (overdue) "Просрочено" else "Сегодня",
                late = overdue,
                title = title,
                meta = client,
                path = "/deals/$dealId",
            )
        }

        private fun isOverdue(iso: String): Boolean {
            val due = parseIso(iso) ?: return false
            val dueDay = Calendar.getInstance().apply { time = due }
            val today = Calendar.getInstance()
            return dayKey(dueDay) < dayKey(today)
        }

        private fun parseIso(iso: String): java.util.Date? {
            if (iso.isBlank()) return null
            val patterns = listOf("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd")
            for (pattern in patterns) {
                try {
                    val format = SimpleDateFormat(pattern, Locale.US)
                    format.timeZone = TimeZone.getTimeZone("UTC")
                    return format.parse(iso)
                } catch (_: Exception) {
                    // Try the next pattern.
                }
            }
            return null
        }

        private fun dayKey(calendar: Calendar): Int {
            return calendar.get(Calendar.YEAR) * 1000 + calendar.get(Calendar.DAY_OF_YEAR)
        }

        private fun encode(items: List<ReminderLine>): String {
            val array = org.json.JSONArray()
            for (item in items) {
                array.put(
                    JSONObject()
                        .put("whenLabel", item.whenLabel)
                        .put("late", item.late)
                        .put("title", item.title)
                        .put("meta", item.meta)
                        .put("path", item.path),
                )
            }
            return array.toString()
        }

        private fun decode(raw: String?): List<ReminderLine>? {
            if (raw.isNullOrBlank()) return null
            return try {
                val array = org.json.JSONArray(raw)
                buildList {
                    for (index in 0 until array.length()) {
                        val item = array.getJSONObject(index)
                        add(
                            ReminderLine(
                                whenLabel = item.optString("whenLabel"),
                                late = item.optBoolean("late"),
                                title = item.optString("title"),
                                meta = item.optString("meta"),
                                path = item.optString("path"),
                            ),
                        )
                    }
                }
            } catch (_: Exception) {
                null
            }
        }

        private fun render(context: Context, widgetId: Int, content: WidgetContent): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_today)
            views.setOnClickPendingIntent(R.id.widget_root, openApp(context, "/today", widgetId * 10))
            views.setOnClickPendingIntent(R.id.widget_heading, openApp(context, "/today", widgetId * 10 + 1))
            views.setOnClickPendingIntent(
                R.id.widget_add,
                openApp(context, "/kanban?new=1", widgetId * 10 + 2),
            )

            val items = (content as? WidgetContent.Reminders)?.items.orEmpty()
            val message = (content as? WidgetContent.Message)?.text
            if (items.isEmpty()) {
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setTextViewText(
                    R.id.widget_empty,
                    message ?: context.getString(R.string.widget_empty),
                )
            } else {
                views.setViewVisibility(R.id.widget_empty, View.GONE)
            }
            bindRow(views, context, widgetId, 0, items.getOrNull(0))
            bindRow(views, context, widgetId, 1, items.getOrNull(1))
            return views
        }

        private fun bindRow(views: RemoteViews, context: Context, widgetId: Int, index: Int, item: ReminderLine?) {
            val row = if (index == 0) R.id.widget_row_1 else R.id.widget_row_2
            val whenId = if (index == 0) R.id.widget_when_1 else R.id.widget_when_2
            val titleId = if (index == 0) R.id.widget_title_1 else R.id.widget_title_2
            val metaId = if (index == 0) R.id.widget_meta_1 else R.id.widget_meta_2
            if (item == null) {
                views.setViewVisibility(row, View.GONE)
                return
            }
            views.setViewVisibility(row, View.VISIBLE)
            views.setInt(
                row,
                "setBackgroundResource",
                if (item.late) R.drawable.widget_row_late else R.drawable.widget_row,
            )
            views.setTextViewText(whenId, item.whenLabel)
            views.setTextColor(whenId, if (item.late) LATE_COLOR else WHEN_COLOR)
            views.setTextViewText(titleId, item.title)
            views.setTextViewText(metaId, item.meta)
            views.setOnClickPendingIntent(row, openApp(context, item.path, widgetId * 10 + 3 + index))
        }

        private fun openApp(context: Context, path: String, requestCode: Int): PendingIntent {
            val intent = Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_TARGET_URL, path)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
    }
}

private data class ReminderLine(
    val whenLabel: String,
    val late: Boolean,
    val title: String,
    val meta: String,
    val path: String,
)

private sealed class WidgetContent {
    data class Reminders(val items: List<ReminderLine>) : WidgetContent()
    data class Message(val text: String) : WidgetContent()
}

private sealed class FetchResult {
    data class Ready(val items: List<ReminderLine>) : FetchResult()
    data object SignedOut : FetchResult()
    data object Failed : FetchResult()
}
