"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { loadWithPhoneCache } from "@/lib/mobile-offline";
import { TodayBoard } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useMobileQueue } from "@/hooks/use-mobile-queue";

function carLine(item: { carBrand: string | null; carModel: string | null; vin: string }) {
  return [item.carBrand, item.carModel].filter(Boolean).join(" ") || item.vin;
}

export default function TodayPage() {
  const router = useRouter();
  const { stageLabel } = useCompanyWorkspace();
  const pending = useMobileQueue();
  const [board, setBoard] = useState<TodayBoard | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadWithPhoneCache("today", () => api.today.get());
      setBoard(result.data);
      setSavedAt(result.savedAt);
      setFromCache(result.fromCache);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Не удалось открыть «Сегодня»";
      if (message.includes("прав") || message.includes("403")) {
        router.replace("/dashboard");
        return;
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
    const refreshIfVisible = () => {
      if (document.visibilityState === "hidden") return;
      void load();
    };
    window.addEventListener("focus", refreshIfVisible);
    window.addEventListener("pageshow", refreshIfVisible);
    window.addEventListener("importcrm-today-changed", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.removeEventListener("focus", refreshIfVisible);
      window.removeEventListener("pageshow", refreshIfVisible);
      window.removeEventListener("importcrm-today-changed", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Сегодня" subtitle="Что сделать по сделкам" />
      <div className="page-content space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground">
            {fromCache && savedAt
              ? `Данные на ${formatDateTime(savedAt)}`
              : savedAt
                ? `Обновлено ${formatDateTime(savedAt)}`
                : "Списки на сегодня"}
          </p>
          <Link href="/dashboard" className="font-medium text-brand">
            Сводка
          </Link>
        </div>
        {pending.length > 0 && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {pending.length} {pending.length === 1 ? "действие сохранится" : "действий сохранятся"} при появлении сети
          </p>
        )}
        {loading && !board ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : board ? (
          <div className="grid gap-4">
            <Section title="Напоминания">
              {board.reminders.length === 0 && <Empty text="На сегодня напоминаний нет" />}
              {board.reminders.map((item) => (
                <Link key={item.id} href={`/deals/${item.dealId}#deal-work`} className="block rounded-lg border p-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.deal?.clientName ?? "Сделка"} · {formatDate(item.dueDate)}
                  </p>
                </Link>
              ))}
            </Section>
            <Section title="Без движения больше 7 дней">
              {board.staleDeals.length === 0 && <Empty text="Таких сделок нет" />}
              {board.staleDeals.map((item) => (
                <Link key={item.id} href={`/deals/${item.id}`} className="block rounded-lg border p-3">
                  <p className="text-sm font-medium">{item.clientName}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {carLine(item)} · {stageLabel(item.currentStage)} · с {formatDate(item.stageEnteredAt)}
                  </p>
                </Link>
              ))}
            </Section>
            <Section title="Новые комментарии">
              {board.comments.length === 0 && <Empty text="За двое суток новых комментариев нет" />}
              {board.comments.map((item) => (
                <Link key={item.id} href={`/deals/${item.dealId}?tab=comments`} className="block rounded-lg border p-3">
                  <p className="text-sm font-medium">{item.clientName}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.authorName} · {formatDateTime(item.createdAt)}
                  </p>
                </Link>
              ))}
            </Section>
            <Section title="Ожидаемое прибытие">
              {board.arrivals.length === 0 && <Empty text="Ожидаемых прибытий нет" />}
              {board.arrivals.map((item) => (
                <Link key={item.id} href={`/deals/${item.id}`} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">{item.clientName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{carLine(item)}</p>
                  </div>
                  {item.expectedArrival && <Badge variant="outline">{formatDate(item.expectedArrival)}</Badge>}
                </Link>
              ))}
            </Section>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="border-0 shadow-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">{children}</CardContent>
    </Card>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-muted-foreground">{text}</p>;
}
