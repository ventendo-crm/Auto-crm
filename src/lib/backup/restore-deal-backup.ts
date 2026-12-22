import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DealStageType,
  DocumentStatus,
  MediaType,
  Prisma,
} from "@prisma/client";
import { syncDealManagerAssignments } from "@/lib/deal-managers";
import {
  computeStageReminderNextAt,
  isStageReminderTimeZone,
} from "@/lib/preparation-reminders/message";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/permissions";
import { readDealBackupArchive } from "@/lib/backup/read-deal-backup";
import {
  BackupMedia,
  BackupStoredFile,
  BackupUserRef,
  DealBackupDocument,
} from "@/lib/backup/deal-backup-document";
import { isLocalUploadUrl, localUploadFilePath, localUploadsDir } from "@/lib/storage/local-uploads";
import { removeMediaFile, storeMediaFile } from "@/lib/storage/media-storage";
import { guessMediaContentType } from "@/lib/validators/media";

type BackupDeal = DealBackupDocument["deals"][number];

type CompanyUser = {
  id: string;
  email: string;
  role: string;
};

type WrittenFile =
  | { kind: "document"; fileUrl: string }
  | { kind: "media"; fileUrl: string; thumbnailUrl: string | null };

type StoredDocument = {
  fileUrl: string | null;
  uploadedAt: Date | null;
};

type StoredMedia = {
  id: string;
  fileUrl: string;
  thumbnailUrl: string | null;
  size: number;
};

export type DealBackupRestoreResult = {
  deals: number;
  documents: number;
  media: number;
  files: number;
  skippedFiles: number;
  skippedColleagueRequests: number;
  dealIds: string[];
};

