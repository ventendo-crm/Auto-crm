-- Idempotent: archive flag on deals. Null means the card is on the dashboard.
ALTER TABLE "deals" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "deals_companyId_archivedAt_idx" ON "deals"("companyId", "archivedAt");
