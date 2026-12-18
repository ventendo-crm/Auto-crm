ALTER TABLE "deals" ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "deals_companyId_archivedAt_idx" ON "deals"("companyId", "archivedAt");
