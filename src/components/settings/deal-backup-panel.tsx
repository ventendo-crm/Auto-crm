"use client";

import { Download, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ApiRequestError } from "@/lib/api-client";

function fileNameFromDisposition(header: string | null): string {
  if (!header) return "deals-backup.zip";
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      return "deals-backup.zip";
    }
  }
  const plain = header.match(/filename="([^"]+)"/i);
  return plain?.[1] || "deals-backup.zip";
}

export function DealBackupPanel() {
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [archive, setArchive] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const download = async () => {
    setDownloading(true);
    try {
      const response = await fetch("/api/company/deal-backup", { credentials: "include" });
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new ApiRequestError(json?.error || "Не удалось создать резервную копию", response.status);
      }

      const blob = await response.blob();
      const fileName = fileNameFromDisposition(response.headers.get("Content-Disposition"));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);

      const missing = Number(response.headers.get("X-Backup-Missing") ?? "0");
      const deals = response.headers.get("X-Backup-Deals") ?? "0";
      if (missing > 0) {
        toast.success(`Архив скачан: ${deals} сделок. Часть файлов на диске не найдена, они отмечены в backup.json`);
      } else {
        toast.success(`Архив скачан: ${deals} сделок`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось создать резервную копию");
    } finally {
      setDownloading(false);
    }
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
          <Button type="button" onClick={() => void download()} disabled={downloading || restoring}>
            {downloading ? <Loader2 className="animate-spin" /> : <Download />}
            Скачать архив
          </Button>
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
