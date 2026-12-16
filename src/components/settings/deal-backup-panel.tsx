"use client";

import { Download, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ApiRequestError } from "@/lib/api-client";

const BACKUP_READY_COOKIE = "deal-backup-ready";

function hasBackupReadyCookie(): boolean {
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${BACKUP_READY_COOKIE}=`));
}

function clearBackupReadyCookie(): void {
  document.cookie = `${BACKUP_READY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function DealBackupPanel() {
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [archive, setArchive] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => clearBackupReadyCookie(), []);

  const download = () => {
    const frame = frameRef.current;
    if (!frame) return;

    clearBackupReadyCookie();
    setDownloading(true);
    toast.message("Архив собирается. Браузер сам начнёт сохранять файл — не закрывайте вкладку.");

    const stop = window.setInterval(() => {
      if (!hasBackupReadyCookie()) return;
      window.clearInterval(stop);
      clearBackupReadyCookie();
      setDownloading(false);
      toast.success("Архив готов, браузер сохраняет файл");
    }, 500);

    const onLoad = () => {
      frame.removeEventListener("load", onLoad);
      let message = "";
      try {
        const text = frame.contentDocument?.body?.innerText?.trim() ?? "";
        if (!text) return;
        const json = JSON.parse(text) as { error?: string; success?: boolean };
        if (json.success === false || json.error) {
          message = json.error || "Не удалось создать резервную копию";
        }
      } catch {
        message = "Не удалось создать резервную копию";
      }
      if (!message) return;
      window.clearInterval(stop);
      setDownloading(false);
      toast.error(message);
    };

    frame.addEventListener("load", onLoad);
    frame.src = `/api/company/deal-backup?download=${Date.now()}`;
  };

  const restore = async () => {
    if (!archive) return;
    const confirmed = window.confirm(
      "Из архива будут созданы новые сделки. Текущие карточки останутся на месте. Продолжить?",
    );
    if (!confirmed) return;

    setRestoring(true);
    try {
      const formData = new FormData();
      formData.append("file", archive);
      const response = await fetch("/api/company/deal-backup", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        data?: { deals?: number; files?: number; skippedFiles?: number };
      } | null;
      if (!response.ok || !json?.success) {
        throw new ApiRequestError(json?.error || "Не удалось восстановить копию", response.status);
      }

      const deals = json.data?.deals ?? 0;
      const skipped = json.data?.skippedFiles ?? 0;
      if (skipped > 0) {
        toast.success(`Создано сделок: ${deals}. Часть файлов в архиве отсутствовала`);
      } else {
        toast.success(`Создано сделок: ${deals}`);
      }
      setArchive(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось восстановить копию");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Резервная копия сделок</CardTitle>
        <CardDescription>
          ZIP-архив со сделками компании, документами, фото и видео. Уведомления, пароли, оформление и
          мессенджеры в архив не входят. Скачивание ничего не удаляет и не меняет в CRM.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <Button type="button" onClick={download} disabled={downloading || restoring}>
            {downloading ? <Loader2 className="animate-spin" /> : <Download />}
            Скачать архив
          </Button>
          {downloading ? (
            <p className="text-sm text-muted-foreground">
              Собираем архив. Когда он будет готов, браузер сам предложит сохранить файл. Вкладку не закрывайте.
            </p>
          ) : null}
          <iframe ref={frameRef} title="Загрузка резервной копии" className="hidden" />
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="space-y-1">
            <Label htmlFor="deal-backup-file">Восстановить из архива</Label>
            <p className="text-sm text-muted-foreground">
              Из архива создаются новые сделки. Текущие карточки остаются. Кабинет клиента заново не открывается:
              имя, телефон и почта сохраняются в карточке. Архив до 100 МБ.
            </p>
          </div>
          <input
            id="deal-backup-file"
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(event) => setArchive(event.target.files?.[0] ?? null)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={restoring || downloading}
            >
              Выбрать архив
            </Button>
            {archive ? <span className="text-sm text-muted-foreground">{archive.name}</span> : null}
          </div>
          <Button type="button" variant="outline" onClick={() => void restore()} disabled={!archive || restoring || downloading}>
            {restoring ? <Loader2 className="animate-spin" /> : <Upload />}
            Восстановить
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