export async function restoreCompanyDealBackup(input: {
  companyId: string;
  restoredById: string;
  buffer: Buffer;
}): Promise<DealBackupRestoreResult> {
  const { document, files } = await readDealBackupArchive(input.buffer);
  const companyUsers = await prisma.user.findMany({
    where: { companyId: input.companyId },
    select: { id: true, email: true, role: { select: { name: true } } },
  });
  const users: CompanyUser[] = companyUsers.map((user) => ({
    id: user.id,
    email: user.email,
    role: user.role.name,
  }));
  if (!users.some((user) => user.id === input.restoredById)) {
    throw new Error("Not found");
  }

  const catalogIds = document.deals.flatMap((deal) =>
    (deal.searchProcessEntries ?? [])
      .map((entry) => entry.catalogVehicle?.id)
      .filter((id): id is string => Boolean(id)),
  );
  const catalogVehicles =
    catalogIds.length === 0
      ? []
      : await prisma.catalogVehicle.findMany({
          where: { companyId: input.companyId, id: { in: catalogIds } },
          select: { id: true },
        });
  const catalogInCompany = new Set(catalogVehicles.map((vehicle) => vehicle.id));

  const newDealIds = new Map(document.deals.map((deal) => [deal.id, randomUUID()]));
  const written: WrittenFile[] = [];
  try {
    const storedDocuments = new Map<string, StoredDocument>();
    const storedMedia = new Map<string, StoredMedia>();
    let skippedFiles = 0;
    let savedFiles = 0;

    for (const deal of document.deals) {
      for (const documentRow of deal.documents ?? []) {
        const bytes = bytesFor(files, documentRow.file);
        if (!bytes) {
          if (documentRow.file?.missing) skippedFiles += 1;
          storedDocuments.set(documentRow.id, { fileUrl: null, uploadedAt: null });
          continue;
        }
        const fileUrl = await storeRestoredDocument(documentRow.file.fileName || documentRow.type, bytes);
        written.push({ kind: "document", fileUrl });
        storedDocuments.set(documentRow.id, {
          fileUrl,
          uploadedAt: dateOrNull(documentRow.uploadedAt) ?? new Date(),
        });
        savedFiles += 1;
      }

      for (const media of collectMedia(deal)) {
        if (storedMedia.has(media.id)) continue;
        const bytes = bytesFor(files, media.file);
        if (!bytes) {
          skippedFiles += 1;
          continue;
        }
        const mediaId = randomUUID();
        const saved = await storeMediaFile({
          dealId: newDealIds.get(deal.id) ?? deal.id,
          mediaId,
          fileName: safeFileName(media.fileName || "file"),
          buffer: bytes,
          contentType: guessMediaContentType(media.fileName || "file"),
          mediaType:
            media.type === MediaType.VIDEO || media.type === MediaType.PDF
              ? media.type
              : MediaType.PHOTO,
        });
        written.push({
          kind: "media",
          fileUrl: saved.fileKey,
          thumbnailUrl: saved.thumbnailKey,
        });
        storedMedia.set(media.id, {
          id: mediaId,
          fileUrl: saved.fileKey,
          thumbnailUrl: saved.thumbnailKey,
          size: bytes.length,
        });
        savedFiles += 1;
      }
    }

    const now = new Date();
    return await prisma.$transaction(
      async (tx) => {
        const dealIds: string[] = [];
        let documents = 0;
        let media = 0;
        let skippedColleagueRequests = 0;

        for (const deal of document.deals) {
          const dealId = newDealIds.get(deal.id);
          if (!dealId) {
            throw new Error("В копии повреждена сделка");
          }
          const managerIds = staffIds(deal, users);
          const created = await tx.deal.create({
            data: {
              id: dealId,
              companyId: input.companyId,
              clientName: text(deal.clientName, "Без имени"),
              phone: textOrNull(deal.phone),
              email: textOrNull(deal.email),
              vin: text(deal.vin, ""),
              carBrand: textOrNull(deal.carBrand),
              carModel: textOrNull(deal.carModel),
              carYear: intOrNull(deal.carYear),
              purchasePrice: decimalOrNull(deal.purchasePrice),
              prepayment: decimalOrNull(deal.prepayment),
              balance: decimalOrNull(deal.balance),
              destinationCity: text(deal.destinationCity, ""),
              destinationCountry: text(deal.destinationCountry, ""),
              customFields: jsonObject(deal.customFields),
              managerId: managerIds[0] ?? null,
              currentStage: deal.currentStage as DealStageType,
              stageEnteredAt: requiredDate(deal.stageEnteredAt, now),
              stageReminderEnabled: Boolean(deal.stageReminderEnabled),
              stageReminderIntervalDays: positiveInt(deal.stageReminderIntervalDays, 1),
              stageReminderSendTime: clock(deal.stageReminderSendTime),
              stageReminderTimeZone: timeZone(deal.stageReminderTimeZone),
              stageReminderNextAt: nextStageReminder(deal, now),
              expectedArrival: dateOrNull(deal.expectedArrival),
              actualArrival: dateOrNull(deal.actualArrival),
              priority: positiveInt(deal.priority, 1),
              inspectionLink: textOrNull(deal.inspectionLink),
              chinaAutotecaLink: textOrNull(deal.chinaAutotecaLink),
              searchProcessExchangeRate: decimalOrNull(deal.searchProcessExchangeRate),
              importProcessEnabled: deal.importProcessEnabled !== false,
              carCarrierDestinationLat: decimalOrNull(deal.carCarrierDestinationLat),
              carCarrierDestinationLng: decimalOrNull(deal.carCarrierDestinationLng),
              carCarrierDestinationTitle: text(deal.carCarrierDestinationTitle, ""),
              createdAt: requiredDate(deal.createdAt, now),
            },
          });
          dealIds.push(created.id);

          if (managerIds.length > 0) {
            await syncDealManagerAssignments(tx, created.id, managerIds);
          }

          const seenTypes = new Set<string>();
          for (const documentRow of deal.documents ?? []) {
            if (!isDocumentType(documentRow.type) || seenTypes.has(documentRow.type)) continue;
            seenTypes.add(documentRow.type);
            const stored = storedDocuments.get(documentRow.id);
            await tx.document.create({
              data: {
                dealId: created.id,
                type: documentRow.type,
                status: documentStatus(documentRow.status, Boolean(stored?.fileUrl)),
                fileUrl: stored?.fileUrl ?? null,
                uploadedById: anyUserId(documentRow.uploadedBy, users),
                uploadedAt: stored?.fileUrl ? stored.uploadedAt : null,
              },
            });
            documents += 1;
          }

          for (const comment of deal.comments ?? []) {
            if (typeof comment.text !== "string") continue;
            await tx.comment.create({
              data: {
                dealId: created.id,
                text: comment.text,
                authorId: anyUserId(comment.author, users) ?? input.restoredById,
                createdAt: requiredDate(comment.createdAt, now),
              },
            });
          }

          for (const entry of deal.stageHistory ?? []) {
            if (!isStage(entry.fromStage) || !isStage(entry.toStage)) continue;
            await tx.stageHistory.create({
              data: {
                dealId: created.id,
                fromStage: entry.fromStage,
                toStage: entry.toStage,
                changedById: anyUserId(entry.changedBy, users) ?? input.restoredById,
                createdAt: requiredDate(entry.createdAt, now),
              },
            });
          }

          for (const task of deal.tasks ?? []) {
            const taskId = randomUUID();
            await tx.task.create({
              data: {
                id: taskId,
                dealId: created.id,
                title: text(task.title, "Задача"),
                description: textOrNull(task.description),
                link: textOrNull(task.link),
                createdById: anyUserId(task.createdBy, users) ?? input.restoredById,
                createdAt: requiredDate(task.createdAt, now),
              },
            });
            media += await createMediaRows(tx, task.media ?? [], storedMedia, users, input.restoredById, {
              dealId: created.id,
              taskId,
            });
          }

          if (deal.shipment) {
            await tx.shipment.create({
              data: {
                dealId: created.id,
                purchaseDate: dateOrNull(deal.shipment.purchaseDate),
                shippingDate: dateOrNull(deal.shipment.shippingDate),
                expectedArrival: dateOrNull(deal.shipment.expectedArrival),
                actualArrival: dateOrNull(deal.shipment.actualArrival),
                customsCompleted: dateOrNull(deal.shipment.customsCompleted),
              },
            });
          }

          for (const reminder of deal.reminders ?? []) {
            const dueDate = dateOrNull(reminder.dueDate);
            if (!dueDate || typeof reminder.title !== "string") continue;
            await tx.reminder.create({
              data: {
                dealId: created.id,
                title: reminder.title,
                dueDate,
                completed: Boolean(reminder.completed),
                notifiedAt: reminder.completed ? dateOrNull(reminder.notifiedAt) ?? now : dateOrNull(reminder.notifiedAt),
                createdAt: requiredDate(reminder.createdAt, now),
              },
            });
          }

          for (const request of deal.colleagueRequests ?? []) {
            const authorId = anyUserId(request.author, users);
            const assigneeId = anyUserId(request.assignee, users);
            if (!authorId || !assigneeId) {
              skippedColleagueRequests += 1;
              continue;
            }
            await tx.dealColleagueRequest.create({
              data: {
                dealId: created.id,
                authorId,
                assigneeId,
                kind: text(request.kind, "NOTE"),
                message: text(request.message, ""),
                status: text(request.status, "OPEN"),
                createdAt: requiredDate(request.createdAt, now),
                completedAt: dateOrNull(request.completedAt),
              },
            });
          }

          const seenOptions = new Set<string>();
          for (const option of deal.additionalOptions ?? []) {
            if (!option.optionKey || seenOptions.has(option.optionKey)) continue;
            seenOptions.add(option.optionKey);
            await tx.dealAdditionalOption.create({
              data: {
                dealId: created.id,
                optionKey: option.optionKey,
                label: textOrNull(option.label),
                groupId: textOrNull(option.groupId),
                isCustom: Boolean(option.isCustom),
                checked: Boolean(option.checked),
                updatedById: anyUserId(option.updatedBy, users),
                createdAt: requiredDate(option.createdAt, now),
              },
            });
          }

          for (const expense of deal.expenses ?? []) {
            await tx.dealExpense.create({
              data: {
                dealId: created.id,
                description: text(expense.description, ""),
                amount: decimalOrNull(expense.amount) ?? 0,
                sortOrder: intOrNull(expense.sortOrder) ?? 0,
                createdAt: requiredDate(expense.createdAt, now),
              },
            });
          }

          for (const estimate of deal.customsEstimates ?? []) {
            const total = decimalOrNull(estimate.totalWithCar);
            if (total == null) continue;
            await tx.dealCustomsEstimate.create({
              data: {
                dealId: created.id,
                createdById: anyUserId(estimate.createdBy, users) ?? input.restoredById,
                input: jsonValue(estimate.input),
                result: jsonValue(estimate.result),
                totalWithCar: total,
                note: textOrNull(estimate.note),
                createdAt: requiredDate(estimate.createdAt, now),
              },
            });
          }

          for (const entry of deal.searchProcessEntries ?? []) {
            const entryId = randomUUID();
            const catalogId =
              entry.catalogVehicle?.id && catalogInCompany.has(entry.catalogVehicle.id)
                ? entry.catalogVehicle.id
                : null;
            await tx.searchProcessEntry.create({
              data: {
                id: entryId,
                dealId: created.id,
                catalogVehicleId: catalogId,
                description: text(entry.description, ""),
                clientFeedback: textOrNull(entry.clientFeedback),
                clientFeedbackAt: dateOrNull(entry.clientFeedbackAt),
                publishedAt: dateOrNull(entry.publishedAt),
                sortOrder: intOrNull(entry.sortOrder) ?? 0,
                createdAt: requiredDate(entry.createdAt, now),
              },
            });
            media += await createMediaRows(tx, entry.media ?? [], storedMedia, users, input.restoredById, {
              dealId: created.id,
              searchProcessEntryId: entryId,
            });
            const customs = entry.customsEstimate;
            const total = customs ? decimalOrNull(customs.totalWithCar) : null;
            if (customs && total != null && decimalOrNull(customs.price) != null) {
              await tx.searchProcessEntryCustomsEstimate.create({
                data: {
                  searchProcessEntryId: entryId,
                  createdById: anyUserId(customs.createdBy, users) ?? input.restoredById,
                  price: decimalOrNull(customs.price) ?? 0,
                  currency: text(customs.currency, "CNY"),
                  powerHp: intOrNull(customs.powerHp) ?? 0,
                  volumeCc: intOrNull(customs.volumeCc) ?? 0,
                  carYear: intOrNull(customs.carYear) ?? 2000,
                  input: jsonValue(customs.input),
                  result: jsonValue(customs.result),
                  totalWithCar: total,
                  note: textOrNull(customs.note),
                  createdAt: requiredDate(customs.createdAt, now),
                },
              });
            }
          }

          for (const entry of deal.importProcessEntries ?? []) {
            const entryId = randomUUID();
            await tx.importProcessEntry.create({
              data: {
                id: entryId,
                dealId: created.id,
                description: text(entry.description, ""),
                sortOrder: intOrNull(entry.sortOrder) ?? 0,
                createdAt: requiredDate(entry.createdAt, now),
              },
            });
            media += await createMediaRows(tx, entry.media ?? [], storedMedia, users, input.restoredById, {
              dealId: created.id,
              importProcessEntryId: entryId,
            });
          }

          for (const point of deal.carCarrierTrackingPoints ?? []) {
            const latitude = decimalOrNull(point.latitude);
            const longitude = decimalOrNull(point.longitude);
            if (latitude == null || longitude == null) continue;
            const pointId = randomUUID();
            await tx.carCarrierTrackingPoint.create({
              data: {
                id: pointId,
                dealId: created.id,
                latitude,
                longitude,
                title: text(point.title, ""),
                description: text(point.description, ""),
                recordedAt: requiredDate(point.recordedAt, now),
                sortOrder: intOrNull(point.sortOrder) ?? 0,
                createdAt: requiredDate(point.createdAt, now),
              },
            });
            media += await createMediaRows(tx, point.media ?? [], storedMedia, users, input.restoredById, {
              dealId: created.id,
              carCarrierTrackingPointId: pointId,
            });
          }

          media += await createMediaRows(tx, deal.media ?? [], storedMedia, users, input.restoredById, {
            dealId: created.id,
          });
        }

        return {
          deals: dealIds.length,
          documents,
          media,
          files: savedFiles,
          skippedFiles,
          skippedColleagueRequests,
          dealIds,
        };
      },
      { timeout: 120_000 },
    );
  } catch (error) {
    await discardWritten(written);
    throw error;
  }
}

