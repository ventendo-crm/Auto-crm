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
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class CalendarWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val cookie = try {
            CookieManager.getInstance().getCookie(AppConfig.BASE_URL)
        } catch (_: Exception) {
            null
        }
        val pending = goAsync()
        Thread {
            try {
                val status = loadEvents(context, cookie)
                for (widgetId in appWidgetIds) {
                    publish(context, appWidgetManager, widgetId, status)
                }
            } finally {
                pending.finish()
            }
        }.start()
    }

    override fun onReceive(context: Context, intent: Intent) {
        val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        when (intent.action) {
            ACTION_PREV, ACTION_NEXT, ACTION_TODAY, ACTION_DAY -> {
                if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                    applyAction(context, widgetId, intent)
                    publish(context, AppWidgetManager.getInstance(context), widgetId, cachedStatus(context))
                }
            }
            else -> super.onReceive(context, intent)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        publish(context, appWidgetManager, appWidgetId, cachedStatus(context))
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        for (widgetId in appWidgetIds) {
            prefs.remove(monthKey(widgetId)).remove(dayKeyPref(widgetId))
        }
        prefs.apply()
    }

    companion object {
        private const val PREFS = "calendar_widget"
        private const val EVENTS_KEY = "events"
        private const val STATUS_KEY = "status"
        private const val MARKS_MIN_HEIGHT = 220
        private const val LIST_MIN_HEIGHT = 280
        const val ACTION_PREV = "ru.importcrm.app.CALENDAR_PREV"
        const val ACTION_NEXT = "ru.importcrm.app.CALENDAR_NEXT"
        const val ACTION_TODAY = "ru.importcrm.app.CALENDAR_TODAY"
        const val ACTION_DAY = "ru.importcrm.app.CALENDAR_DAY"
        private const val EXTRA_DAY = "day"

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, CalendarWidgetProvider::class.java))
            if (ids.isEmpty()) return
            val intent = Intent(context, CalendarWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            context.sendBroadcast(intent)
        }

        internal fun selectedEvents(context: Context, widgetId: Int): List<CalendarEvent> {
            val selected = selectedDay(context, widgetId)
            return cachedEvents(context).filter { it.dayKey == selected }
        }

        private fun applyAction(context: Context, widgetId: Int, intent: Intent) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            when (intent.action) {
                ACTION_PREV -> prefs.edit().putInt(monthKey(widgetId), monthOffset(context, widgetId) - 1).apply()
                ACTION_NEXT -> prefs.edit().putInt(monthKey(widgetId), monthOffset(context, widgetId) + 1).apply()
                ACTION_TODAY -> prefs.edit()
                    .putInt(monthKey(widgetId), 0)
                    .putString(dayKeyPref(widgetId), dayKey(Date()))
                    .apply()
                ACTION_DAY -> {
                    val day = intent.getStringExtra(EXTRA_DAY) ?: return
                    prefs.edit().putString(dayKeyPref(widgetId), day).apply()
                }
            }
        }

        private fun loadEvents(context: Context, cookie: String?): String? {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            return when (val loaded = fetchEvents(cookie)) {
                is CalendarFetch.Ready -> {
                    prefs.edit()
                        .putString(EVENTS_KEY, encode(loaded.events))
                        .remove(STATUS_KEY)
                        .apply()
                    null
                }
                CalendarFetch.SignedOut -> {
                    prefs.edit().remove(EVENTS_KEY).putString(STATUS_KEY, context.getString(R.string.widget_sign_in)).apply()
                    context.getString(R.string.widget_sign_in)
                }
                CalendarFetch.Failed -> {
                    if (prefs.getString(EVENTS_KEY, null) != null) {
                        prefs.edit().remove(STATUS_KEY).apply()
                        null
                    } else {
                        val message = context.getString(R.string.widget_failed)
                        prefs.edit().putString(STATUS_KEY, message).apply()
                        message
                    }
                }
            }
        }

        private fun fetchEvents(cookie: String?): CalendarFetch {
            if (cookie.isNullOrBlank() || !cookie.contains("auth-token=")) return CalendarFetch.SignedOut
            val connection = (URL("${AppConfig.BASE_URL}/api/dashboard/stats").openConnection() as HttpURLConnection).apply {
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
                if (code == 401 || code == 403) return CalendarFetch.SignedOut
                if (code !in 200..299) return CalendarFetch.Failed
                val root = JSONObject(body)
                if (!root.optBoolean("success")) return CalendarFetch.Failed
                val array = root.getJSONObject("data").optJSONArray("arrivalEvents") ?: JSONArray()
                val events = buildList {
                    for (index in 0 until array.length()) {
                        parseEvent(array.getJSONObject(index))?.let { add(it) }
                    }
                }
                CalendarFetch.Ready(events)
            } catch (_: Exception) {
                CalendarFetch.Failed
            } finally {
                connection.disconnect()
            }
        }

        private fun parseEvent(item: JSONObject): CalendarEvent? {
            val dealId = item.optString("dealId")
            val date = parseIso(item.optString("date")) ?: return null
            if (dealId.isBlank()) return null
            val kind = item.optString("kind")
            return CalendarEvent(
                dealId = dealId,
                dayKey = dayKey(date),
                kind = if (kind == "arrival") "arrival" else "customs",
                clientName = item.optString("clientName"),
                carLabel = item.optString("carLabel"),
                vin = item.optString("vin"),
                stage = item.optString("currentStage"),
            )
        }

        private fun publish(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int,
            status: String?,
        ) {
            val showList = widgetHeight(context, widgetId) >= LIST_MIN_HEIGHT
            manager.updateAppWidget(widgetId, render(context, widgetId, status))
            if (showList) {
                manager.notifyAppWidgetViewDataChanged(widgetId, R.id.calendar_list)
            }
        }

        private fun widgetHeight(context: Context, widgetId: Int): Int {
            val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId)
            val portrait = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
            val height = if (portrait) {
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
            } else {
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
            }
            return if (height > 0) height else 180
        }

        private fun render(context: Context, widgetId: Int, status: String?): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_calendar)
            val month = displayedMonth(context, widgetId)
            views.setTextViewText(R.id.calendar_month, monthTitle(month))
            views.setOnClickPendingIntent(R.id.calendar_prev, actionIntent(context, widgetId, ACTION_PREV, 1))
            views.setOnClickPendingIntent(R.id.calendar_next, actionIntent(context, widgetId, ACTION_NEXT, 2))
            views.setOnClickPendingIntent(R.id.calendar_today, actionIntent(context, widgetId, ACTION_TODAY, 3))
            views.setOnClickPendingIntent(R.id.calendar_month, openApp(context, "/dashboard", widgetId * 10 + 4))

            if (status != null) {
                views.setViewVisibility(R.id.calendar_status, android.view.View.VISIBLE)
                views.setViewVisibility(R.id.calendar_body, android.view.View.GONE)
                views.setTextViewText(R.id.calendar_status, status)
                views.setOnClickPendingIntent(R.id.calendar_root, openApp(context, "/", widgetId * 10 + 5))
                return views
            }

            views.setViewVisibility(R.id.calendar_status, android.view.View.GONE)
            views.setViewVisibility(R.id.calendar_body, android.view.View.VISIBLE)

            val height = widgetHeight(context, widgetId)
            val showMarks = height >= MARKS_MIN_HEIGHT
            val showList = height >= LIST_MIN_HEIGHT
            views.setViewVisibility(
                R.id.calendar_day_title,
                if (showList) android.view.View.VISIBLE else android.view.View.GONE,
            )
            views.setViewVisibility(
                R.id.calendar_day_panel,
                if (showList) android.view.View.VISIBLE else android.view.View.GONE,
            )

            val events = cachedEvents(context)
            val byDay = events.groupBy { it.dayKey }
            val selected = selectedDay(context, widgetId)
            val today = dayKey(Date())
            val gridStart = gridStart(month)
            val weeks = weekCount(month)
            for (week in 0 until 6) {
                views.setViewVisibility(
                    weekId(context, week),
                    if (week < weeks) android.view.View.VISIBLE else android.view.View.GONE,
                )
            }
            for (index in 0 until 42) {
                val day = (gridStart.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, index) }
                val key = dayKey(day.time)
                val inMonth = day.get(Calendar.MONTH) == month.get(Calendar.MONTH) &&
                    day.get(Calendar.YEAR) == month.get(Calendar.YEAR)
                val dayEvents = byDay[key].orEmpty()
                val customs = dayEvents.any { it.kind == "customs" }
                val arrival = dayEvents.any { it.kind == "arrival" }
                val cellId = id(context, "cal_day_$index")
                val numId = id(context, "cal_num_$index")
                val markId = id(context, "cal_mark_$index")
                views.setTextViewText(numId, day.get(Calendar.DAY_OF_MONTH).toString())
                views.setTextColor(
                    numId,
                    when {
                        key == today -> 0xFF9A3412.toInt()
                        inMonth -> 0xFF1C1917.toInt()
                        else -> 0xFFA8A29E.toInt()
                    },
                )
                val mark = when {
                    !inMonth || dayEvents.isEmpty() -> ""
                    customs && arrival -> "● ●"
                    else -> dayEvents.size.toString()
                }
                views.setTextViewText(markId, if (showMarks) mark else "")
                views.setViewVisibility(
                    markId,
                    if (showMarks) android.view.View.VISIBLE else android.view.View.GONE,
                )
                views.setTextColor(markId, if (customs) 0xFFE11D48.toInt() else 0xFF0284C7.toInt())
                views.setInt(
                    cellId,
                    "setBackgroundResource",
                    when {
                        key == selected -> R.drawable.widget_cal_day_selected
                        !inMonth -> R.drawable.widget_cal_day_out
                        customs -> R.drawable.widget_cal_day_customs
                        arrival -> R.drawable.widget_cal_day_arrival
                        else -> R.drawable.widget_cal_day
                    },
                )
                views.setOnClickPendingIntent(cellId, dayIntent(context, widgetId, key, index))
            }

            if (showList) {
                views.setTextViewText(R.id.calendar_day_title, dayTitle(selected))
                views.setTextViewText(R.id.calendar_empty, context.getString(R.string.calendar_widget_empty))
                views.setEmptyView(R.id.calendar_list, R.id.calendar_empty)
                val service = Intent(context, CalendarWidgetService::class.java).apply {
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                    data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
                }
                views.setRemoteAdapter(R.id.calendar_list, service)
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
                views.setPendingIntentTemplate(R.id.calendar_list, template)
            }
            return views
        }

        private fun actionIntent(context: Context, widgetId: Int, action: String, slot: Int): PendingIntent {
            val intent = Intent(context, CalendarWidgetProvider::class.java).apply {
                this.action = action
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            }
            return PendingIntent.getBroadcast(
                context,
                widgetId * 64 + slot,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun dayIntent(context: Context, widgetId: Int, day: String, index: Int): PendingIntent {
            val intent = Intent(context, CalendarWidgetProvider::class.java).apply {
                action = ACTION_DAY
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(EXTRA_DAY, day)
            }
            return PendingIntent.getBroadcast(
                context,
                widgetId * 64 + 10 + index,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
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

        private fun cachedStatus(context: Context): String? {
            return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(STATUS_KEY, null)
        }

        private fun cachedEvents(context: Context): List<CalendarEvent> {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(EVENTS_KEY, null) ?: return emptyList()
            return try {
                val array = JSONArray(raw)
                buildList {
                    for (index in 0 until array.length()) {
                        val item = array.getJSONObject(index)
                        add(
                            CalendarEvent(
                                dealId = item.optString("dealId"),
                                dayKey = item.optString("dayKey"),
                                kind = item.optString("kind"),
                                clientName = item.optString("clientName"),
                                carLabel = item.optString("carLabel"),
                                vin = item.optString("vin"),
                                stage = item.optString("stage"),
                            ),
                        )
                    }
                }
            } catch (_: Exception) {
                emptyList()
            }
        }

        private fun encode(events: List<CalendarEvent>): String {
            val array = JSONArray()
            for (event in events) {
                array.put(
                    JSONObject()
                        .put("dealId", event.dealId)
                        .put("dayKey", event.dayKey)
                        .put("kind", event.kind)
                        .put("clientName", event.clientName)
                        .put("carLabel", event.carLabel)
                        .put("vin", event.vin)
                        .put("stage", event.stage),
                )
            }
            return array.toString()
        }

        private fun monthOffset(context: Context, widgetId: Int): Int {
            return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(monthKey(widgetId), 0)
        }

        private fun selectedDay(context: Context, widgetId: Int): String {
            return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(dayKeyPref(widgetId), null)
                ?: dayKey(Date())
        }

        private fun displayedMonth(context: Context, widgetId: Int): Calendar {
            return Calendar.getInstance().apply {
                set(Calendar.DAY_OF_MONTH, 1)
                add(Calendar.MONTH, monthOffset(context, widgetId))
            }
        }

        private fun gridStart(month: Calendar): Calendar {
            val start = month.clone() as Calendar
            start.set(Calendar.DAY_OF_MONTH, 1)
            val weekday = start.get(Calendar.DAY_OF_WEEK)
            val shift = if (weekday == Calendar.SUNDAY) 6 else weekday - Calendar.MONDAY
            start.add(Calendar.DAY_OF_MONTH, -shift)
            return start
        }

        private fun weekCount(month: Calendar): Int {
            val cursor = gridStart(month)
            val end = month.clone() as Calendar
            end.set(Calendar.DAY_OF_MONTH, end.getActualMaximum(Calendar.DAY_OF_MONTH))
            val endWeekday = end.get(Calendar.DAY_OF_WEEK)
            val endShift = if (endWeekday == Calendar.SUNDAY) 0 else 8 - endWeekday
            end.add(Calendar.DAY_OF_MONTH, endShift)
            var days = 0
            while (!cursor.after(end) && days < 42) {
                days += 1
                cursor.add(Calendar.DAY_OF_MONTH, 1)
            }
            return (days / 7).coerceIn(4, 6)
        }

        private fun monthTitle(month: Calendar): String {
            val raw = SimpleDateFormat("LLLL yyyy", Locale("ru")).format(month.time)
            return raw.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale("ru")) else it.toString() }
        }

        private fun dayTitle(day: String): String {
            val parsed = SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(day) ?: return day
            val raw = SimpleDateFormat("EEEE, d MMMM", Locale("ru")).format(parsed)
            return raw.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale("ru")) else it.toString() }
        }

        private fun dayKey(date: Date): String {
            return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date)
        }

        private fun parseIso(iso: String): Date? {
            if (iso.isBlank()) return null
            if (iso.length == 10) {
                return try {
                    SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(iso)
                } catch (_: Exception) {
                    null
                }
            }
            val patterns = listOf("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'")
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

        private fun monthKey(widgetId: Int) = "month_$widgetId"
        private fun dayKeyPref(widgetId: Int) = "day_$widgetId"

        private fun id(context: Context, name: String): Int {
            return context.resources.getIdentifier(name, "id", context.packageName)
        }

        private fun weekId(context: Context, week: Int): Int = id(context, "cal_week_$week")
    }
}

