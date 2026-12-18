import { DealStageType, Prisma } from "@prisma/client";
import {
  resolveOriginLabel,
  type CustomCalculatorOrigin,
} from "@/lib/customs-calculator/custom-origins";
import { buildDealManagerFilter } from "@/lib/deal-managers";
import { prisma } from "@/lib/prisma";
import { STAGE_LABELS, STAGE_ORDER } from "@/lib/constants";
import { AuthUser, ROLES } from "@/lib/permissions";
import { getCompanyCalculatorSettings } from "@/lib/services/company-calculator-settings";
import { getCompanyWorkspaceSettings } from "@/lib/services/company-workspace";
import { buildManagerDealsWhere } from "@/lib/services/deal-access";
import { DashboardChartData, DashboardData, DashboardArrivalEvent, DashboardManagerStat, DashboardStats } from "@/lib/types";

async function buildDealWhere(user: AuthUser, managerId?: string): Promise<Prisma.DealWhereInput> {
  const base: Prisma.DealWhereInput = { companyId: user.companyId, archivedAt: null };

  if (user.role === ROLES.MANAGER) {
    return { AND: [base, await buildManagerDealsWhere(user, managerId)] };
  }

  if (managerId) {
    return { AND: [base, buildDealManagerFilter(managerId)] };
  }

  return base;
}

type DealRow = {
  id: string;
  clientName: string;
  currentStage: DealStageType;
  expectedArrival: Date | null;
  actualArrival: Date | null;
  stageEnteredAt: Date;
  createdAt: Date;
  updatedAt: Date;
  prepayment: Prisma.Decimal | null;
  carBrand: string | null;
  carModel: string | null;
  vin: string;
  destinationCountry: string;
  manager: { id: string; name: string } | null;
  managerAssignments: Array<{
    managerId: string;
    manager: { id: string; name: string };
  }>;
  shipment: { customsCompleted: Date | null } | null;
};

function computeStats(deals: DealRow[]): DashboardStats {
  const now = new Date();

  const completed = deals.filter((d) => d.currentStage === DealStageType.DELIVERY).length;

  const eta = deals.filter((d) => {
    if (d.currentStage === DealStageType.DELIVERY) return false;
    if (!d.expectedArrival) return false;
    return d.expectedArrival >= now;
  }).length;

  return {
    total: deals.length,
    completed,
    eta,
  };
}