async function createMediaRows(
  tx: Prisma.TransactionClient,
  items: BackupMedia[],
  storedMedia: Map<string, StoredMedia>,
  users: CompanyUser[],
  restoredById: string,
  links: {
    dealId: string;
    taskId?: string;
    searchProcessEntryId?: string;
    importProcessEntryId?: string;
    carCarrierTrackingPointId?: string;
  },
): Promise<number> {
  let created = 0;
  for (const item of items) {
    const stored = storedMedia.get(item.id);
    if (!stored) continue;
    await tx.mediaFile.create({
      data: {
        id: stored.id,
        type:
          item.type === MediaType.VIDEO || item.type === MediaType.PDF ? item.type : MediaType.PHOTO,
        fileName: safeFileName(item.fileName || "file"),
        fileUrl: stored.fileUrl,
        thumbnailUrl: stored.thumbnailUrl,
        size: stored.size,
        dealId: links.dealId,
        taskId: links.taskId ?? null,
        searchProcessEntryId: links.searchProcessEntryId ?? null,
        importProcessEntryId: links.importProcessEntryId ?? null,
        carCarrierTrackingPointId: links.carCarrierTrackingPointId ?? null,
        uploadedById: anyUserId(item.uploadedBy, users) ?? restoredById,
        uploadedAt: requiredDate(item.uploadedAt, new Date()),
      },
    });
    created += 1;
  }
  return created;
}

