"use client";

import { CheckCircle2, Download, FileText, Loader2, Trash2, Upload, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { MobileCameraButton } from "@/components/media/mobile-camera-button";
import { Button } from "@/components/ui/button";
import { isPhoneLayout, rememberOffline } from "@/lib/mobile-offline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { api } from "@/lib/api-client";
import { getDocumentLabel, documentTypesForDealGroup } from "@/lib/company-workspace/helpers";
import type { DocumentGroup } from "@/lib/company-workspace/types";
import {
  DOCUMENT_STATUS_LABELS,
  PASSPORT_DOCUMENT_TYPES,
  PASSPORT_FILE_LABELS,
  PASSPORT_NOTARIZED_COPY_DOCUMENT_TYPES,
} from "@/lib/constants";
import { canDeleteDealDocuments, canUploadDealDocuments, getClientRoleName } from "@/lib/permissions";
import { DocumentItem } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

const ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,application/pdf,image/jpeg,image/png,image/webp";

const statusColors = {
  MISSING: "bg-muted text-muted-foreground",
  RECEIVED:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  VERIFIED:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
};

function getFileNameFromUrl(fileUrl: string): string {
  const segment = fileUrl.split("?")[0].split("/").pop() ?? "document";
  const match = segment.match(/^\d+-(.+)$/);
  return match?.[1] ?? segment;
}

function isLocalUpload(fileUrl: string): boolean {
  return fileUrl.startsWith("/api/uploads/");
}

function getDocumentFileUrl(dealId: string, type: string, download: boolean): string {
  const base = `/api/deals/${dealId}/documents/${encodeURIComponent(type)}/file`;
  return download ? `${base}?download=1` : base;
}

function getDownloadUrl(dealId: string, type: string, fileUrl: string): string {
  return isLocalUpload(fileUrl) ? getDocumentFileUrl(dealId, type, true) : fileUrl;
}

type DisplayEntry =
  | { kind: "single"; type: string }
  | { kind: "passport" }
  | { kind: "passportNotarizedCopy" };

function buildDisplayEntries(types: readonly string[]): DisplayEntry[] {
  const entries: DisplayEntry[] = [];

  for (const type of types) {
    if (type === "PASSPORT_2" || type === "PASSPORT_NOTARIZED_COPY_2") continue;
    if (type === "PASSPORT") {
      entries.push({ kind: "passport" });
      continue;
    }
    if (type === "PASSPORT_NOTARIZED_COPY") {
      entries.push({ kind: "passportNotarizedCopy" });
      continue;
    }
    entries.push({ kind: "single", type });
  }

  return entries;
}

function documentUploadLabel(
  type: string,
  catalog: Parameters<typeof getDocumentLabel>[1] = [],
): string {
  if (type === "PASSPORT" || type === "PASSPORT_2") {
    return `${getDocumentLabel("PASSPORT", catalog)} (${PASSPORT_FILE_LABELS[type === "PASSPORT" ? 0 : 1]})`;
  }
  if (type === "PASSPORT_NOTARIZED_COPY" || type === "PASSPORT_NOTARIZED_COPY_2") {
    return `${getDocumentLabel("PASSPORT_NOTARIZED_COPY", catalog)} (${PASSPORT_FILE_LABELS[type === "PASSPORT_NOTARIZED_COPY" ? 0 : 1]})`;
  }
  return getDocumentLabel(type, catalog);
}

interface DealDocumentsProps {
  dealId: string;
  documents: DocumentItem[];
  managerId: string | null;
  managerIds?: string[];
  clientUserId?: string | null;
  title?: string;
  group?: DocumentGroup;
  documentTypes?: readonly string[];
  onUpdated?: () => void;
  canUpload?: boolean;
  canVerify?: boolean;
  canDelete?: boolean;
}

interface DocumentSlotProps {
  dealId: string;
  type: string;
  doc?: DocumentItem;
  slotLabel?: string;
  compact?: boolean;
  canUpload: boolean;
  canVerify: boolean;
  canDelete: boolean;
  uploadingType: string | null;
  statusUpdatingType: string | null;
  deletingType: string | null;
  inputRef: (el: HTMLInputElement | null) => void;
  onPickFile: () => void;
  onUpload: (type: string, file: File) => void;
  onStatusChange: (type: string, status: "RECEIVED" | "VERIFIED") => void;
  onDelete: (type: string) => void;
}

function DocumentSlot({
  dealId,
  type,
  doc,
  slotLabel,
  compact = false,
  canUpload,
  canVerify,
  canDelete,
  uploadingType,
  statusUpdatingType,
  deletingType,
  inputRef,
  onPickFile,
  onUpload,
  onStatusChange,
  onDelete,
}: DocumentSlotProps) {
  const hasFile = Boolean(doc?.fileUrl);
  const fileName = doc?.fileUrl ? getFileNameFromUrl(doc.fileUrl) : null;
  const isUploading = uploadingType === type;
  const isUpdatingStatus = statusUpdatingType === type;
  const isDeleting = deletingType === type;
  const buttonClass = compact ? "w-full" : "w-full sm:w-auto";

  return (
    <div
      className={
        compact
          ? "rounded-lg border bg-muted/10 p-3"
          : "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className={compact ? "space-y-2" : "flex min-w-0 flex-1 items-start gap-3"}>
        {!compact && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FileText className="h-5 w-5 text-muted-foreground" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">
              {slotLabel ?? documentUploadLabel(type)}
            </p>
            <Badge variant="outline" className={statusColors[doc?.status ?? "MISSING"]}>
              {DOCUMENT_STATUS_LABELS[doc?.status ?? "MISSING"]}
            </Badge>
          </div>

          {hasFile && fileName && (
            <p className="mt-1 truncate text-xs text-muted-foreground">{fileName}</p>
          )}

          {doc?.uploadedAt && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Загружен: {formatDateTime(doc.uploadedAt)}
            </p>
          )}

          {!hasFile && (
            <p className="mt-1 text-xs text-muted-foreground">Файл не загружен</p>
          )}
        </div>
      </div>

      {canUpload && (
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUpload(type, file);
          }}
        />
      )}

      <div
        className={cn(
          "grid grid-cols-2 gap-2 [&>*]:min-w-0 [&>:last-child:nth-child(odd)]:col-span-2",
          compact ? "mt-3" : "sm:flex sm:shrink-0 sm:flex-wrap sm:items-center sm:justify-end sm:[&>:last-child:nth-child(odd)]:col-span-1",
        )}
      >
        {hasFile && doc?.fileUrl && (
          <Button variant="outline" size="sm" className={buttonClass} asChild>
            <a
              href={getDownloadUrl(dealId, type, doc.fileUrl)}
              download={isLocalUpload(doc.fileUrl) ? (fileName ?? undefined) : undefined}
            >
              <Download className="h-4 w-4" />
              Скачать
            </a>
          </Button>
        )}

        {canUpload && (
          <Button
            variant={hasFile ? "outline" : "brand"}
            size="sm"
            className={buttonClass}
            disabled={isUploading}
            onClick={onPickFile}
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {hasFile ? "Заменить" : "Загрузить"}
          </Button>
        )}

        {canUpload && (
          <MobileCameraButton
            className={buttonClass}
            disabled={isUploading}
            onPick={(file) => onUpload(type, file)}
          />
        )}

        {canVerify && hasFile && doc?.status === "RECEIVED" && (
          <Button
            variant="outline"
            size="sm"
            className={buttonClass}
            disabled={isUpdatingStatus}
            onClick={() => onStatusChange(type, "VERIFIED")}
          >
            {isUpdatingStatus ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            Проверить
          </Button>
        )}

        {canVerify && hasFile && doc?.status === "VERIFIED" && (
          <Button
            variant="outline"
            size="sm"
            className={buttonClass}
            disabled={isUpdatingStatus}
            onClick={() => onStatusChange(type, "RECEIVED")}
          >
            {isUpdatingStatus ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            Снять проверку
          </Button>
        )}

        {canDelete && hasFile && (
          <Button
            variant="outline"
            size="sm"
            disabled={isDeleting || isUploading}
            className={cn(buttonClass, "text-destructive hover:text-destructive")}
            onClick={() => onDelete(type)}
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Удалить
          </Button>
        )}

      </div>
    </div>
  );
}

export function DealDocuments({
  dealId,
  documents,
  managerId,
  managerIds,
  clientUserId = null,
  title = "Документы клиента",
  group = "main",
  documentTypes,
  onUpdated,
  canUpload: canUploadProp,
  canVerify: canVerifyProp = false,
  canDelete: canDeleteProp,
}: DealDocumentsProps) {
  const { user } = useAuth();
  const { settings, documentLabel } = useCompanyWorkspace();
  const resolvedTypes = documentTypes ?? documentTypesForDealGroup(settings.documentTypes, group, documents);
  const inputRefs = useRef<Partial<Record<string, HTMLInputElement | null>>>({});
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [statusUpdatingType, setStatusUpdatingType] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<string | null>(null);

  const role = getClientRoleName(user);
  const canUpload =
    canUploadProp ??
    Boolean(
      user &&
        role &&
        canUploadDealDocuments(role, user.id, { managerId, managerIds, clientUserId }),
    );
  const canVerify = canVerifyProp;
  const canDelete =
    canDeleteProp ??
    Boolean(user && role && canDeleteDealDocuments(role, user.id, managerIds ?? (managerId ? [managerId] : [])));

  const documentsByType = Object.fromEntries(
    documents.map((doc) => [doc.type, doc]),
  ) as Partial<Record<string, DocumentItem>>;

  const displayEntries = buildDisplayEntries(resolvedTypes);

  const handleUpload = async (type: string, file: File) => {
    setUploadingType(type);
    try {
      await api.documents.upload(dealId, type, file);
      toast.success(`${documentUploadLabel(type, settings.documentTypes)} загружен`);
      onUpdated?.();
    } catch (err) {
      if (isPhoneLayout() && (err instanceof TypeError || !navigator.onLine)) {
        await rememberOffline([
          {
            label: "Фото документа",
            path: "/api/documents/upload",
            method: "POST",
            formFields: { dealId, type },
            file: { field: "file", name: file.name, type: file.type, blob: file },
          },
        ]);
        toast.message("Фото сохранится при появлении сети");
      } else {
        toast.error(err instanceof Error ? err.message : "Ошибка загрузки");
      }
    } finally {
      setUploadingType(null);
      const input = inputRefs.current[type];
      if (input) input.value = "";
    }
  };

  const handleStatusChange = async (type: string, status: "RECEIVED" | "VERIFIED") => {
    setStatusUpdatingType(type);
    try {
      await api.documents.updateStatus(dealId, type, status);
      toast.success(
        status === "VERIFIED"
          ? `${documentLabel(type)} проверен`
          : "Проверка снята",
      );
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Ошибка обновления статуса");
    } finally {
      setStatusUpdatingType(null);
    }
  };

  const handleDelete = async (type: string) => {
    const label = documentLabel(type);
    if (!window.confirm(`Удалить документ «${label}»?`)) {
      return;
    }

    setDeletingType(type);
    try {
      await api.documents.delete(dealId, type);
      toast.success(`${label} удалён`);
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Ошибка удаления");
    } finally {
      setDeletingType(null);
    }
  };

  const slotProps = (type: string) => ({
    dealId,
    type,
    doc: documentsByType[type],
    slotLabel: documentLabel(type),
    canUpload,
    canVerify,
    canDelete,
    uploadingType,
    statusUpdatingType,
    deletingType,
    inputRef: (el: HTMLInputElement | null) => {
      inputRefs.current[type] = el;
    },
    onPickFile: () => inputRefs.current[type]?.click(),
    onUpload: (uploadType: string, file: File) => void handleUpload(uploadType, file),
    onStatusChange: (changeType: string, status: "RECEIVED" | "VERIFIED") =>
      void handleStatusChange(changeType, status),
    onDelete: (deleteType: string) => void handleDelete(deleteType),
  });

  return (
    <Card className="border-0 shadow-card">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {displayEntries.map((entry) => {
          if (entry.kind === "passport") {
            return (
              <div key="passport" className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Паспорт</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Можно загрузить 2 файла (например, разворот и прописку)
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {PASSPORT_DOCUMENT_TYPES.map((type, index) => (
                    <DocumentSlot
                      key={type}
                      {...slotProps(type)}
                      compact
                      slotLabel={PASSPORT_FILE_LABELS[index]}
                    />
                  ))}
                </div>
              </div>
            );
          }

          if (entry.kind === "passportNotarizedCopy") {
            return (
              <div key="passportNotarizedCopy" className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Нотариально заверенная копия паспорта</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Можно загрузить 2 файла (например, разворот и прописку)
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {PASSPORT_NOTARIZED_COPY_DOCUMENT_TYPES.map((type, index) => (
                    <DocumentSlot
                      key={type}
                      {...slotProps(type)}
                      compact
                      slotLabel={PASSPORT_FILE_LABELS[index]}
                    />
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div key={entry.type} className="rounded-lg border p-4">
              <DocumentSlot {...slotProps(entry.type)} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