function computeCharts(
  deals: DealRow[],
  customOrigins: CustomCalculatorOrigin[] = [],
  stageLabels: Record<DealStageType, string> = STAGE_LABELS,
): DashboardChartData {
  const now = new Date();

  const byStage = STAGE_ORDER.map((stage) => ({
    stage,
    name: stageLabels[stage],
    value: deals.filter((d) => d.currentStage === stage).length,
  }));

  const etaDeals = deals
    .filter((d) => {
      if (d.currentStage === DealStageType.DELIVERY || !d.expectedArrival) return false;
      return d.expectedArrival >= now;
    })
    .sort((a, b) => a.expectedArrival!.getTime() - b.expectedArrival!.getTime())
    .slice(0, 10)
    .map((d) => ({
      dealId: d.id,
      name: d.clientName.split(" ")[0],
      clientName: d.clientName,
      days: Math.ceil((d.expectedArrival!.getTime() - now.getTime()) / 86400000),
      date: d.expectedArrival!.toISOString(),
    }));

  const weekMap = new Map<string, number>();
  for (const deal of deals) {
    if (deal.currentStage === DealStageType.DELIVERY || !deal.expectedArrival) continue;
    if (deal.expectedArrival < now) continue;

    const weekStart = new Date(deal.expectedArrival);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);
    const key = weekStart.toISOString().slice(0, 10);

    weekMap.set(key, (weekMap.get(key) ?? 0) + 1);
  }

  const etaTimeline = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 8)
    .map(([week, count]) => ({
      week,
      label: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(
        new Date(week),
      ),
      count,
    }));

  const stageBar = byStage.map((item) => ({
    stage: item.stage,
    name: item.name,
    count: item.value,
  }));

  const statusPie = [
    { name: "Завершено", value: deals.filter((d) => d.currentStage === DealStageType.DELIVERY).length },
    {
      name: "Прибытия",
      value: deals.filter((d) => {
        if (d.currentStage === DealStageType.DELIVERY || !d.expectedArrival) return false;
        return d.expectedArrival >= now;
      }).length,
    },
    {
      name: "Без даты прибытия",
      value: deals.filter(
        (d) => d.currentStage !== DealStageType.DELIVERY && !d.expectedArrival,
      ).length,
    },
  ].filter((item) => item.value > 0);

  const countryCounts = new Map<string, number>();
  for (const deal of deals) {
    const raw = deal.destinationCountry?.trim();
    if (!raw) continue;
    const label = resolveOriginLabel(raw, customOrigins);
    countryCounts.set(label, (countryCounts.get(label) ?? 0) + 1);
  }

  const countryTotal = Array.from(countryCounts.values()).reduce((sum, n) => sum + n, 0);
  const exportCountryPie = Array.from(countryCounts.entries())
    .map(([name, value]) => ({
      name,
      value,
      percent:
        countryTotal > 0 ? Math.round((value / countryTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "ru"));

  return { byStage, etaDeals, etaTimeline, stageBar, statusPie, exportCountryPie };
}

function formatCarLabel(carBrand: string | null, carModel: string | null, vin: string): string {
  const label = [carBrand, carModel].filter(Boolean).join(" ").trim();
  return label || vin;
}

function computeArrivalEvents(deals: DealRow[]): DashboardArrivalEvent[] {
  const events: DashboardArrivalEvent[] = [];

  for (const deal of deals) {
    const customsDate = deal.shipment?.customsCompleted;
    if (!customsDate) continue;

    events.push({
      dealId: deal.id,
      clientName: deal.clientName,
      carLabel: formatCarLabel(deal.carBrand, deal.carModel, deal.vin),
      vin: deal.vin,
      date: customsDate.toISOString(),
      kind: "customs",
      currentStage: deal.currentStage,
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

function computeManagerStats(deals: DealRow[]): DashboardManagerStat[] {
  const grouped = new Map<string, { managerName: string; deals: DealRow[] }>();

  for (const deal of deals) {
    const assignedManagers =
      deal.managerAssignments.length > 0
        ? deal.managerAssignments.map((assignment) => assignment.manager)
        : deal.manager
          ? [deal.manager]
          : [];

    for (const manager of assignedManagers) {
      const current = grouped.get(manager.id) ?? {
        managerName: manager.name,
        deals: [],
      };
      current.deals.push(deal);
      grouped.set(manager.id, current);
    }
  }

  return Array.from(grouped.entries())
    .map(([managerId, { managerName, deals: managerDeals }]) => ({
      managerId,
      managerName,
      stats: computeStats(managerDeals),
    }))
    .sort((a, b) => b.stats.total - a.stats.total || a.managerName.localeCompare(b.managerName, "ru"));
}

export async function getDashboardData(
  user: AuthUser,
  managerId?: string,
): Promise<DashboardData> {
  if (user.role === ROLES.CLIENT) {
    throw new Error("Forbidden");
  }

  const effectiveManagerId = user.role === ROLES.ADMIN ? managerId : undefined;

  const deals = await prisma.deal.findMany({
    where: await buildDealWhere(user, effectiveManagerId),
    select: {
      id: true,
      clientName: true,
      currentStage: true,
      expectedArrival: true,
      actualArrival: true,
      stageEnteredAt: true,
      createdAt: true,
      updatedAt: true,
      prepayment: true,
      carBrand: true,
      carModel: true,
      vin: true,
      destinationCountry: true,
      manager: { select: { id: true, name: true } },
      managerAssignments: {
        select: {
          managerId: true,
          manager: { select: { id: true, name: true } },
        },
      },
      shipment: {
        select: { customsCompleted: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const calculatorSettings = await getCompanyCalculatorSettings(user.companyId);
  const workspace = await getCompanyWorkspaceSettings(user.companyId);
  const stats = computeStats(deals);
  const charts = computeCharts(deals, calculatorSettings.customOrigins, workspace.stageLabels);
  const arrivalEvents = computeArrivalEvents(deals);

  const recentDeals = deals.slice(0, 8).map((d) => ({
    id: d.id,
    clientName: d.clientName,
    vin: d.vin,
    carBrand: d.carBrand,
    carModel: d.carModel,
    currentStage: d.currentStage,
    expectedArrival: d.expectedArrival?.toISOString() ?? null,
    prepayment: d.prepayment ? Number(d.prepayment) : null,
    updatedAt: d.updatedAt.toISOString(),
    manager: d.manager,
  }));

  const managerStats =
    user.role === ROLES.ADMIN && !effectiveManagerId
      ? computeManagerStats(deals)
      : undefined;

  return { stats, charts, arrivalEvents, recentDeals, managerStats };
}
