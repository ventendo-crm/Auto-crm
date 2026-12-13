"use client";

import { Check, Loader2, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import {
  COLLEAGUE_REQUEST_KINDS,
  COLLEAGUE_REQUEST_LABELS,
  colleagueRequestKindLabel,
  type ColleagueRequestKind,
} from "@/lib/colleague-requests";
import type { ColleagueRequestItem } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

interface DealColleagueRequestsProps {
  dealId: string;
  managers: Array<{ id: string; name: string }>;
  canSend: boolean;
  currentUserId: string;
  isAdmin: boolean;
  calculatorEnabled: boolean;
}

export function DealColleagueRequests({
  dealId,
  managers,
  canSend,
  currentUserId,
  isAdmin,
  calculatorEnabled,
}: DealColleagueRequestsProps) {
  const recipients = managers.filter((manager) => manager.id !== currentUserId);
  const [items, setItems] = useState<ColleagueRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [assigneeId, setAssigneeId] = useState(recipients[0]?.id ?? "");
  const [kind, setKind] = useState<ColleagueRequestKind>("CALCULATE");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await api.colleagueRequests.list(dealId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось загрузить запросы");
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedAssignee = recipients.some((manager) => manager.id === assigneeId)
    ? assigneeId
    : (recipients[0]?.id ?? "");

  if (!canSend) return null;

  const send = async () => {
    if (!selectedAssignee) return;
    setSending(true);
    try {
      const created = await api.colleagueRequests.create(dealId, {
        assigneeId: selectedAssignee,
        kind,
        message,
      });
      setItems((current) => [created, ...current]);
      setMessage("");
      toast.success("Запрос отправлен");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось отправить запрос");
    } finally {
      setSending(false);
    }
  };

  const complete = async (requestId: string) => {
    setCompletingId(requestId);
    try {
      const updated = await api.colleagueRequests.complete(dealId, requestId);
      setItems((current) => current.map((item) => (item.id === requestId ? updated : item)));
      toast.success("Запрос выполнен");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось закрыть запрос");
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <Card className="border-0 shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Send className="h-4 w-4" />
          Запрос коллеге
        </CardTitle>
        <CardDescription>
          Просьба другому менеджеру этой сделки. Ему придёт уведомление на телефон.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {recipients.length === 0 ? (
          <p className="text-sm text-muted-foreground">На сделке нет другого менеджера.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Кому</Label>
                <Select value={selectedAssignee} onValueChange={setAssigneeId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Менеджер" />
                  </SelectTrigger>
                  <SelectContent>
                    {recipients.map((manager) => (
                      <SelectItem key={manager.id} value={manager.id}>
                        {manager.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Что сделать</Label>
                <Select value={kind} onValueChange={(value) => setKind(value as ColleagueRequestKind)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COLLEAGUE_REQUEST_KINDS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {COLLEAGUE_REQUEST_LABELS[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder={kind === "CUSTOM" ? "Что нужно сделать" : "Комментарий, если нужен"}
            />
            <Button
              type="button"
              variant="brand"
              disabled={sending || !selectedAssignee || (kind === "CUSTOM" && !message.trim())}
              onClick={() => void send()}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Отправить
            </Button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">Загрузка запросов…</p>
        ) : items.length > 0 ? (
          <div className="space-y-3">
            {items.map((item) => {
              const open = item.status !== "DONE";
              const canComplete = open && (isAdmin || item.assigneeId === currentUserId);
              return (
                <div key={item.id} className="rounded-lg border px-3 py-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{colleagueRequestKindLabel(item.kind)}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.author.name} → {item.assignee.name}
                        {" · "}
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <span className={open ? "text-xs text-brand" : "text-xs text-muted-foreground"}>
                      {open ? "Ждёт" : "Готово"}
                    </span>
                  </div>
                  {item.message ? <p className="mt-1 text-sm">{item.message}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.kind === "CALCULATE" && calculatorEnabled && (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/calculator?dealId=${dealId}`}>Открыть калькулятор</Link>
                      </Button>
                    )}
                    {item.kind === "DOCUMENT" && (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/deals/${dealId}?tab=documents`}>Открыть документы</Link>
                      </Button>
                    )}
                    {canComplete && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={completingId === item.id}
                        onClick={() => void complete(item.id)}
                      >
                        {completingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Готово
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
