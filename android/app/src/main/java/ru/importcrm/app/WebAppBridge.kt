package ru.importcrm.app

import android.webkit.JavascriptInterface

class WebAppBridge(
    private val onRefreshPolicyChanged: () -> Unit,
    private val onTasksChanged: () -> Unit,
) {
    @Volatile
    var pageAtTop: Boolean = false
        private set

    @Volatile
    var horizontalGestureLock: Boolean = false
        private set

    @Volatile
    var pullToRefreshEnabled: Boolean = true
        private set

    fun canPullToRefresh(): Boolean = pullToRefreshEnabled && pageAtTop && !horizontalGestureLock

    @JavascriptInterface
    fun setPageAtTop(atTop: Boolean) {
        if (pageAtTop == atTop) {
            return
        }
        pageAtTop = atTop
        onRefreshPolicyChanged()
    }

    @JavascriptInterface
    fun setHorizontalGestureLock(locked: Boolean) {
        if (horizontalGestureLock == locked) {
            return
        }
        horizontalGestureLock = locked
        onRefreshPolicyChanged()
    }

    @JavascriptInterface
    fun refreshTodayWidget() {
        onTasksChanged()
    }

    var onDataDownload: ((String) -> Unit)? = null

    @JavascriptInterface
    fun saveDataDownload(dataUrl: String) {
        onDataDownload?.invoke(dataUrl)
    }

    @JavascriptInterface
    fun setPullToRefreshEnabled(enabled: Boolean) {
        if (pullToRefreshEnabled == enabled) {
            return
        }
        pullToRefreshEnabled = enabled
        onRefreshPolicyChanged()
    }

    companion object {
        const val SCROLL_TRACKER_JS = """
            (function () {
              if (window.__importCrmScrollHook) {
                if (window.__importCrmReportScroll) window.__importCrmReportScroll();
                return;
              }
              window.__importCrmScrollHook = true;

              var scheduled = false;
              var scrollerQuery = '.page-content, [data-scroll-container], main, [class*="overflow-y-auto"], [class*="overflow-y-scroll"], [class*="overflow-auto"]';

              function watch(el) {
                if (!el || el.__importCrmScrollWatch) return;
                el.__importCrmScrollWatch = true;
                el.addEventListener('scroll', report, { passive: true });
              }

              function watchScrollers() {
                var nodes = document.querySelectorAll(scrollerQuery);
                for (var i = 0; i < nodes.length; i++) watch(nodes[i]);
              }

              function isScrolled(el) {
                return !!(el && el.scrollTop > 1);
              }

              function computeAtTop(target) {
                if (window.scrollY > 1 || document.documentElement.scrollTop > 1 || document.body.scrollTop > 1) {
                  return false;
                }
                var el = target && target.nodeType === 1 ? target : null;
                while (el) {
                  if (isScrolled(el)) return false;
                  el = el.parentElement;
                }
                var nodes = document.querySelectorAll(scrollerQuery);
                for (var i = 0; i < nodes.length; i++) {
                  if (isScrolled(nodes[i])) return false;
                }
                return true;
              }

              function publish(atTop) {
                if (window.ImportCrmAndroid && window.ImportCrmAndroid.setPageAtTop) {
                  window.ImportCrmAndroid.setPageAtTop(atTop);
                }
              }

              function reportNow() {
                scheduled = false;
                publish(computeAtTop(null));
              }

              function report() {
                if (scheduled) return;
                scheduled = true;
                window.requestAnimationFrame(reportNow);
              }

              window.__importCrmReportScroll = report;
              document.addEventListener('touchstart', function (event) {
                publish(computeAtTop(event.target));
              }, { capture: true, passive: true });
              document.addEventListener('touchmove', function (event) {
                publish(computeAtTop(event.target));
              }, { capture: true, passive: true });
              document.addEventListener('scroll', report, { capture: true, passive: true });
              window.addEventListener('resize', report, { passive: true });
              window.addEventListener('popstate', report);
              new MutationObserver(function () {
                watchScrollers();
                report();
              }).observe(document.body, {
                childList: true,
                subtree: true,
              });
              watchScrollers();
              report();
            })();
        """
    }
}
