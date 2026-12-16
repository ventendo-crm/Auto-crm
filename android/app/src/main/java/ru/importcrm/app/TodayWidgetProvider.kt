package ru.importcrm.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.widget.RemoteViews
import android.widget.RemoteViewsService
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
                    publish(context, appWidgetManager, widgetId, content)
                }
            } finally {
                pending.finish()
            }
        }.start()
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        publish(context, appWidgetManager, appWidgetId, cachedContent(context))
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

            val connection = (URL("${AppConfig.BASE_URL}/api/today?days=7").openConnection() as HttpURLConnection).apply {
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
                val data = root.getJSONObject("data")
                val reminders = data.optJSONArray("reminders")
                val customs = data.optJSONArray("customs")
                val items = buildList {
                    if (reminders != null) {
                        for (index in 0 until reminders.length()) {
                            add(parseReminder(reminders.getJSONObject(index)) ?: continue)
                        }
                    }
                    if (customs != null) {
                        for (index in 0 until customs.length()) {
                            add(parseCustoms(customs.getJSONObject(index)) ?: continue)
                        }
                    }
                }.sortedWith(compareBy<ReminderLine> { it.sortAt }.thenBy { if (it.kind == "customs") 1 else 0 })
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
            val dueRaw = item.optString("dueDate")
            val due = dueLabel(dueRaw)
            return ReminderLine(
                whenLabel = due.label,
                late = due.late,
                title = title,
                meta = client,
                path = "/deals/$dealId",
                kind = "task",
                sortAt = parseIso(dueRaw)?.time ?: Long.MAX_VALUE,
            )
        }

        private fun parseCustoms(item: JSONObject): ReminderLine? {
            val dealId = item.optString("dealId")
            if (dealId.isBlank()) return null
            val date = item.optString("date")
            val due = dueLabel(date)
            val meta = listOf(item.optString("clientName"), item.optString("carLabel"))
                .filter { it.isNotBlank() }
                .joinToString(" · ")
            return ReminderLine(
                whenLabel = due.label,
                late = due.late,
                title = "Таможня",
                meta = meta,
                path = "/deals/$dealId?tab=import-process",
                kind = "customs",
                sortAt = parseIso(date)?.time ?: Long.MAX_VALUE,
            )
        }

        private fun dueLabel(iso: String): DueLabel {
            val due = parseIso(iso) ?: return DueLabel("Сегодня", false)
            val dueDay = startOfDay(Calendar.getInstance().apply { time = due })
            val today = startOfDay(Calendar.getInstance())
            val dayMs = 24L * 60L * 60L * 1000L
            val diff = ((dueDay - today) / dayMs).toInt()
            return when {
                diff < 0 -> DueLabel("Просрочено", true)
                diff == 0 -> DueLabel("Сегодня", false)
                diff == 1 -> DueLabel("Завтра", false)
                else -> DueLabel(SimpleDateFormat("d MMM", Locale("ru")).format(due), false)
            }
        }

        private fun startOfDay(calendar: Calendar): Long {
            val copy = calendar.clone() as Calendar
            copy.set(Calendar.HOUR_OF_DAY, 0)
            copy.set(Calendar.MINUTE, 0)
            copy.set(Calendar.SECOND, 0)
            copy.set(Calendar.MILLISECOND, 0)
            return copy.timeInMillis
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

        internal fun cachedReminders(context: Context): List<ReminderLine> {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CACHE_KEY, null)
            return decode(raw).orEmpty()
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
                        .put("path", item.path)
                        .put("kind", item.kind),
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
                                kind = item.optString("kind").ifBlank { "task" },
                            ),
                        )
                    }
                }
            } catch (_: Exception) {
                null
            }
        }

        private fun cachedContent(context: Context): WidgetContent {
            val cached = decode(
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CACHE_KEY, null),
            )
            return if (cached != null) WidgetContent.Reminders(cached) else WidgetContent.Reminders(emptyList())
        }

        private fun publish(
            context: Context,
            appWidgetManager: AppWidgetManager,
            widgetId: Int,
            content: WidgetContent,
        ) {
            val rendered = render(context, widgetId, content)
            appWidgetManager.updateAppWidget(widgetId, rendered.views)
            if (rendered.hasList) {
                appWidgetManager.notifyAppWidgetViewDataChanged(widgetId, R.id.widget_list)
            }
        }

        private fun widgetSize(context: Context, widgetId: Int): WidgetSize {
            val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId)
            val portrait = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
            val height = if (portrait) {
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
            } else {
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
            }
            val resolved = if (height > 0) height else 220
            return when {
                resolved < 100 -> WidgetSize.COMPACT
                resolved < 160 -> WidgetSize.MEDIUM
                else -> WidgetSize.FULL
            }
        }

        private fun render(context: Context, widgetId: Int, content: WidgetContent): RenderedWidget {
            if (widgetSize(context, widgetId) == WidgetSize.COMPACT) {
                return RenderedWidget(renderCompact(context, widgetId, content), hasList = false)
            }
            val views = RemoteViews(context.packageName, R.layout.widget_today)
            val showButton = widgetSize(context, widgetId) == WidgetSize.FULL
            views.setViewVisibility(
                R.id.widget_subtitle,
                if (showButton) android.view.View.VISIBLE else android.view.View.GONE,
            )
            views.setViewVisibility(
                R.id.widget_add,
                if (showButton) android.view.View.VISIBLE else android.view.View.GONE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, openApp(context, "/today", widgetId * 10))
            views.setOnClickPendingIntent(R.id.widget_heading, openApp(context, "/today", widgetId * 10 + 1))
            views.setOnClickPendingIntent(
                R.id.widget_add,
                openApp(context, "/kanban?new=1", widgetId * 10 + 2),
            )

            val message = (content as? WidgetContent.Message)?.text
            views.setTextViewText(
                R.id.widget_empty,
                message ?: context.getString(R.string.widget_empty),
            )
            views.setEmptyView(R.id.widget_list, R.id.widget_empty)
            val service = Intent(context, TodayWidgetService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
            }
            views.setRemoteAdapter(R.id.widget_list, service)
            val templateFlags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            val template = PendingIntent.getActivity(
                context,
                widgetId,
                Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                },
                templateFlags,
            )
            views.setPendingIntentTemplate(R.id.widget_list, template)
            return RenderedWidget(views, hasList = true)
        }

        private fun renderCompact(context: Context, widgetId: Int, content: WidgetContent): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_today_compact)
            views.setOnClickPendingIntent(R.id.widget_root, openApp(context, "/today", widgetId * 10))
            val message = (content as? WidgetContent.Message)?.text
            if (message != null) {
                views.setViewVisibility(R.id.widget_counts, android.view.View.GONE)
                views.setViewVisibility(R.id.widget_status, android.view.View.VISIBLE)
                views.setTextViewText(R.id.widget_status, message)
                return views
            }
            val items = (content as? WidgetContent.Reminders)?.items.orEmpty()
            views.setViewVisibility(R.id.widget_status, android.view.View.GONE)
            views.setViewVisibility(R.id.widget_counts, android.view.View.VISIBLE)
            views.setTextViewText(R.id.widget_overdue_count, items.count { it.late }.toString())
            views.setTextViewText(
                R.id.widget_today_count,
                items.count { !it.late && it.kind != "customs" && it.whenLabel == "Сегодня" }.toString(),
            )
            views.setTextViewText(
                R.id.widget_customs_count,
                items.count { it.kind == "customs" && !it.late }.toString(),
            )
            return views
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

