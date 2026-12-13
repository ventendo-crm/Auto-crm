CREATE TABLE "deal_colleague_requests" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "deal_colleague_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "deal_colleague_requests_dealId_idx" ON "deal_colleague_requests"("dealId");
CREATE INDEX "deal_colleague_requests_assigneeId_status_idx" ON "deal_colleague_requests"("assigneeId", "status");

ALTER TABLE "deal_colleague_requests" ADD CONSTRAINT "deal_colleague_requests_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "deal_colleague_requests" ADD CONSTRAINT "deal_colleague_requests_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "deal_colleague_requests" ADD CONSTRAINT "deal_colleague_requests_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
