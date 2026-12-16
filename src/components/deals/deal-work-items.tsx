"use client";

import { DealStageType } from "@prisma/client";
import { Bell, Check, Loader2, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { api } from "@/lib/api-client";
import { notifyTodayChanged } from "@/lib/android-webview";
import {
  COLLEAGUE_REQUEST_LABELS,
  colleagueRequestKindLabel,
  type ColleagueRequestKind,
} from "@/lib/colleague-requests";
import {
  DEFAULT_STAGE_REMINDER_TIME,
  DEFAULT_STAGE_REMINDER_TIMEZONE,
  formatReminderMoment,
  isStageReminderStage,
  parseStageReminderSendTime,
  STAGE_REMINDER_INTERVAL_PRESETS,
  STAGE_REMINDER_MAX_DAYS,
  STAGE_REMINDER_MIN_DAYS,
  STAGE_REMINDER_STAGES,
  STAGE_REMINDER_TIMEZONES,
  stageReminderTimeZoneLabel,
} from "@/lib/preparation-reminders/message";
import { ColleagueRequestItem, DealStageReminderSettings, ReminderItem } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";

const PRESET_LABELS: Record<(typeof STAGE_REMINDER_INTERVAL_PRESETS)[number], string> = {
  1: "Каждый день",
  2: "Каждые 2 дня",
  3: "Каждые 3 дня",
  5: "Каждые 5 дней",
  7: "Каждые 7 дней",
};

const WHAT_OPTIONS = [
  { value: "TEXT", label: "Свой текст" },
  { value: "CALCULATE", label: COLLEAGUE_REQUEST_LABELS.CALCULATE },
  { value: "DOCUMENT", label: COLLEAGUE_REQUEST_LABELS.DOCUMENT },
] as const;

type WhatChoice = (typeof WHAT_OPTIONS)[number]["value"];
type WhenChoice = "date" | "repeat" | "now";

function isOverdue(reminder: ReminderItem): boolean {
  if (reminder.completed) return false;
  const due = new Date(reminder.dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

function whatLabel(choice: WhatChoice) {
  return WHAT_OPTIONS.find((item) => item.value === choice)?.label ?? "Свой текст";
}

interface DealWorkItemsProps {
  dealId: string;
  currentStage: DealStageType;
  managers: Array<{ id: string; name: string }>;
  canManageSettings?: boolean;
  canManageTasks?: boolean;
  canSend?: boolean;
  currentUserId: string;
  isAdmin: boolean;
  calculatorEnabled: boolean;
}

export function DealWorkItems({
  dealId,
  currentStage,
  managers,
  canManageSettings = false,
  canManageTasks = false,
  canSend = false,
  currentUserId,
  isAdmin,
  calculatorEnabled,
}: DealWorkItemsProps) {
  const { settings } = useCompanyWorkspace();
  const recipients = managers.filter((manager) => manager.id !== currentUserId);
  const canAddressManagers = canManageTasks || canManageSettings;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [requests, setRequests] = useState<ColleagueRequestItem[]>([]);
  const [saved, setSaved] = useState<DealStageReminderSettings | null>(null);
  const [sendTime, setSendTime] = useState(DEFAULT_STAGE_REMINDER_TIME);
  const [timeZone, setTimeZone] = useState<string>(DEFAULT_STAGE_REMINDER_TIMEZONE);
  const [intervalChoice, setIntervalChoice] = useState("1");
  const [customDays, setCustomDays] = useState("4");
  const [who, setWho] = useState(canAddressManagers ? "managers" : (recipients[0]?.id ?? ""));
  const [what, setWhat] = useState<WhatChoice>("TEXT");
  const [text, setText] = useState("");
  const [when, setWhen] = useState<WhenChoice>(canManageTasks ? "date" : canManageSettings ? "repeat" : "now");
  const [dueDate, setDueDate] = useState("");
  const [completingId, setCompletingId] = useState<string | null>(null);

  const applySettings = useCallback((data: DealStageReminderSettings) => {
    setSaved(data);
    setSendTime(data.sendTime || DEFAULT_STAGE_REMINDER_TIME);
    setTimeZone(data.timeZone || DEFAULT_STAGE_REMINDER_TIMEZONE);
    if ((STAGE_REMINDER_INTERVAL_PRESETS as readonly number[]).includes(data.intervalDays)) {
      setIntervalChoice(String(data.intervalDays));
    } else {
      setIntervalChoice("custom");
      setCustomDays(String(data.intervalDays));
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const [taskItems, reminderSettings, requestItems] = await Promise.all([
        api.reminders.listByDeal(dealId),
        api.deals.getStageReminder(dealId),
        canSend ? api.colleagueRequests.list(dealId) : Promise.resolve([] as ColleagueRequestItem[]),
      ]);
      setReminders(taskItems);
      applySettings(reminderSettings);
      setRequests(requestItems);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось загрузить дела");
    } finally {
      setLoading(false);
    }
  }, [applySettings, canSend, dealId]);

  useEffect(() => {
    void load();
  }, [load, currentStage]);

  const intervalDays = intervalChoice === "custom" ? Number(customDays) : Number(intervalChoice);
  const intervalValid =
    Number.isInteger(intervalDays) &&
    intervalDays >= STAGE_REMINDER_MIN_DAYS &&
    intervalDays <= STAGE_REMINDER_MAX_DAYS;
  const stageNames = STAGE_REMINDER_STAGES.map((stage) => settings.stageLabels[stage] ?? stage).join(", ");
  const addressingColleague = who !== "managers" && who !== "";
  const timeDirty = saved != null && (sendTime !== saved.sendTime || timeZone !== saved.timeZone);
  const fieldsDisabled = saving || !canManageSettings;

  const whenOptions: Array<{ value: WhenChoice; label: string }> = [
    ...(canManageTasks ? [{ value: "date" as const, label: "В дату" }] : []),
    ...(canManageSettings && !addressingColleague ? [{ value: "repeat" as const, label: "Повторять" }] : []),
    ...(canSend && addressingColleague ? [{ value: "now" as const, label: "Сейчас" }] : []),
  ];

  const selectWho = (next: string) => {
    setWho(next);
    const toColleague = next !== "managers" && next !== "";
    if (toColleague) {
      if (when === "repeat") setWhen(canManageTasks ? "date" : "now");
      return;
    }
    if (when === "now") setWhen(canManageTasks ? "date" : "repeat");
  };

  const persistSchedule = async (enabled: boolean) => {
    if (!intervalValid) {
      toast.error(`Интервал — целое число дней от ${STAGE_REMINDER_MIN_DAYS} до ${STAGE_REMINDER_MAX_DAYS}`);
      return null;
    }
    if (!parseStageReminderSendTime(sendTime)) {
      toast.error("Укажите время отправки");
      return null;
    }
    const updated = await api.deals.saveStageReminder(dealId, {
      enabled,
      intervalDays,
      sendTime,
      timeZone,
    });
    applySettings(updated);
    return updated;
  };

  const submit = async () => {
    if (addressingColleague && when === "now") {
      if (!canSend || !who) return;
      const kind: ColleagueRequestKind = what === "TEXT" ? "CUSTOM" : what;
      if (kind === "CUSTOM" && !text.trim()) {
        toast.error("Напишите, что нужно сделать");
        return;
      }
      setSaving(true);
      try {
        const created = await api.colleagueRequests.create(dealId, {
          assigneeId: who,
          kind,
          message: text.trim(),
        });
        setRequests((current) => [created, ...current]);
        setText("");
        toast.success("Запрос отправлен");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Не удалось отправить запрос");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (when === "repeat") {
      if (!canManageSettings) return;
      setSaving(true);
      try {
        const updated = await persistSchedule(true);
        if (updated) toast.success("Повтор сохранён");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Не удалось сохранить напоминания");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (timeDirty && canManageSettings && !text.trim() && !dueDate) {
      setSaving(true);
      try {
        const updated = await persistSchedule(saved?.enabled ?? false);
        if (updated) toast.success("Время сохранено");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Не удалось сохранить время");
      } finally {
        setSaving(false);
      }
      return;
    }

    const title =
      what === "TEXT" ? text.trim() : [whatLabel(what), text.trim()].filter(Boolean).join(". ");
    if (!canManageTasks || !title || !dueDate) {
      toast.error("Заполните текст и дату");
      return;
    }

    setSaving(true);
    try {
      if (timeDirty && canManageSettings) {
        const updated = await persistSchedule(saved?.enabled ?? false);
        if (!updated) return;
      }
      await api.reminders.create(dealId, { title, dueDate });
      setText("");
      setDueDate("");
      setReminders(await api.reminders.listByDeal(dealId));
      notifyTodayChanged();
      toast.success("Задача добавлена");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось создать задачу");
    } finally {
      setSaving(false);
    }
  };

  const toggleCompleted = async (reminder: ReminderItem) => {
    try {
      await api.reminders.update(reminder.id, { completed: !reminder.completed });
      setReminders(await api.reminders.listByDeal(dealId));
      notifyTodayChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить");
    }
  };

  const removeReminder = async (id: string) => {
    try {
      await api.reminders.delete(id);
      setReminders((current) => current.filter((item) => item.id !== id));
      notifyTodayChanged();
      toast.success("Задача удалена");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    }
  };

  const stopRepeat = async () => {
    setSaving(true);
    try {
      const updated = await persistSchedule(false);
      if (updated) toast.success("Повтор выключен");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось выключить повтор");
    } finally {
      setSaving(false);
    }
  };

  const completeRequest = async (requestId: string) => {
    setCompletingId(requestId);
    try {
      const updated = await api.colleagueRequests.complete(dealId, requestId);
      setRequests((current) => current.map((item) => (item.id === requestId ? updated : item)));
      toast.success("Запрос выполнен");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось закрыть запрос");
    } finally {
      setCompletingId(null);
    }
  };

  const activeTasks = reminders.filter((item) => !item.completed);
  const doneTasks = reminders.filter((item) => item.completed);
  const openRequests = requests.filter((item) => item.status !== "DONE");
  const doneRequests = requests.filter((item) => item.status === "DONE");
  const showForm = canAddressManagers || (canSend && recipients.length > 0);
  const submitLabel =
    addressingColleague && when === "now"
      ? "Отправить"
      : when === "repeat"
        ? "Сохранить повтор"
        : timeDirty && !text.trim() && !dueDate
          ? "Сохранить время"
          : "Добавить";
  const repeatSummary =
    saved?.nextAt && isStageReminderStage(currentStage) && saved.enabled
      ? `Следующее: ${formatReminderMoment(new Date(saved.nextAt), saved.timeZone)}, ${stageReminderTimeZoneLabel(saved.timeZone)}`
      : `На этом этапе не отправляется. Начнётся на ${stageNames}.`;

  return (
    <Card id="deal-work" className="scroll-mt-4 border-0 shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="h-4 w-4" />
          Дела по сделке
        </CardTitle>
        <CardDescription>
          Кому напомнить, что сделать и когда. Время и часовой пояс общие для задач и повтора по этапу.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`work-time-${dealId}`}>Время отправки</Label>
                <Input
                  id={`work-time-${dealId}`}
                  type="time"
                  step={60}
                  value={sendTime}
                  disabled={fieldsDisabled}
                  onChange={(event) => setSendTime(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Часовой пояс</Label>
                <Select value={timeZone} disabled={fieldsDisabled} onValueChange={setTimeZone}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAGE_REMINDER_TIMEZONES.map((zone) => (
                      <SelectItem key={zone.id} value={zone.id}>
                        {zone.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showForm && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Кому</Label>
                    <Select value={who} onValueChange={selectWho}>
                      <SelectTrigger>
                        <SelectValue placeholder="Кому" />
                      </SelectTrigger>
                      <SelectContent>
                        {canAddressManagers && <SelectItem value="managers">Менеджерам сделки</SelectItem>}
                        {canSend &&
                          recipients.map((manager) => (
                            <SelectItem key={manager.id} value={manager.id}>
                              {manager.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {when !== "repeat" && (
                    <div className="space-y-2">
                      <Label>Что сделать</Label>
                      <Select value={what} onValueChange={(value) => setWhat(value as WhatChoice)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WHAT_OPTIONS.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Когда</Label>
                    <Select value={when} onValueChange={(value) => setWhen(value as WhenChoice)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {whenOptions.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {when === "repeat" ? (
                  <div className="space-y-2">
                    <Label>Как часто</Label>
                    <Select value={intervalChoice} disabled={fieldsDisabled} onValueChange={setIntervalChoice}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STAGE_REMINDER_INTERVAL_PRESETS.map((days) => (
                          <SelectItem key={days} value={String(days)}>
                            {PRESET_LABELS[days]}
                          </SelectItem>
                        ))}
                        <SelectItem value="custom">Свой интервал</SelectItem>
                      </SelectContent>
                    </Select>
                    {intervalChoice === "custom" && (
                      <Input
                        type="number"
                        min={STAGE_REMINDER_MIN_DAYS}
                        max={STAGE_REMINDER_MAX_DAYS}
                        step={1}
                        value={customDays}
                        disabled={fieldsDisabled}
                        onChange={(event) => setCustomDays(event.target.value)}
                        aria-label="Свой интервал в днях"
                      />
                    )}
                    <p className="text-xs text-muted-foreground">
                      Текст собирается сам: клиент, автомобиль, этап и VIN. Повтор уходит только на этапах {stageNames}.
                    </p>
                  </div>
                ) : what === "TEXT" || addressingColleague ? (
                  addressingColleague ? (
                    <Textarea
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      rows={3}
                      maxLength={500}
                      placeholder={what === "TEXT" ? "Что нужно сделать" : "Комментарий, если нужен"}
                    />
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor={`work-text-${dealId}`}>Текст</Label>
                      <Input
                        id={`work-text-${dealId}`}
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        placeholder="Позвонить клиенту, запросить оплату..."
                      />
                    </div>
                  )
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor={`work-note-${dealId}`}>Комментарий</Label>
                    <Input
                      id={`work-note-${dealId}`}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      placeholder="Если нужно уточнить"
                    />
                  </div>
                )}

                {when === "date" && (
                  <div className="space-y-2">
                    <Label htmlFor={`work-date-${dealId}`}>Дата</Label>
                    <Input
                      id={`work-date-${dealId}`}
                      type="date"
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                    />
                  </div>
                )}

                <Button type="button" variant="brand" size="sm" disabled={saving || !who} onClick={() => void submit()}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {submitLabel}
                </Button>
              </div>
            )}

            {canSend && recipients.length === 0 && (
              <p className="text-sm text-muted-foreground">На сделке нет другого менеджера, поэтому просьбу коллеге отправить некому.</p>
            )}

            {saved && !saved.hasManager && (saved.enabled || activeTasks.length > 0) && (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Менеджер не назначен. Уведомление никому не уйдёт, пока на сделку не назначат ответственного.
              </p>
            )}
            {saved && saved.managersMissingTelegram.length > 0 && (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                У {saved.managersMissingTelegram.map((manager) => manager.name).join(", ")} нет Chat ID в профиле. В
                Telegram сообщение не придёт, пока менеджер не привяжет бота в Настройки → Профиль.
              </p>
            )}

            {saved?.enabled || activeTasks.length > 0 || openRequests.length > 0 ? (
              <div className="space-y-2">
                {saved?.enabled && (
                  <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">Повтор каждые {saved.intervalDays} дн.</p>
                      <p className="mt-1 text-xs text-muted-foreground">{repeatSummary}</p>
                    </div>
                    {canManageSettings && (
                      <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => void stopRepeat()}>
                        Выключить
                      </Button>
                    )}
                  </div>
                )}
                {openRequests.map((item) => {
                  const canComplete = isAdmin || item.assigneeId === currentUserId;
                  return (
                    <div key={item.id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{colleagueRequestKindLabel(item.kind)}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {item.author.name} → {item.assignee.name} · сейчас · {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                        <span className="text-xs text-brand">Ждёт</span>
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
                            onClick={() => void completeRequest(item.id)}
                          >
                            {completingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            Готово
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {activeTasks.map((reminder) => (
                  <div key={reminder.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{reminder.title}</p>
                        {isOverdue(reminder) && (
                          <Badge variant="outline" className="border-rose-200 text-rose-700">
                            Просрочено
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">До {formatDate(reminder.dueDate)}</p>
                    </div>
                    {canManageTasks && (
                      <div className="flex shrink-0 gap-1">
                        <Button type="button" variant="ghost" size="icon" aria-label="Выполнено" onClick={() => void toggleCompleted(reminder)}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" aria-label="Удалить" onClick={() => void removeReminder(reminder.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Открытых дел нет</p>
            )}

            {(doneTasks.length > 0 || doneRequests.length > 0) && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Выполнено</p>
                {doneRequests.map((item) => (
                  <div key={item.id} className="rounded-lg border border-dashed p-3 opacity-70">
                    <p className="text-sm line-through">{colleagueRequestKindLabel(item.kind)}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.author.name} → {item.assignee.name}
                    </p>
                  </div>
                ))}
                {doneTasks.map((reminder) => (
                  <div key={reminder.id} className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3 opacity-70">
                    <div>
                      <p className="text-sm line-through">{reminder.title}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(reminder.dueDate)}</p>
                    </div>
                    {canManageTasks && (
                      <Button type="button" variant="ghost" size="icon" aria-label="Удалить" onClick={() => void removeReminder(reminder.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
