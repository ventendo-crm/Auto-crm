package ru.importcrm.app

import android.content.Context
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.ViewParent
import android.webkit.WebView
import kotlin.math.abs

class NestedScrollWebView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : WebView(context, attrs) {

    var allowPullToRefresh: () -> Boolean = { false }

    private var downX = 0f
    private var downY = 0f
    private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.x
                downY = event.y
                if (!allowPullToRefresh()) {
                    disallowParents()
                }
            }

            MotionEvent.ACTION_MOVE -> {
                val deltaX = abs(event.x - downX)
                val deltaY = event.y - downY
                val pullingDown = deltaY > touchSlop && deltaY > abs(event.x - downX)
                if (!allowPullToRefresh() || !pullingDown) {
                    disallowParents()
                }
            }

            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                disallowParents(false)
            }
        }

        return super.onTouchEvent(event)
    }

    private fun disallowParents(disallow: Boolean = true) {
        var ancestor: ViewParent? = parent
        while (ancestor != null) {
            ancestor.requestDisallowInterceptTouchEvent(disallow)
            ancestor = ancestor.parent
        }
    }
}
