import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { createCompanyDealBackup } from "@/lib/backup/export-deal-backup";
import { restoreCompanyDealBackup } from "@/lib/backup/restore-deal-backup";
import { assertAllowed, withAuth } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { createAuditLog } from "@/lib/services/audit";
import { uploadContentDisposition } from "@/lib/storage/local-uploads";
import { canExportDealBackup, canRestoreDealBackup } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, { user }) => {
  assertAllowed(canExportDealBackup(user.role));

  const backup = await createCompanyDealBackup(user.companyId);
  await createAuditLog({
    userId: user.id,
    companyId: user.companyId,
    entity: "Company",
    entityId: user.companyId,
    action: "EXPORT_DEAL_BACKUP",
    newValue: backup.document.counts,
  });

  const headers = new Headers({
    "Content-Type": "application/zip",
    "Content-Disposition": uploadContentDisposition(backup.fileName, true),
    "Content-Length": String(backup.byteLength),
    "Cache-Control": "no-store",
    "X-Accel-Buffering": "no",
    "X-Backup-Deals": String(backup.document.counts.deals),
    "X-Backup-Files": String(backup.document.counts.files),
    "X-Backup-Missing": String(backup.document.counts.missingFiles),
    "Set-Cookie": "deal-backup-ready=1; Path=/; Max-Age=120; SameSite=Lax",
  });

  return new NextResponse(Readable.toWeb(backup.stream) as ReadableStream, {
    status: 200,
    headers,
  });
});

const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

export const POST = withAuth(async (request, { user }) => {
  assertAllowed(canRestoreDealBackup(user.role));

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new Error("Файл не выбран");
  }
  if (file.size > MAX_BACKUP_BYTES) {
    throw new Error("Архив больше 100 МБ");
  }

  const result = await restoreCompanyDealBackup({
    companyId: user.companyId,
    restoredById: user.id,
    buffer: Buffer.from(await file.arrayBuffer()),
  });

  await createAuditLog({
    userId: user.id,
    companyId: user.companyId,
    entity: "Company",
    entityId: user.companyId,
    action: "RESTORE_DEAL_BACKUP",
    newValue: {
      deals: result.deals,
      documents: result.documents,
      media: result.media,
      files: result.files,
      skippedFiles: result.skippedFiles,
    },
  });

  return ok(result);
});
