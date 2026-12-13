export const INBOX_CHANGED_EVENT = "importcrm-inbox-changed";

export function notifyInboxChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INBOX_CHANGED_EVENT));
}
