declare global {
  interface Window {
    ImportCrmAndroid?: {
      setPageAtTop?: (atTop: boolean) => void;
      setHorizontalGestureLock?: (locked: boolean) => void;
      setPullToRefreshEnabled?: (enabled: boolean) => void;
      refreshTodayWidget?: () => void;
    };
  }
}

export function isAndroidWebView(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.includes("ImportCrmAndroid");
}

function callBridge(call: (bridge: NonNullable<Window["ImportCrmAndroid"]>) => void) {
  try {
    const bridge = window.ImportCrmAndroid;
    if (bridge) call(bridge);
  } catch {
    // Нативный мост не должен ронять экран.
  }
}

export const androidBridge = {
  setHorizontalGestureLock(locked: boolean) {
    callBridge((bridge) => bridge.setHorizontalGestureLock?.(locked));
  },
  setPullToRefreshEnabled(enabled: boolean) {
    callBridge((bridge) => bridge.setPullToRefreshEnabled?.(enabled));
  },
};

export function notifyTodayChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("importcrm-today-changed"));
  }
  callBridge((bridge) => bridge.refreshTodayWidget?.());
}
