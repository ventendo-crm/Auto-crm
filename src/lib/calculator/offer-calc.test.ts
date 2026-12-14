import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseOfferCalcInput } from "@/lib/calculator/offer-calc";

const sample = {
  importer: "personal",
  age: "from3to5",
  engine: "petrol",
  powerHp: 249,
  volumeCc: 1500,
  price: 180000,
  currency: "CNY",
  rates: { USD: 90, EUR: 100, CNY: 12, KRW: 0.07 },
  chinaExpensesCny: 12000,
};

describe("parseOfferCalcInput", () => {
  it("reads the calculator JSON that is stored with an offer", () => {
    const parsed = parseOfferCalcInput(JSON.stringify(sample));
    assert.equal(parsed?.age, "from3to5");
    assert.equal(parsed?.price, 180000);
    assert.equal(parsed?.powerHp, 249);
    assert.equal(parsed?.chinaExpensesCny, 12000);
  });

  it("accepts an already parsed object", () => {
    const parsed = parseOfferCalcInput(sample);
    assert.equal(parsed?.age, "from3to5");
    assert.equal(parsed?.currency, "CNY");
  });

  it("rejects a missing age or broken JSON", () => {
    assert.equal(parseOfferCalcInput(null), null);
    assert.equal(parseOfferCalcInput(""), null);
    assert.equal(parseOfferCalcInput("{"), null);
    assert.equal(parseOfferCalcInput({ ...sample, age: "yesterday" }), null);
    assert.equal(parseOfferCalcInput({ ...sample, rates: { USD: 90 } }), null);
  });
});
