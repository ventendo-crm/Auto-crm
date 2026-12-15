"use client";

import { Check, Copy, Loader2, RefreshCw, Send, Unlink, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { isSyntheticClientEmail } from "@/lib/client-invite";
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

interface CabinetLogin {
  loginUrl: string;
  expiresAt: string;
}

export function DealClientAccount({ deal, canManage = false, onUpdated }: DealClientAccountProps) {
  const [clientUser, setClientUser] = useState(deal.clientUser ?? null);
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
  const [cabinetLogin, setCabinetLogin] = useState<CabinetLogin | null>(null);
  const [cabinetLoading, setCabinetLoading] = useState(false);
  const [copiedCabinet, setCopiedCabinet] = useState(false);

  useEffect(() => {
    setClientUser(deal.clientUser ?? null);
  }, [deal.clientUser]);

  const loadInvite = useCallback(async () => {
    if (!clientUser || !canManage) return;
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
  }, [canManage, clientUser, deal.id]);

  const loadMaxInvite = useCallback(async () => {
    if (!clientUser || !canManage) return;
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
  }, [canManage, clientUser, deal.id]);

  const loadCabinetLogin = useCallback(async () => {
    if (!clientUser || !canManage) return;
    setCabinetLoading(true);
    try {
      setCabinetLogin(await api.deals.getCabinetLogin(deal.id));
    } catch {
      setCabinetLogin(null);
    } finally {
      setCabinetLoading(false);
    }
  }, [canManage, clientUser, deal.id]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  useEffect(() => {
    void loadMaxInvite();
  }, [loadMaxInvite]);

  useEffect(() => {
    void loadCabinetLogin();
  }, [loadCabinetLogin]);

  const telegramLinked = Boolean(
    clientUser?.telegramChatId || invite?.telegramLinked || invite?.telegramChatId,
  );
  const linkedChatId = invite?.telegramChatId || clientUser?.telegramChatId || null;
  const maxLinked = Boolean(clientUser?.maxUserId || maxInvite?.maxLinked || maxInvite?.maxUserId);
  const linkedMaxUserId = maxInvite?.maxUserId || clientUser?.maxUserId || null;
  const showEmail = Boolean(clientUser?.email && !isSyntheticClientEmail(clientUser.email));

  useEffect(() => {
    if (!clientUser || !canManage) return;
    if (telegramLinked && maxLinked) return;

    const timer = window.setInterval(() => {
      if (!telegramLinked) void loadInvite();
      if (!maxLinked) void loadMaxInvite();
    }, 5000);

    return () => window.clearInterval(timer);
  }, [canManage, clientUser, loadInvite, loadMaxInvite, maxLinked, telegramLinked]);

  const copyPreferredInvite = async (result: {
    telegramInvite: TelegramInvite | null;
    maxInvite: MaxInvite | null;
    cabinetLogin?: CabinetLogin | null;
  }) => {
    const url =
      result.maxInvite?.inviteUrl ||
      result.telegramInvite?.inviteUrl ||
      result.cabinetLogin?.loginUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      if (result.maxInvite?.inviteUrl) {
        toast.success("Ссылка MAX скопирована — отправьте клиенту");
      } else if (result.telegramInvite?.inviteUrl) {
        toast.success("Ссылка Telegram скопирована — отправьте клиенту");
      } else {
        toast.success("Ссылка на кабинет скопирована — отправьте клиенту");
      }
    } catch {
      // clipboard may be blocked
    }
  };

  const handleInvite = async () => {
    setLoading(true);
    try {
      const result = await api.deals.createClientAccount(deal.id);
      toast.success("Кабинет создан");
      setClientUser(result.clientUser);
      if (result.telegramInvite) setInvite(result.telegramInvite);
      if (result.maxInvite) setMaxInvite(result.maxInvite);
      if (result.cabinetLogin) setCabinetLogin(result.cabinetLogin);
      await copyPreferredInvite(result);
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось пригласить клиента");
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
      setClientUser(null);
      setInvite(null);
      setMaxInvite(null);
      setCabinetLogin(null);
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

  const handleCopyCabinet = async () => {
    if (!cabinetLogin?.loginUrl) return;
    try {
      await navigator.clipboard.writeText(cabinetLogin.loginUrl);
      setCopiedCabinet(true);
      toast.success("Ссылка на кабинет скопирована");
      setTimeout(() => setCopiedCabinet(false), 1500);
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
      void loadCabinetLogin();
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
      void loadCabinetLogin();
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
          Одна кнопка — ссылка в MAX или Telegram. Клиент нажмёт Start, и в сообщении будет вход на
          сайт.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-0 pb-0">
        {clientUser ? (
          <div className="rounded-lg border p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{clientUser.name}</p>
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
                {showEmail ? (
                  <p className="mt-1 text-sm text-muted-foreground">{clientUser.email}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Вход на сайт — по ссылке из MAX или Telegram
                  </p>
                )}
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
                  Создан: {formatDateTime(clientUser.createdAt)}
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
                  title="Приглашение в MAX"
                  description="Отправьте клиенту. Он нажмёт Start — уведомления включатся, в сообщении будет ссылка на кабинет."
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
                <MessengerInviteBlock
                  title="Приглашение в Telegram"
                  description="Если клиент в Telegram — отправьте эту ссылку. Start привяжет чат и пришлёт вход на сайт."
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
                <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                  <div className="text-sm font-medium">Ссылка на сайт</div>
                  <p className="text-xs text-muted-foreground">
                    Если нужно открыть кабинет без бота. Обычно клиент получает её в сообщении после
                    Start.
                  </p>
                  {cabinetLoading && !cabinetLogin ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Готовим ссылку…
                    </div>
                  ) : cabinetLogin?.loginUrl ? (
                    <>
                      <Input readOnly value={cabinetLogin.loginUrl} className="font-mono text-xs" />
                      <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyCabinet()}>
                        {copiedCabinet ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        Копировать
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        Действует до {formatDateTime(cabinetLogin.expiresAt)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Не удалось получить ссылку</p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : canManage ? (
          <Button variant="brand" size="sm" disabled={loading} onClick={() => void handleInvite()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Пригласить клиента
          </Button>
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
