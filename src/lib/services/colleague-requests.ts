import { prisma } from "@/lib/prisma";
import { colleagueRequestKindLabel } from "@/lib/colleague-requests";
import { getDealManagerIds } from "@/lib/deal-managers";
import { AuthUser, ROLES, canUpdateDeal, canViewDeal } from "@/lib/permissions";
import { notifyColleagueRequest } from "@/lib/services/notifications";
import { createColleagueRequestSchema } from "@/lib/validators/colleague-request";
import { z } from "zod";

type CreateInput = z.infer<typeof createColleagueRequestSchema>;

const requestInclude = {
  author: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
} as const;

async function loadDeal(dealId: string, companyId: string) {
  return prisma.deal.findFirst({
    where: { id: dealId, companyId },
    select: {
      id: true,
      companyId: true,
      clientName: true,
      clientUserId: true,
      managerId: true,
      managerAssignments: { select: { managerId: true } },
    },
  });
}

export async function listColleagueRequests(user: AuthUser, dealId: string) {
  const deal = await loadDeal(dealId, user.companyId);
  if (!deal) throw new Error("NOT_FOUND");
  if (!canViewDeal(user.role, user.id, deal)) throw new Error("FORBIDDEN");

  return prisma.dealColleagueRequest.findMany({
    where: { dealId },
    include: requestInclude,
    orderBy: { createdAt: "desc" },
  });
}

export async function createColleagueRequest(user: AuthUser, dealId: string, input: CreateInput) {
  const deal = await loadDeal(dealId, user.companyId);
  if (!deal) throw new Error("NOT_FOUND");
  if (!canUpdateDeal(user.role, user.id, deal)) throw new Error("FORBIDDEN");

  const managerIds = getDealManagerIds(deal);
  if (!managerIds.includes(input.assigneeId) || input.assigneeId === user.id) {
    throw new Error("Выберите другого менеджера этой сделки");
  }

  const request = await prisma.dealColleagueRequest.create({
    data: {
      dealId,
      authorId: user.id,
      assigneeId: input.assigneeId,
      kind: input.kind,
      message: input.message,
    },
    include: requestInclude,
  });

  await notifyColleagueRequest({
    dealId,
    companyId: deal.companyId,
    clientName: deal.clientName,
    authorName: user.name,
    assigneeId: input.assigneeId,
    kindLabel: input.kind === "CUSTOM" ? input.message : colleagueRequestKindLabel(input.kind),
    message: input.kind === "CUSTOM" ? "" : input.message,
  });

  return request;
}

export async function completeColleagueRequest(user: AuthUser, dealId: string, requestId: string) {
  const deal = await loadDeal(dealId, user.companyId);
  if (!deal) throw new Error("NOT_FOUND");
  if (!canViewDeal(user.role, user.id, deal)) throw new Error("FORBIDDEN");

  const current = await prisma.dealColleagueRequest.findFirst({
    where: { id: requestId, dealId },
  });
  if (!current) throw new Error("NOT_FOUND");
  if (user.role !== ROLES.ADMIN && current.assigneeId !== user.id) {
    throw new Error("FORBIDDEN");
  }
  if (current.status === "DONE") {
    return prisma.dealColleagueRequest.findFirstOrThrow({
      where: { id: requestId },
      include: requestInclude,
    });
  }

  return prisma.dealColleagueRequest.update({
    where: { id: requestId },
    data: { status: "DONE", completedAt: new Date() },
    include: requestInclude,
  });
}