internal data class CalendarEvent(
    val dealId: String,
    val dayKey: String,
    val kind: String,
    val clientName: String,
    val carLabel: String,
    val vin: String,
    val stage: String,
)

private sealed class CalendarFetch {
    data class Ready(val events: List<CalendarEvent>) : CalendarFetch()
    data object SignedOut : CalendarFetch()
    data object Failed : CalendarFetch()
}

class CalendarWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        return Factory(applicationContext, widgetId)
    }

    private class Factory(
        private val context: Context,
        private val widgetId: Int,
    ) : RemoteViewsFactory {
        private var items: List<CalendarEvent> = emptyList()

        override fun onCreate() = Unit

        override fun onDataSetChanged() {
            items = CalendarWidgetProvider.selectedEvents(context, widgetId)
        }

        override fun onDestroy() {
            items = emptyList()
        }

        override fun getCount(): Int = items.size

        override fun getViewAt(position: Int): RemoteViews {
            val item = items[position]
            val views = RemoteViews(context.packageName, R.layout.widget_calendar_row)
            val arrival = item.kind == "arrival"
            views.setInt(
                R.id.calendar_row,
                "setBackgroundResource",
                if (arrival) R.drawable.widget_cal_day_arrival else R.drawable.widget_cal_day_customs,
            )
            views.setTextViewText(R.id.calendar_row_title, item.clientName.ifBlank { "Сделка" })
            val kind = if (arrival) "Ожидаемое прибытие" else "Таможня"
            val stage = stageLabel(item.stage)
            views.setTextViewText(
                R.id.calendar_row_meta,
                listOf(kind, item.carLabel, item.vin, stage).filter { it.isNotBlank() }.joinToString(" · "),
            )
            views.setOnClickFillInIntent(
                R.id.calendar_row,
                Intent().putExtra(MainActivity.EXTRA_TARGET_URL, "/deals/${item.dealId}"),
            )
            return views
        }

        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount(): Int = 1
        override fun getItemId(position: Int): Long = position.toLong()
        override fun hasStableIds(): Boolean = true

        private fun stageLabel(stage: String): String {
            return when (stage) {
                "LEADS" -> "Лиды"
                "SEARCH" -> "Поиск авто"
                "INVOICE" -> "Инвойс"
                "PREPARATION" -> "Подготовка"
                "CUSTOMS" -> "Таможня"
                "TRANSPORT" -> "Транспортировка"
                "DELIVERY" -> "Получение"
                else -> ""
            }
        }
    }
}