function collectMedia(deal: BackupDeal): BackupMedia[] {
  return [
    ...(deal.media ?? []),
    ...(deal.tasks ?? []).flatMap((task) => task.media ?? []),
    ...(deal.searchProcessEntries ?? []).flatMap((entry) => entry.media ?? []),
    ...(deal.importProcessEntries ?? []).flatMap((entry) => entry.media ?? []),
    ...(deal.carCarrierTrackingPoints ?? []).flatMap((point) => point.media ?? []),
  ];
}

function bytesFor(files: Map<string, Buffer>, file: BackupStoredFile | null | undefined): Buffer | null {
  if (!file || file.missing || !file.path) return null;
  return files.get(file.path) ?? null;
}

function staffIds(deal: BackupDeal, users: CompanyUser[]): string[] {
  const refs = deal.managers?.length ? deal.managers : deal.manager ? [deal.manager] : [];
  const ids: string[] = [];
  for (const ref of refs) {
    const id = staffUserId(ref, users);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function staffUserId(ref: BackupUserRef | null | undefined, users: CompanyUser[]): string | null {
  const user = findUser(ref, users);
  if (!user) return null;
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.MANAGER) return null;
  return user.id;
}

function anyUserId(ref: BackupUserRef | null | undefined, users: CompanyUser[]): string | null {
  return findUser(ref, users)?.id ?? null;
}

function findUser(ref: BackupUserRef | null | undefined, users: CompanyUser[]): CompanyUser | null {
  const email = ref?.email?.trim().toLowerCase();
  if (!email) return null;
  return users.find((user) => user.email.trim().toLowerCase() === email) ?? null;
}

function nextStageReminder(deal: BackupDeal, now: Date): Date | null {
  if (!deal.stageReminderEnabled) return null;
  const stored = dateOrNull(deal.stageReminderNextAt);
  if (stored && stored.getTime() > now.getTime()) return stored;
  return computeStageReminderNextAt({
    enabled: true,
    intervalDays: positiveInt(deal.stageReminderIntervalDays, 1),
    sendTime: clock(deal.stageReminderSendTime),
    timeZone: timeZone(deal.stageReminderTimeZone),
    stage: deal.currentStage,
    now,
  });
}

async function storeRestoredDocument(fileName: string, body: Buffer): Promise<string> {
  const storedName = `${Date.now()}-${randomBytes(4).toString("hex")}-${safeFileName(fileName)}`;
  const directory = localUploadsDir();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, storedName), body);
  return `/api/uploads/${storedName}`;
}

