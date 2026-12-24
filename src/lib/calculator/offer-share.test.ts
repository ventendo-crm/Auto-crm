import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildOfferLinkCaption,
  buildSelectionLinkCaption,
  DEFAULT_OFFER_LINK_CAPTION_TEMPLATE,
  formatOfferCarYear,
  formatOfferCarYearInput,
  formatOfferMileageInput,
  formatOfferMileageKm,
  parseOfferCarYear,
  parseOfferMileageKm,
  parseOfferShareTokenFromInput,
  publicOfferFilePath,
  isOfferVideoFileName,
  offerCarsDiffer,
  offerCarsLabel,
} from "@/lib/calculator/offer-share";

describe("offer link captions", () => {
  it("keeps the company template for a single car", () => {
    assert.equal(
      buildSelectionLinkCaption({
        selectionTitle: "",
        itemCount: 1,
        firstVehicleTitle: "Li L7",
        template: DEFAULT_OFFER_LINK_CAPTION_TEMPLATE,
      }),
      buildOfferLinkCaption("Li L7", DEFAULT_OFFER_LINK_CAPTION_TEMPLATE),
    );
  });

  it("uses the selection title when several cars are shared", () => {
    assert.equal(
      buildSelectionLinkCaption({
        selectionTitle: "Для Ивана",
        itemCount: 3,
        firstVehicleTitle: "Li L7",
      }),
      'Подборка "Для Ивана"',
    );
  });

  it("formats mileage with grouped thousands and км", () => {
    assert.equal(parseOfferMileageKm("49000"), 49000);
    assert.equal(parseOfferMileageKm("49 000"), 49000);
    assert.equal(formatOfferMileageKm(49000)?.replace(/\u00a0/g, " "), "49 000 км");
    assert.equal(formatOfferMileageInput(49000), "49 000");
    assert.equal(parseOfferMileageKm(""), null);
    assert.equal(formatOfferMileageKm(null), null);
  });

  it("parses a four-digit year in the allowed range", () => {
    assert.equal(parseOfferCarYear("2024"), 2024);
    assert.equal(parseOfferCarYear(" 2024 г. "), 2024);
    assert.equal(parseOfferCarYear(2024), 2024);
    assert.equal(parseOfferCarYear("24"), null);
    assert.equal(parseOfferCarYear("1979"), null);
    assert.equal(formatOfferCarYearInput("20a2b4"), "2024");
    assert.equal(formatOfferCarYear(2024)?.replace(/\u00a0/g, " "), "2024 г.");
    assert.equal(formatOfferCarYear(null), null);
  });

  it("falls back to the car count without a selection title", () => {
    assert.equal(
      buildSelectionLinkCaption({
        itemCount: 2,
        firstVehicleTitle: "Li L7",
      }),
      "Подборка (2 авто)",
    );
  });
});

describe("offer share token from pasted text", () => {
  const token = "ab".repeat(24);

  it("accepts a raw token", () => {
    assert.equal(parseOfferShareTokenFromInput(`  ${token}  `), token);
  });

  it("accepts /o/token and a full URL", () => {
    assert.equal(parseOfferShareTokenFromInput(`/o/${token}`), token);
    assert.equal(parseOfferShareTokenFromInput(`https://importcrm.ru/o/${token}?x=1`), token);
  });

  it("rejects short or empty input", () => {
    assert.equal(parseOfferShareTokenFromInput(""), null);
    assert.equal(parseOfferShareTokenFromInput("/o/abc"), null);
  });
});

describe("offer car identity before updating a link", () => {
  it("treats the same car title as the same offer", () => {
    assert.equal(
      offerCarsDiffer(
        { selectionTitle: "", vehicleTitles: ["Toyota Bz3x"] },
        { selectionTitle: "Для клиента", vehicleTitles: ["  toyota   bz3x "] },
      ),
      false,
    );
  });

  it("asks before replacing a different car or a different set of cars", () => {
    assert.equal(
      offerCarsDiffer(
        { selectionTitle: "", vehicleTitles: ["Toyota Bz3x"] },
        { selectionTitle: "", vehicleTitles: ["Volkswagen Tharu"] },
      ),
      true,
    );
    assert.equal(
      offerCarsDiffer(
        { selectionTitle: "Для Ивана", vehicleTitles: ["Li L7"] },
        { selectionTitle: "Для Ивана", vehicleTitles: ["Li L7", "Zeekr 001"] },
      ),
      true,
    );
  });

  it("compares selection titles when car names are empty", () => {
    assert.equal(
      offerCarsDiffer(
        { selectionTitle: "Toyota", vehicleTitles: [""] },
        { selectionTitle: "Volkswagen", vehicleTitles: [null] },
      ),
      true,
    );
    assert.equal(offerCarsLabel("", ["Toyota Bz3x"]), "Toyota Bz3x");
    assert.equal(offerCarsLabel("Для Ивана", ["Li L7", "Zeekr 001"]), "Li L7, Zeekr 001");
  });
});

describe("offer video file names", () => {
  it("recognizes a video even when the public link has a revision", () => {
    assert.equal(isOfferVideoFileName("i01-photo-02.mp4"), true);
    assert.equal(isOfferVideoFileName("/api/public/offers/token/files/i01-photo-02.mov?v=1"), true);
    assert.equal(isOfferVideoFileName("i01-photo-01.jpg"), false);
  });
});

describe("publicOfferFilePath", () => {
  const token = "ab".repeat(24);

  it("appends a revision so an updated estimate is not served from cache", () => {
    assert.equal(
      publicOfferFilePath(token, "i01-estimate.jpg"),
      `/api/public/offers/${token}/files/i01-estimate.jpg`,
    );
    assert.equal(
      publicOfferFilePath(token, "i01-estimate.jpg", "2026-12-14T18:00:00.000Z"),
      `/api/public/offers/${token}/files/i01-estimate.jpg?v=2026-12-14T18%3A00%3A00.000Z`,
    );
  });
});