private data class DueLabel(val label: String, val late: Boolean)

internal data class ReminderLine(
    val whenLabel: String,
    val late: Boolean,
    val title: String,
    val meta: String,
    val path: String,
    val kind: String = "task",
    val sortAt: Long = 0L,
)

private enum class WidgetSize {
    COMPACT,
    MEDIUM,
    FULL,
}

private data class RenderedWidget(val views: RemoteViews, val hasList: Boolean)

private sealed class WidgetContent {
    data class Reminders(val items: List<ReminderLine>) : WidgetContent()
    data class Message(val text: String) : WidgetContent()
}

private sealed class FetchResult {
    data class Ready(val items: List<ReminderLine>) : FetchResult()
    data object SignedOut : FetchResult()
    data object Failed : FetchResult()
}

class TodayWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        return Factory(applicationContext)
    }

    private class Factory(private val context: Context) : RemoteViewsFactory {
        private var items: List<ReminderLine> = emptyList()

        override fun onCreate() = Unit

        override fun onDataSetChanged() {
            items = TodayWidgetProvider.cachedReminders(context)
        }

        override fun onDestroy() {
            items = emptyList()
        }

        override fun getCount(): Int = items.size

        override fun getViewAt(position: Int): RemoteViews {
            val item = items[position]
            val views = RemoteViews(context.packageName, R.layout.widget_today_row)
            val customs = item.kind == "customs"
            views.setInt(
                R.id.widget_row,
                "setBackgroundResource",
                when {
                    item.late -> R.drawable.widget_row_late
                    customs -> R.drawable.widget_row_customs
                    else -> R.drawable.widget_row
                },
            )
            views.setTextViewText(R.id.widget_when, item.whenLabel)
            views.setTextColor(
                R.id.widget_when,
                when {
                    item.late -> 0xFFB91C1C.toInt()
                    customs -> 0xFF1D4ED8.toInt()
                    else -> 0xFF78716C.toInt()
                },
            )
            views.setTextViewText(R.id.widget_title, item.title)
            views.setTextViewText(R.id.widget_meta, item.meta)
            views.setOnClickFillInIntent(
                R.id.widget_row,
                Intent().putExtra(MainActivity.EXTRA_TARGET_URL, item.path),
            )
            return views
        }

        override fun getLoadingView(): RemoteViews? = null

        override fun getViewTypeCount(): Int = 1

        override fun getItemId(position: Int): Long = position.toLong()

        override fun hasStableIds(): Boolean = true
    }
}
