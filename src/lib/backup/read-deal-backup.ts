import { DealStageType } from "@prisma/client";
import {
  BackupStoredFile,
  DEAL_BACKUP_FORMAT,
  DEAL_BACKUP_VERSION,
  DealBackupDocument,
} from "@/lib/backup/deal-backup-document";
import { assertSafeZipPath, readStoredZip } from "@/lib/backup/zip-store";

const MAX_BACKUP_BYTES = 100 * 1024 * 1024;
const STAGES = new Set<string>(Object.values(DealStageType));

export type DealBackupArchive = {
  document: DealBackupDocument;
  files: Map<string, Buffer>;
};

export async function readDealBackupArchive(buffer: Buffer): Promise<DealBackupArchive> {
  if (buffer.length > MAX_BACKUP_BYTES) {
    throw new Error("Архив больше 100 МБ");
  }

  let packed: Map<string, Buffer>;
  try {
    packed = await readStoredZip(buffer);
  } catch {
    throw new Error("Не удалось прочитать архив. Нужен ZIP из Настройки → Резервная копия");
  }

  const raw = packed.get("backup.json");
  if (!raw) {
    throw new Error("В архиве нет backup.json");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new Error("backup.json повреждён");
  }

  const document = parseDealBackupDocument(parsed);
  for (const deal of document.deals) {
    visitStoredFiles(deal, (file) => {
      if (!file || file.missing || !file.path) return;
      assertSafeZipPath(file.path);
      if (!file.path.startsWith("files/")) {
        throw new Error("Недопустимый путь файла в архиве");
      }
      if (!packed.has(file.path)) {
        throw new Error("В архиве не хватает файла");
      }
    });
  }

  return { document, files: packed };
}

function parseDealBackupDocument(value: unknown): DealBackupDocument {
  if (!isRecord(value)) {
    throw new Error("backup.json повреждён");
  }
  if (value.format !== DEAL_BACKUP_FORMAT) {
    throw new Error("Это не резервная копия сделок");
  }
  if (value.version !== DEAL_BACKUP_VERSION) {
    throw new Error("Эта копия сделана в другой версии CRM");
  }
  if (!isRecord(value.company) || typeof value.company.name !== "string") {
    throw new Error("В копии не указана компания");
  }
  if (!Array.isArray(value.deals)) {
    throw new Error("В копии нет списка сделок");
  }

  for (const deal of value.deals) {
    if (!isRecord(deal) || typeof deal.id !== "string" || typeof deal.clientName !== "string") {
      throw new Error("В копии повреждена сделка");
    }
    if (typeof deal.currentStage !== "string" || !STAGES.has(deal.currentStage)) {
      throw new Error("В копии указан неизвестный этап сделки");
    }
  }

  return value as DealBackupDocument;
}

function visitStoredFiles(deal: DealBackupDocument["deals"][number], visit: (file: BackupStoredFile | null | undefined) => void) {
  for (const document of deal.documents ?? []) visit(document.file);
  for (const task of deal.tasks ?? []) {
    for (const media of task.media ?? []) visitMedia(media, visit);
  }
  for (const entry of deal.searchProcessEntries ?? []) {
    for (const media of entry.media ?? []) visitMedia(media, visit);
  }
  for (const entry of deal.importProcessEntries ?? []) {
    for (const media of entry.media ?? []) visitMedia(media, visit);
  }
  for (const point of deal.carCarrierTrackingPoints ?? []) {
    for (const media of point.media ?? []) visitMedia(media, visit);
  }
  for (const media of deal.media ?? []) visitMedia(media, visit);
}

function visitMedia(
  media: { file: BackupStoredFile; thumbnail: BackupStoredFile | null },
  visit: (file: BackupStoredFile | null | undefined) => void,
) {
  visit(media.file);
  if (media.thumbnail && media.thumbnail.path !== media.file.path) {
    visit(media.thumbnail);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
