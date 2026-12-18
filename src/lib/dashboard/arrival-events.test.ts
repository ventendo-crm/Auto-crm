import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DealStageType } from "@prisma/client";
import { computeArrivalEvents } from "@/lib/dashboard/arrival-events";

const deal = {
  id: "deal-1",
  clientName: "Ольга",
  carBrand: "Tesla",
  carModel: "Model S",
  vin: "VIN1",
  currentStage: DealStageType.DELIVERY,
  expectedArrival: null as Date | null,
  shipment: null as { customsCompleted: Date | null; expectedArrival: Date | null } | null,
};

describe("dashboard arrival calendar", () => {
  it("puts customs and expected arrival on the calendar", () => {
    const events = computeArrivalEvents([
      {
        ...deal,
        expectedArrival: new Date("2026-12-20T00:00:00.000Z"),
        shipment: {
          customsCompleted: new Date("2026-12-18T00:00:00.000Z"),
          expectedArrival: null,
        },
      },
    ]);

    assert.deepEqual(
      events.map((event) => event.kind),
      ["customs", "arrival"],
    );
    assert.equal(events[0].date, "2026-12-18T00:00:00.000Z");
    assert.equal(events[1].date, "2026-12-20T00:00:00.000Z");
  });

  it("keeps one arrival when the deal and logistics dates match", () => {
    const day = new Date("2026-12-22T00:00:00.000Z");
    const events = computeArrivalEvents([
      {
        ...deal,
        expectedArrival: day,
        shipment: { customsCompleted: null, expectedArrival: new Date(day) },
      },
    ]);

    assert.equal(events.length, 1);
    assert.equal(events[0].kind, "arrival");
  });

  it("shows both arrival days when the dates differ", () => {
    const events = computeArrivalEvents([
      {
        ...deal,
        expectedArrival: new Date("2026-12-24T00:00:00.000Z"),
        shipment: {
          customsCompleted: null,
          expectedArrival: new Date("2026-12-21T00:00:00.000Z"),
        },
      },
    ]);

    assert.equal(events.filter((event) => event.kind === "arrival").length, 2);
  });
});
