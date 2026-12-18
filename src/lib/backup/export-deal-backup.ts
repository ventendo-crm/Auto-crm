import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { isLocalUploadUrl, localUploadFilePath } from "@/lib/storage/local-uploads";
import { headStoredMediaSize } from "@/lib/storage/media-storage";
import { getObjectStream } from "@/lib/storage/minio";
import {
  BackupStoredFile,
  DealBackupDocument,
  DealBackupSource,
  ResolveBackupFile,
  buildDealBackupDocument,
} from "@/lib/backup/deal-backup-document";
import { ZIP32_LIMIT, ZipEntrySource, createStoredZipStream, storedZipByteLength } from "@/lib/backup/zip-store";

const userSelect = { select: { id: true, name: true, email: true } } as const;

const mediaInclude = { include: { uploadedBy: userSelect } } as const;

export async function createCompanyDealBackup(
  companyId: string,
  exportedAt = new Date(),
): Promise<{ fileName: string; document: DealBackupDocument; stream: Readable; byteLength: number }> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true },
  });
  if (!company) {
    throw new Error("Not found");
  }

  const deals = await prisma.deal.findMany({
    where: { companyId },
    orderBy: { createdAt: "asc" },
    include: {
      manager: userSelect,
      clientUser: userSelect,
      managerAssignments: {
        include: { manager: userSelect },
        orderBy: { createdAt: "asc" },
      },
      documents: { include: { uploadedBy: userSelect }, orderBy: { type: "asc" } },
      comments: { include: { author: userSelect }, orderBy: { createdAt: "asc" } },
      stageHistory: { include: { changedBy: userSelect }, orderBy: { createdAt: "asc" } },
      tasks: {
        include: { createdBy: userSelect, media: mediaInclude },
        orderBy: { createdAt: "asc" },
      },
      shipment: true,
      reminders: { orderBy: { dueDate: "asc" } },
      colleagueRequests: {
        include: { author: userSelect, assignee: userSelect },
        orderBy: { createdAt: "asc" },
      },
      additionalOptions: { include: { updatedBy: userSelect }, orderBy: { createdAt: "asc" } },
      expenses: { orderBy: { sortOrder: "asc" } },
      customsEstimates: { include: { createdBy: userSelect }, orderBy: { createdAt: "asc" } },
      searchProcessEntries: {
        orderBy: { sortOrder: "asc" },
        include: {
          media: mediaInclude,
          customsEstimate: { include: { createdBy: userSelect } },
          catalogVehicle: {
            select: {
              id: true,
              titleRu: true,
              titleZh: true,
              brand: true,
              model: true,
              carYear: true,
              vin: true,
            },
          },
        },
      },
      importProcessEntries: {
        orderBy: { sortOrder: "asc" },
        include: { media: mediaInclude },
      },
      carCarrierTrackingPoints: {
        orderBy: { sortOrder: "asc" },
        include: { media: mediaInclude },
      },
      media: { ...mediaInclude, orderBy: { uploadedAt: "asc" } },
    },
  });

  const planned = new Map<string, { storedKey: string; size: number }>();
  const resolveFile: ResolveBackupFile = async (request) => {
    if (!request.storedKey) {
      return missingFile(request.fileName);
    }

    const already = planned.get(request.zipPath);
    if (already) {
      return presentFile(request.zipPath, request.fileName, already.size);
    }

    const size = await headStoredMediaSize(request.storedKey);
    if (size == null) {
      return missingFile(request.fileName);
    }
    if (size >= ZIP32_LIMIT) {
      throw new Error("Один из файлов больше 4 ГБ, такой архив пока не собирается");
    }

    planned.set(request.zipPath, { storedKey: request.storedKey, size });
    return presentFile(request.zipPath, request.fileName, size);
  };

  const document = await buildDealBackupDocument({
    company,
    exportedAt: exportedAt.toISOString(),
    deals: serialize(deals) as unknown as DealBackupSource[],
    resolveFile,
  });

  const json = Buffer.from(`${JSON.stringify(document, null, 2)}\n`, "utf8");
  let total = json.length;
  const entries: ZipEntrySource[] = [
    {
      name: "backup.json",
      size: json.length,
      open: () => Readable.from([json]),
    },
  ];

  for (const [name, item] of [...planned.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    total += item.size;
    if (total >= ZIP32_LIMIT) {
      throw new Error("Архив больше 4 ГБ. Напишите, если нужна копия по частям");
    }
    entries.push({
      name,
      size: item.size,
      open: () => openStoredFile(item.storedKey),
    });
  }

  const day = exportedAt.toISOString().slice(0, 10);
  return {
    fileName: `deals-backup-${day}.zip`,
    document,
    byteLength: storedZipByteLength(entries),
    stream: createStoredZipStream(entries, exportedAt),
  };
}

function missingFile(fileName: string): BackupStoredFile {
  return { path: null, fileName, size: null, missing: true };
}

function presentFile(path: string, fileName: string, size: number): BackupStoredFile {
  return { path, fileName, size, missing: false };
}

async function openStoredFile(storedKey: string): Promise<Readable> {
  if (isLocalUploadUrl(storedKey)) {
    return createReadStream(localUploadFilePath(storedKey));
  }

  const object = await getObjectStream(storedKey);
  return Readable.fromWeb(object.body as import("node:stream/web").ReadableStream<Uint8Array>);
}
