"use client";

import { Check, Copy, Loader2, RefreshCw, Send, Unlink, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { DealDetail } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

interface DealClientAccountProps {
  deal: DealDetail;
  canManage?: boolean;
  onUpdated?: () => void;
}

interface TelegramInvite {
  inviteUrl: string;
  botUsername: string;
  telegramLinked: boolean;
  telegramChatId: string | null;
  expiresAt: string;
}

interface MaxInvite {
  inviteUrl: string;
  botUsername: string;
  maxLinked: boolean;
  maxUserId: string | null;
  expiresAt: string;
}

export function DealClientAccount({ deal, canManage = false, onUpdated }: DealClientAccountProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [invite, setInvite] = useState<TelegramInvite | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [maxInvite, setMaxInvite] = useState<MaxInvite | null>(null);
  const [maxInviteLoading, setMaxInviteLoading] = useState(false);
  const [maxInviteError, setMaxInviteError] = useState<string | null>(null);
  const [copiedMax, setCopiedMax] = useState(false);
  const [form, setForm] = useState({
    name: deal.clientName,
    email: deal.email ?? "",
    password: "",
  });

  const loadInvite = useCallback(async () => {
    if (!deal.clientUser || !canManage) return;
    setInviteLoading(true);
    setInviteError(null);
    try {
      setInvite(await api.deals.getTelegramInvite(deal.id));
    } catch (err) {
      setInvite(null);
      setInviteError(err instanceof Error ? err.message : "Не удалось получить ссылку");
    } finally {
      setInviteLoading(false);
    }
  }, [canManage, deal.clientUser, deal.id]);

  const loadMaxInvite = useCallback(async () => {
    if (!deal.clientUser || !canManage) return;
    setMaxInviteLoading(true);
    setMaxInviteError(null);
    try {
      setMaxInvite(await api.deals.getMaxInvite(deal.id));
    } catch (err) {
      setMaxInvite(null);
      setMaxInviteError(err instanceof Error ? err.message : "Не удалось получить ссылку");
    } finally {
      setMaxInviteLoading(false);
    }
  }, [canManage, deal.clientUser, deal.id]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  useEffect(() => {
    void loadMaxInvite();
  }, [loadMaxInvite]);

  const telegramLinked = Boolean(
    deal.clientUser?.telegramChatId || invite?.telegramLinked || invite?.telegramChatId,
  );
  const linkedChatId = invite?.telegramChatId || deal.clientUser?.telegramChatId || null;
  const maxLinked = Boolean(deal.clientUser?.maxUserId || maxInvite?.maxLinked || maxInvite?.maxUserId);
  const linkedMaxUserId = maxInvite?.maxUserId || deal.clientUser?.maxUserId || null;

  useEffect(() => {
    if (!deal.clientUser || !canManage) return;
    if (telegramLinked && maxLinked) return;

    const timer = window.setInterval(() => {
      if (!telegramLinked) void loadInvite();
      if (!maxLinked) void loadMaxInvite();
    }, 5000);

    return () => window.clearInterval(timer);
  }, [canManage, deal.clientUser, loadInvite, loadMaxInvite, maxLinked, telegramLinked]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const result = await api.deals.createClientAccount(deal.id, {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      toast.success("Личный кабинет клиента создан");
      if (result.telegramInvite) {
        setInvite(result.telegramInvite);
        try {
          await navigator.clipboard.writeText(result.telegramInvite.inviteUrl);
          toast.success("Ссылка Telegram скопирована");
        } catch {
          // clipboard may be blocked
        }
      }
      if (result.maxInvite) {
        setMaxInvite(result.maxInvite);
      }
      setOpen(false);
      setForm((current) => ({ ...current, password: "" }));
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось создать кабинет");
    } finally {
      setLoading(false);
    }
  };

  const handleUnlink = async () => {
    if (!confirm("Отвязать личный кабинет клиента? Учётная запись будет удалена.")) {
      return;
    }

    setUnlinking(true);
    try {
      await api.deals.unlinkClientAccount(deal.id);
      toast.success("Личный кабинет отвязан");
      setInvite(null);
      setMaxInvite(null);
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось отвязать кабинет");
    } finally {
      setUnlinking(false);
    }
  };

  const handleCopy = async () => {
    if (!invite?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopied(true);
      toast.success("Ссылка скопирована");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Не удалось скопировать ссылку");
    }
  };

  const handleCopyMax = async () => {
    if (!maxInvite?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(maxInvite.inviteUrl);
      setCopiedMax(true);
      toast.success("Ссылка скопирована");
      setTimeout(() => setCopiedMax(false), 1500);
    } catch {
      toast.error("Не удалось скопировать ссылку");
    }
  };

  const handleRefreshInvite = async () => {
    setInviteLoading(true);
    setInviteError(null);
    try {
      setInvite(await api.deals.refreshTelegramInvite(deal.id));
      toast.success("Новая ссылка создана");
      void loadMaxInvite();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Не удалось обновить ссылку");
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRefreshMaxInvite = async () => {
    setMaxInviteLoading(true);
    setMaxInviteError(null);
    try {
      setMaxInvite(await api.deals.refreshMaxInvite(deal.id));
      toast.success("Новая ссылка создана");
      void loadInvite();
    } catch (err) {
      setMaxInviteError(err instanceof Error ? err.message : "Не удалось обновить ссылку");
    } finally {
      setMaxInviteLoading(false);
    }
  };

  return (
    <Card className="border-0 bg-transparent shadow-none">
      <CardHeader className="px-0 pb-3 pt-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">Личный кабинет клиента</CardTitle>
        <CardDescription>
          Клиент сможет войти и видеть только свою карточку сделки
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-0 pb-0">
        {deal.clientUser ? (
          <div className="rounded-lg border p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{deal.clientUser.name}</p>
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    Кабинет создан
                  </Badge>
                  {telegramLinked ? (
                    <Badge variant="brand">Telegram привязан</Badge>
                  ) : (
                    <Badge variant="secondary">Telegram не привязан</Badge>
                  )}
                  {maxLinked ? (
                    <Badge variant="brand">MAX привязан</Badge>
                  ) : (
                    <Badge variant="secondary">MAX не привязан</Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{deal.clientUser.email}</p>
                {linkedChatId && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Telegram Chat ID: <code className="rounded bg-muted px-1">{linkedChatId}</code>
                  </p>
                )}
                {linkedMaxUserId && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    MAX ID: <code className="rounded bg-muted px-1">{linkedMaxUserId}</code>
                  </p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  Создан: {formatDateTime(deal.clientUser.createdAt)}
                </p>
              </div>

              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  disabled={unlinking}
                  onClick={() => void handleUnlink()}
                >
                  {unlinking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unlink className="h-4 w-4" />
                  )}
                  Отвязать
                </Button>
              )}
            </div>

            {canManage && (
              <div className="mt-4 space-y-3">
                <MessengerInviteBlock
                  title="Приглашение в Telegram"
                  description="Отправьте клиенту ссылку. Он нажмёт Start — и уведомления по этой сделке включатся в Telegram."
                  loading={inviteLoading}
                  invite={invite}
                  linked={telegramLinked}
                  linkedId={linkedChatId}
                  linkedIdLabel="Привязан Chat ID"
                  error={inviteError}
                  copied={copied}
                  onCopy={() => void handleCopy()}
                  onRefresh={() => void handleRefreshInvite()}
                />
                <MessengerInviteBlock
                  title="Приглашение в MAX"
                  description="Отправьте клиенту ссылку. Он нажмёт Start — и уведомления по этой сделке включатся в MAX."
                  loading={maxInviteLoading}
                  invite={maxInvite}
                  linked={maxLinked}
                  linkedId={linkedMaxUserId}
                  linkedIdLabel="Привязан MAX ID"
                  error={maxInviteError}
                  copied={copiedMax}
                  onCopy={() => void handleCopyMax()}
                  onRefresh={() => void handleRefreshMaxInvite()}
                />
              </div>
            )}

            <p className="mt-3 text-xs text-muted-foreground">
              Клиент входит на странице входа и попадает в личный кабинет `/my-deal`.
            </p>
          </div>
        ) : canManage ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="brand" size="sm">
                <UserPlus className="h-4 w-4" />
                Создать кабинет клиента
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Личный кабинет клиента</DialogTitle>
                <DialogDescription>
                  Укажите данные для входа. После создания появятся ссылки для Telegram и MAX.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="client-account-name">Имя</Label>
                  <Input
                    id="client-account-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="client-account-email">Email для входа</Label>
                  <Input
                    id="client-account-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="client-account-password">Пароль</Label>
                  <Input
                    id="client-account-password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    minLength={6}
                    required
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Отмена
                  </Button>
                  <Button type="submit" variant="brand" disabled={loading}>
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    Создать
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        ) : (
          <p className="text-sm text-muted-foreground">Личный кабинет клиента не привязан</p>
        )}
      </CardContent>
    </Card>
  );
}

function MessengerInviteBlock({
  title,
  description,
  loading,
  invite,
  linked,
  linkedId,
  linkedIdLabel,
  error,
  copied,
  onCopy,
  onRefresh,
}: {
  title: string;
  description: string;
  loading: boolean;
  invite: { inviteUrl: string; botUsername: string; expiresAt: string } | null;
  linked: boolean;
  linkedId: string | null;
  linkedIdLabel: string;
  error: string | null;
  copied: boolean;
  onCopy: () => void;
  onRefresh: () => void;
}) {
  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Send className="h-4 w-4" />
        {title}
      </div>
      <p className="text-xs text-muted-foreground">{description}</p>

      {loading && !invite ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Готовим ссылку…
        </div>
      ) : invite ? (
        <>
          {linked && linkedId ? (
            <p className="text-sm">
              {linkedIdLabel}: <code className="rounded bg-muted px-1">{linkedId}</code>
            </p>
          ) : null}
          {invite.inviteUrl ? (
            <>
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
                <Button type="button" size="sm" variant="outline" disabled={loading} onClick={onRefresh}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Новая ссылка
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Действует до {formatDateTime(invite.expiresAt)} · @{invite.botUsername}
              </p>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={loading} onClick={onRefresh}>
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Выпустить ссылку снова
              </Button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{error ?? "Не удалось получить ссылку"}</p>
      )}
    </div>
  );
}
