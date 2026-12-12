import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSearchVariantDescription,
  carYearFromCalculatorAge,
  estimateBodyFromCalcInput,
  parseOfferCalcPayload,
} from "@/lib/calculator/offer-to-search";
import type { CustomsCalculatorInput } from "@/lib/customs-calculator";

function sampleInput(overrides: Partial<CustomsCalculatorInput> = {}): CustomsCalculatorInput {
  return {
    importer: "personal",
    age: "under3",
    engine: "petrol",
    powerHp: 249,
    volumeCc: 1500,
    price: 180000,
    currency: "CNY",
    rates: { USD: 90, EUR: 100, CNY: 12, KRW: 0.07 },
    ...overrides,
  };
}

describe("carYearFromCalculatorAge", () => {
  it("maps each calculator age bucket to a year in that bucket", () => {
    assert.equal(carYearFromCalculatorAge("new", 2026), 2026);
    assert.equal(carYearFromCalculatorAge("under3", 2026), 2025);
    assert.equal(carYearFromCalculatorAge("from3to5", 2026), 2022);
    assert.equal(carYearFromCalculatorAge("from5to7", 2026), 2020);
    assert.equal(carYearFromCalculatorAge("over7", 2026), 2016);
  });
});

describe("estimateBodyFromCalcInput", () => {
  it("returns null without a positive price and power", () => {
    assert.equal(estimateBodyFromCalcInput(null), null);
    assert.equal(estimateBodyFromCalcInput(sampleInput({ price: 0 })), null);
    assert.equal(estimateBodyFromCalcInput(sampleInput({ powerHp: 0 })), null);
  });

  it("keeps engine, category and expenses from the calculator", () => {
    const body = estimateBodyFromCalcInput(
      sampleInput({
        engine: "electric",
        vehicleCategory: "n1g",
        gvwKg: 2800,
        volumeCc: 0,
        chinaExpensesCny: 12000,
      }),
    );
    assert.ok(body);
    assert.equal(body.price, 180000);
    assert.equal(body.currency, "CNY");
    assert.equal(body.engine, "electric");
    assert.equal(body.vehicleCategory, "n1g");
    assert.equal(body.gvwKg, 2800);
    assert.equal(body.volumeCc, 0);
    assert.equal(body.chinaExpensesCny, 12000);
    assert.equal(body.carYear, carYearFromCalculatorAge("under3"));
  });

  it("prefers the offer year over the calculator age bucket", () => {
    const body = estimateBodyFromCalcInput(sampleInput({ age: "over7" }), 2024);
    assert.ok(body);
    assert.equal(body.carYear, 2024);
  });
});

describe("parseOfferCalcPayload", () => {
  it("reads JSON from the form field", () => {
    const body = parseOfferCalcPayload(JSON.stringify(sampleInput()));
    assert.ok(body);
    assert.equal(body.powerHp, 249);
  });

  it("rejects empty or broken JSON", () => {
    assert.equal(parseOfferCalcPayload(""), null);
    assert.equal(parseOfferCalcPayload("{"), null);
    assert.equal(parseOfferCalcPayload(null), null);
  });
});

describe("buildSearchVariantDescription", () => {
  it("joins title, mileage, equipment, comment and source", () => {
    const text = buildSearchVariantDescription({
      vehicleTitle: "Li L9",
      mileageKm: 49000,
      carYear: 2024,
      equipment: [{ label: "LiDAR" }, { label: "Панорамная крыша" }],
      description: "Один хозяин",
      sourceUrl: "https://example.com/car",
      totalLabel: "2 400 000 ₽",
      includeTotal: false,
    });
    assert.match(text, /^Li L9/);
    assert.match(text, /Год выпуска: 2024\sг\./);
    assert.match(text, /Пробег: 49\s000\sкм/);
    assert.match(text, /Комплектация:\n• LiDAR\n• Панорамная крыша/);
    assert.match(text, /Один хозяин/);
    assert.match(text, /Источник: https:\/\/example.com\/car/);
    assert.equal(text.includes("Итого"), false);
  });

  it("adds the total only when asked", () => {
    const withTotal = buildSearchVariantDescription({
      vehicleTitle: "Li L9",
      totalLabel: "2 400 000 ₽",
      includeTotal: true,
    });
    assert.match(withTotal, /Итого: 2 400 000 ₽/);
  });
});
