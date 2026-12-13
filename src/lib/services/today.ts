import { DealStageType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthUser, ROLES } from "@/lib/permissions";
import { buildManagerDealsWhere } from "@/lib/services/deal-access";
import { listTodayReminders } from "@/lib/services/reminders";

const LIST_LIMIT = 20;
const STALE_DAYS = 7;
const COMMENT_HOURS = 48;
const ARRIVAL_DAYS = 3;

const dealSelect = {
  id: true,
  clientName: true,
  vin: true,
  carBrand: true,
  carModel: true,
  currentStage: true,
  stageEnteredAt: true,
  expectedArrival: true,
} as const;

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

async function dealAccessWhere(user: AuthUser): Promise<Prisma.DealWhereInput> {
  if (user.role === ROLES.ADMIN) {
    return { companyId: user.companyId };
  }
  if (user.role === ROLES.MANAGER) {
    return { AND: [{ companyId: user.companyId }, await buildManagerDealsWhere(user)] };
  }
  throw new Error("FORBIDDEN");
}

export async function getTodayBoard(user: AuthUser) {
  if (user.role === ROLES.CLIENT || user.role === ROLES.VIEWER) {
    throw new Error("FORBIDDEN");
  }

  const access = await dealAccessWhere(user);
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000);
  const commentsSince = new Date(now.getTime() - COMMENT_HOURS * 60 * 60 * 1000);
  const arrivalEnd = endOfDay(new Date(now.getTime() + ARRIVAL_DAYS * 24 * 60 * 60 * 1000));
  const openStage = { currentStage: { not: DealStageType.DELIVERY } };

  const [reminders, staleDeals, comments, arrivals] = await Promise.all([
    listTodayReminders(user),
    prisma.deal.findMany({
      where: {
        AND: [access, openStage, { stageEnteredAt: { lt: staleBefore } }],
      },
      orderBy: { stageEnteredAt: "asc" },
      take: LIST_LIMIT,
      select: dealSelect,
    }),
    prisma.comment.findMany({
      where: {
        authorId: { not: user.id },
        createdAt: { gte: commentsSince },
        deal: access,
      },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
      select: {
        id: true,
        text: true,
        createdAt: true,
        author: { select: { name: true } },
        deal: { select: { id: true, clientName: true, vin: true } },
      },
    }),
    prisma.deal.findMany({
      where: {
        AND: [
          access,
          openStage,
          { expectedArrival: { gte: startOfDay(now), lte: arrivalEnd } },
        ],
      },
      orderBy: { expectedArrival: "asc" },
      take: LIST_LIMIT,
      select: dealSelect,
    }),
  ]);

  return {
    generatedAt: now.toISOString(),
    reminders: reminders.slice(0, LIST_LIMIT),
    staleDeals,
    comments: comments.map((comment) => ({
      id: comment.id,
      text: comment.text,
      createdAt: comment.createdAt,
      authorName: comment.author.name,
      dealId: comment.deal.id,
      clientName: comment.deal.clientName,
      vin: comment.deal.vin,
    })),
    arrivals,
  };
}
