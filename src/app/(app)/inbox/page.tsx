"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { notifyInboxChanged } from "@/lib/inbox-events";
import { loadWithPhoneCache, sendOrQueue } from "@/lib/mobile-offline";
import { NotificationItem } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

export default function InboxPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadWithPhoneCache("inbox", () => api.notifications.list({ limit: 50 }));
      setItems(result.data.items);
      setSavedAt(result.savedAt);
      setFromCache(result.fromCache);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось загрузить входящие");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      try {
        await sendOrQueue({
          label: "Прочитать уведомление",
          path: `/api/notifications/${item.id}`,
          method: "PATCH",
        });
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, read: true } : row)));
        notifyInboxChanged();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Не удалось отметить прочитанным");
      }
    }
    router.push(item.dealId ? `/deals/${item.dealId}` : "/inbox");
  };

  const markAll = async () => {
    try {
      const result = await sendOrQueue({
        label: "Прочитать все",
        path: "/api/notifications/read-all",
        method: "POST",
      });
      setItems((current) => current.map((row) => ({ ...row, read: true })));
      notifyInboxChanged();
      toast.success(result.status === "queued" ? "Отметка сохранится при появлении сети" : "Все прочитаны");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось отметить");
    }
  };

  const unread = items.filter((item) => !item.read).length;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Входящие" subtitle={unread > 0 ? `${unread} непрочитанных` : "Все прочитаны"} />
      <div className="page-content space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {fromCache && savedAt ? `Данные на ${formatDateTime(savedAt)}` : "События по сделкам"}
          </p>
          <Button type="button" variant="outline" size="sm" disabled={unread === 0} onClick={() => void markAll()}>
            Прочитать все
          </Button>
        </div>
        {loading && items.length === 0 ? (
          <Skeleton className="h-24 w-full" />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Уведомлений пока нет</p>
        ) : (
          <div className="space-y-2">
            {[...items]
              .sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt.localeCompare(a.createdAt))
              .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void openItem(item)}
                className={cn(
                  "w-full rounded-lg border p-3 text-left",
                  !item.read && "border-brand/40 bg-brand-muted/40",
                )}
              >
                <p className="text-sm font-medium">{item.title}</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{item.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.deal?.clientName ? `${item.deal.clientName} · ` : ""}
                  {formatDateTime(item.createdAt)}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
