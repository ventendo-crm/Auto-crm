"use client";

import { Copy, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

export function CopyStaffMessengerInvite({
  userId,
  userName,
}: {
  userId: string;
  userName: string;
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
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy !== null}
        onClick={() => void copy("max")}
      >
        {busy === "max" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
        MAX
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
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
    </div>
  );
}
