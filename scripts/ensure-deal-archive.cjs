/**
 * Создаёт колонку архива сделок до старта сайта.
 * Запускается из docker/entrypoint.sh. Повторный запуск безопасен.
 */
const { PrismaClient } = require("@prisma/client");

const STATEMENTS = [
  `ALTER TABLE "deals" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3)`,
  `CREATE INDEX IF NOT EXISTS "deals_companyId_archivedAt_idx" ON "deals"("companyId", "archivedAt")`,
];

async function main() {
  const prisma = new PrismaClient();
  try {
    for (const sql of STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
    }
    const rows = await prisma.$queryRawUnsafe(
      `SELECT 1 AS ok FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'deals' AND column_name = 'archivedAt'`,
    );
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error("Колонка deals.archivedAt не появилась после ALTER TABLE");
    }
    console.log("[auto-crm] deal archive column is present");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[auto-crm] failed to add deal archive column:", error);
  process.exit(1);
});