async function discardWritten(items: WrittenFile[]) {
  await Promise.all(
    items.map(async (item) => {
      if (item.kind === "media") {
        await removeMediaFile(item.fileUrl, item.thumbnailUrl).catch(() => undefined);
        return;
      }
      if (isLocalUploadUrl(item.fileUrl)) {
        await unlink(localUploadFilePath(item.fileUrl)).catch(() => undefined);
      }
    }),
  );
}

function documentStatus(status: string, hasFile: boolean): DocumentStatus {
  if (!hasFile) return DocumentStatus.MISSING;
  if (status === DocumentStatus.VERIFIED) return DocumentStatus.VERIFIED;
  return DocumentStatus.RECEIVED;
}

function isDocumentType(value: string): boolean {
  return /^[A-Z][A-Z0-9_]{1,62}$/.test(value);
}

function isStage(value: string): value is DealStageType {
  return Object.values(DealStageType).includes(value as DealStageType);
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function intOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function positiveInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
}

function decimalOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function dateOrNull(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function requiredDate(value: unknown, fallback: Date): Date {
  return dateOrNull(value) ?? fallback;
}

function clock(value: unknown): string {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : "10:00";
}

function timeZone(value: unknown): string {
  return typeof value === "string" && isStageReminderTimeZone(value) ? value : "Europe/Moscow";
}

function jsonObject(value: unknown): Prisma.InputJsonValue {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Prisma.InputJsonValue;
  }
  return {};
}

function jsonValue(value: unknown): Prisma.InputJsonValue {
  if (value === null || value === undefined) return {};
  return value as Prisma.InputJsonValue;
}

function safeFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() || "file";
  const cleaned = base.replace(/[^\w.\-()а-яА-ЯёЁ ]+/g, "_").slice(0, 80);
  return cleaned || "file";
}
