import { DealStageType } from "@prisma/client";
import { DashboardArrivalEvent } from "@/lib/types";

export type ArrivalCalendarDeal = {
  id: string;
  clientName: string;
  carBrand: string | null;
  carModel: string | null;
  vin: string;
  currentStage: DealStageType;
  expectedArrival: Date | null;
  shipment: { customsCompleted: Date | null; expectedArrival: Date | null } | null;
};

function formatCarLabel(carBrand: string | null, carModel: string | null, vin: string): string {
  const label = [carBrand, carModel].filter(Boolean).join(" ").trim();
  return label || vin;
}

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function computeArrivalEvents(deals: ArrivalCalendarDeal[]): DashboardArrivalEvent[] {
  const events: DashboardArrivalEvent[] = [];

  for (const deal of deals) {
    const base = {
      dealId: deal.id,
      clientName: deal.clientName,
      carLabel: formatCarLabel(deal.carBrand, deal.carModel, deal.vin),
      vin: deal.vin,
      currentStage: deal.currentStage,
    };

    const customsDate = deal.shipment?.customsCompleted;
    if (customsDate) {
      events.push({ ...base, date: customsDate.toISOString(), kind: "customs" });
    }

    const shipmentArrival = deal.shipment?.expectedArrival ?? null;
    const dealArrival = deal.expectedArrival;
    const arrivalDates = [shipmentArrival, dealArrival].filter((date): date is Date => date != null);
    const seenDays = new Set<string>();
    for (const date of arrivalDates) {
      const day = utcDay(date);
      if (seenDays.has(day)) continue;
      seenDays.add(day);
      events.push({ ...base, date: date.toISOString(), kind: "arrival" });
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.clientName.localeCompare(b.clientName, "ru"));
}
