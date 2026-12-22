/**
 * Добавляет значение PDF в enum MediaType до старта сайта.
 * Запускается из docker/entrypoint.sh. Повторный запуск безопасен.
 */
const { PrismaClient } = require("@prisma/client");

async function main() {
  const prisma = new PrismaClient();
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "MediaType" ADD VALUE IF NOT EXISTS 'PDF'`);
    const rows = await prisma.$queryRawUnsafe(
      `SELECT 1 AS ok
       FROM pg_enum e
       JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = 'MediaType' AND e.enumlabel = 'PDF'`,
    );
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error("Значение MediaType.PDF не появилось после ALTER TYPE");
    }
    console.log("[auto-crm] MediaType PDF is present");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[auto-crm] failed to add MediaType PDF:", error);
  process.exit(1);
});
