"use client";

import { Check, Copy, Loader2, RefreshCw, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";

type TelegramInvite = {
  inviteUrl: string;
  botUsername: string;
  linked: boolean;
  telegramChatId: string | null;
  expiresAt: string;
};

type MaxInvite = {
  inviteUrl: string;
  botUsername: string;
  linked: boolean;
  maxUserId: string | null;
  expiresAt: string;
};

export function StaffMessengerBind() {
  const [telegram, setTelegram] = useState<TelegramInvite | null>(null);
  const [max, setMax] = useState<MaxInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState<"max" | "telegram" | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = refresh
        ? await api.auth.refreshMessengerInvite()
        : await api.auth.messengerInvite();
      setTelegram(data.telegramInvite);
      setMax(data.maxInvite);
      if (refresh) toast.success("Новая ссылка создана");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось получить ссылку");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const copy = async (kind: "max" | "telegram", url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(kind);
      toast.success(kind === "max" ? "Ссылка MAX скопирована" : "Ссылка Telegram скопирована");
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      toast.error("Не удалось скопировать");
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Одна ссылка: откройте её в мессенджере и нажмите Start — уведомления CRM включатся. Chat ID
        вставлять не нужно.
      </p>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Готовим ссылку…
        </div>
      ) : (
        <>
          <InviteRow
            title="MAX"
            invite={max}
            missing="Сначала администратор подключает бота MAX: Настройки → Мессенджеры."
            copied={copied === "max"}
            refreshing={refreshing}
            onCopy={() => max && void copy("max", max.inviteUrl)}
            onRefresh={() => void load(true)}
          />
          <InviteRow
            title="Telegram"
            invite={telegram}
            missing="Сначала администратор подключает бота Telegram: Настройки → Мессенджеры."
            copied={copied === "telegram"}
            refreshing={refreshing}
            onCopy={() => telegram && void copy("telegram", telegram.inviteUrl)}
            onRefresh={() => void load(true)}
          />
        </>
      )}
    </div>
  );
}

function InviteRow({
  title,
  invite,
  missing,
  copied,
  refreshing,
  onCopy,
  onRefresh,
}: {
  title: string;
  invite: { inviteUrl: string; botUsername: string; linked: boolean; expiresAt: string } | null;
  missing: string;
  copied: boolean;
  refreshing: boolean;
  onCopy: () => void;
  onRefresh: () => void;
}) {
  if (!invite) {
    return <p className="text-sm text-muted-foreground">{missing}</p>;
  }

  return (
    <div className="space-y-2 rounded-md border bg-background/60 p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Send className="h-4 w-4" />
        {title}
        {invite.linked ? (
          <span className="text-xs font-normal text-emerald-700">привязан</span>
        ) : (
          <span className="text-xs font-normal text-muted-foreground">не привязан</span>
        )}
      </div>
      <Input readOnly value={invite.inviteUrl} className="font-mono text-xs" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="brand" onClick={onCopy}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          Копировать
        </Button>
        <Button type="button" size="sm" variant="outline" asChild>
          <a href={invite.inviteUrl} target="_blank" rel="noreferrer">
            Открыть
          </a>
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={onRefresh}>
          {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Новая ссылка
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Действует до {formatDateTime(invite.expiresAt)} · @{invite.botUsername}
      </p>
    </div>
  );
}
