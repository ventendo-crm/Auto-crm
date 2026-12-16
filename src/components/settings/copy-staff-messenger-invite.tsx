"use client";

import { Copy, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

export function CopyStaffMessengerInvite({
  userId,
  userName,
  telegramLinked,
  maxLinked,
}: {
  userId: string;
  userName: string;
  telegramLinked: boolean;
  maxLinked: boolean;
}) {
  const [busy, setBusy] = useState<"max" | "telegram" | null>(null);

  const copy = async (kind: "max" | "telegram") => {
    setBusy(kind);
    try {
      const data = await api.users.messengerInvite(userId);
      const url =
        kind === "max" ? data.maxInvite?.inviteUrl : data.telegramInvite?.inviteUrl;
      if (!url) {
        toast.error(
          kind === "max"
            ? "Сначала подключите бота MAX в Настройки → Мессенджеры"
            : "Сначала подключите бота Telegram в Настройки → Мессенджеры",
        );
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(
        kind === "max"
          ? `Ссылка MAX для ${userName} скопирована — отправьте сотруднику`
          : `Ссылка Telegram для ${userName} скопирована — отправьте сотруднику`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось получить ссылку");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex min-w-[7.5rem] flex-1 flex-col items-stretch gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          disabled={busy !== null}
          onClick={() => void copy("max")}
        >
          {busy === "max" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
          MAX
        </Button>
        {maxLinked ? (
          <Badge
            variant="outline"
            className="self-center border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            привязан
          </Badge>
        ) : null}
      </div>
      <div className="flex min-w-[7.5rem] flex-1 flex-col items-stretch gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          disabled={busy !== null}
          onClick={() => void copy("telegram")}
        >
          {busy === "telegram" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          Telegram
        </Button>
        {telegramLinked ? (
          <Badge
            variant="outline"
            className="self-center border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            привязан
          </Badge>
        ) : null}
      </div>
    </>
  );
}
