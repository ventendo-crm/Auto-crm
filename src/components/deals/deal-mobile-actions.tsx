"use client";

import { Bell, MessageCircle, Phone, StickyNote } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MOBILE_TAB_BAR_OFFSET_CLASS } from "@/components/layout/staff-nav";
import { sendOrQueue } from "@/lib/mobile-offline";
import { cn } from "@/lib/utils";

function linkedMessengerId(value?: string | null) {
  const id = value?.trim() ?? "";
  return /^\d{1,20}$/.test(id) ? id : "";
}

function telegramProfileUrl(id: string) {
  // tg://user?id= is only for mentions inside a bot message. Android Telegram
  // ignores it and just opens the app. openmessage opens that person's chat.
  return `tg://openmessage?user_id=${id}`;
}

function maxProfileUrl(id: string) {
  return `max://user/${id}`;
}

interface DealMobileActionsProps {
  dealId: string;
  phone?: string | null;
  telegramChatId?: string | null;
  maxUserId?: string | null;
  canManage: boolean;
  canComment: boolean;
  canRemind: boolean;
  onNote: () => void;
}

export function DealMobileActions({
  dealId,
  phone,
  telegramChatId,
  maxUserId,
  canManage,
  canComment,
  canRemind,
  onNote,
}: DealMobileActionsProps) {
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [sending, setSending] = useState(false);
  const tel = phone?.replace(/[^\d+]/g, "") ?? "";
  const telegramId = linkedMessengerId(telegramChatId);
  const maxId = linkedMessengerId(maxUserId);
  const messengerCount = Number(Boolean(telegramId)) + Number(Boolean(maxId));
  const singleMessengerUrl = telegramId
    ? telegramProfileUrl(telegramId)
    : maxId
      ? maxProfileUrl(maxId)
      : "";

  const addReminder = async () => {
    if (!reminderTitle.trim() || !reminderDate) return;
    setSending(true);
    try {
      const result = await sendOrQueue({
        label: reminderTitle.trim(),
        path: `/api/deals/${dealId}/reminders`,
        method: "POST",
        json: { title: reminderTitle.trim(), dueDate: reminderDate },
      });
      setReminderTitle("");
      setReminderDate("");
      setReminderOpen(false);
      toast.success(
        result.status === "queued" ? "Напоминание сохранится при появлении сети" : "Напоминание добавлено",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось сохранить напоминание");
    } finally {
      setSending(false);
    }
  };

  if (!canManage && !canComment) return null;

  const actionClassName =
    "flex flex-col items-center gap-0.5 rounded-full border border-border/40 bg-card/60 px-1 py-1.5 text-[10px] font-medium text-foreground backdrop-blur-sm disabled:text-muted-foreground";

  return (
    <>
      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 z-40 md:hidden",
          MOBILE_TAB_BAR_OFFSET_CLASS,
        )}
      >
        <div className="h-5 bg-gradient-to-b from-transparent to-background/40" />
        <div className="pointer-events-auto bg-background/40 px-2 py-2 backdrop-blur-xl">
          <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
            {tel ? (
              <a
                href={`tel:${tel}`}
                className={actionClassName}
              >
                <Phone className="h-4 w-4" />
                Позвонить
              </a>
            ) : (
              <span className={cn(actionClassName, "text-muted-foreground")}>
                <Phone className="h-4 w-4" />
                Позвонить
              </span>
            )}
            {messengerCount === 0 ? (
              <span className={cn(actionClassName, "text-muted-foreground")}>
                <MessageCircle className="h-4 w-4" />
                Мессенджер
              </span>
            ) : messengerCount === 1 ? (
              <a href={singleMessengerUrl} className={actionClassName}>
                <MessageCircle className="h-4 w-4" />
                Мессенджер
              </a>
            ) : (
              <button type="button" className={actionClassName} onClick={() => setMessengerOpen(true)}>
                <MessageCircle className="h-4 w-4" />
                Мессенджер
              </button>
            )}
            <button
              type="button"
              disabled={!canComment}
              className={actionClassName}
              onClick={onNote}
            >
              <StickyNote className="h-4 w-4" />
              Заметка
            </button>
            <button
              type="button"
              disabled={!canRemind}
              className={actionClassName}
              onClick={() => setReminderOpen(true)}
            >
              <Bell className="h-4 w-4" />
              Напомнить
            </button>
          </div>
        </div>
      </div>

      <Dialog open={messengerOpen} onOpenChange={setMessengerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Открыть профиль</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Клиент привязал Telegram и MAX.</p>
          <div className="flex flex-col gap-2">
            {telegramId && (
              <Button asChild variant="outline">
                <a href={telegramProfileUrl(telegramId)}>Telegram</a>
              </Button>
            )}
            {maxId && (
              <Button asChild variant="outline">
                <a href={maxProfileUrl(maxId)}>MAX</a>
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reminderOpen} onOpenChange={setReminderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Напоминание</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="mobile-reminder-title">Что сделать</Label>
            <Input
              id="mobile-reminder-title"
              value={reminderTitle}
              onChange={(event) => setReminderTitle(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mobile-reminder-date">Срок</Label>
            <Input
              id="mobile-reminder-date"
              type="date"
              value={reminderDate}
              onChange={(event) => setReminderDate(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="brand"
            disabled={sending || !reminderTitle.trim() || !reminderDate}
            onClick={() => void addReminder()}
          >
            Добавить
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
