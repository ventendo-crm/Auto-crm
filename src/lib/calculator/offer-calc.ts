import type { CustomsCalculatorInput, RecyclingFeeYear } from "@/lib/customs-calculator/calculate";
import type {
  CarAge,
  CurrencyCode,
  DeliveryRoute,
  EngineType,
  ExchangeRates,
  ImporterType,
  OriginCountry,
  VehicleCategory,
} from "@/lib/customs-calculator/rates";
import { isVehicleCategory } from "@/lib/customs-calculator/rates";

export const OFFER_CALC_JSON_MAX = 20_000;
const EXTRA_EXPENSE_MAX = 40;

function isImporter(value: unknown): value is ImporterType {
  return value === "personal" || value === "resale" || value === "legal";
}

function isAge(value: unknown): value is CarAge {
  return (
    value === "new" ||
    value === "under3" ||
    value === "from3to5" ||
    value === "from5to7" ||
    value === "over7"
  );
}

function isEngine(value: unknown): value is EngineType {
  return value === "petrol" || value === "diesel" || value === "electric";
}

function isCurrency(value: unknown): value is CurrencyCode {
  return value === "RUB" || value === "USD" || value === "CNY" || value === "KRW";
}

function isDeliveryRoute(value: unknown): value is DeliveryRoute {
  return value === "ussuriysk" || value === "kazakhstan" || value === "vladivostok";
}

function isOriginCountry(value: unknown): value is OriginCountry {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 64 &&
    (value === "china" ||
      value === "korea" ||
      value === "kyrgyzstan" ||
      /^custom_[a-z0-9_]{1,48}$/.test(value))
  );
}

function finiteNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

function parseRates(value: unknown): ExchangeRates | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const USD = finiteNumber(raw.USD, 0.000001, 1_000_000);
  const EUR = finiteNumber(raw.EUR, 0.000001, 1_000_000);
  const CNY = finiteNumber(raw.CNY, 0.000001, 1_000_000);
  const KRW = finiteNumber(raw.KRW, 0.000001, 1_000_000);
  if (USD == null || EUR == null || CNY == null || KRW == null) return null;
  return { USD, EUR, CNY, KRW };
}

function parseExtraExpenses(value: unknown): CustomsCalculatorInput["extraExpenses"] {
  if (!Array.isArray(value)) return undefined;
  const extras: NonNullable<CustomsCalculatorInput["extraExpenses"]> = [];
  for (const entry of value.slice(0, EXTRA_EXPENSE_MAX)) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.trim().slice(0, 64) : "";
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 200) : "";
    const amount = finiteNumber(item.amount, 0, 1_000_000_000);
    if (!id || !label || amount == null || !isCurrency(item.currency)) continue;
    extras.push({ id, label, amount, currency: item.currency });
  }
  return extras.length > 0 ? extras : undefined;
}

function parseObject(value: unknown): CustomsCalculatorInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!isImporter(raw.importer) || !isAge(raw.age) || !isEngine(raw.engine) || !isCurrency(raw.currency)) {
    return null;
  }
  const rates = parseRates(raw.rates);
  const price = finiteNumber(raw.price, 0, 1_000_000_000);
  const powerHp = finiteNumber(raw.powerHp, 0, 10_000);
  const volumeCc = finiteNumber(raw.volumeCc, 0, 20_000);
  if (!rates || price == null || powerHp == null || volumeCc == null) return null;

  const input: CustomsCalculatorInput = {
    importer: raw.importer,
    age: raw.age,
    engine: raw.engine,
    currency: raw.currency,
    rates,
    price,
    powerHp,
    volumeCc,
  };

  if (isOriginCountry(raw.originCountry)) input.originCountry = raw.originCountry;
  if (isVehicleCategory(raw.vehicleCategory)) input.vehicleCategory = raw.vehicleCategory;
  const gvwKg = finiteNumber(raw.gvwKg, 0, 10_000);
  if (gvwKg != null) input.gvwKg = gvwKg;
  const customsPrice = finiteNumber(raw.customsPrice, 0, 1_000_000_000);
  if (customsPrice != null && customsPrice > 0) input.customsPrice = customsPrice;
  const chinaExpensesCny = finiteNumber(raw.chinaExpensesCny, 0, 1_000_000_000);
  if (chinaExpensesCny != null) input.chinaExpensesCny = chinaExpensesCny;
  const cityDeliveryUsd = finiteNumber(raw.cityDeliveryUsd, 0, 1_000_000_000);
  if (cityDeliveryUsd != null) input.cityDeliveryUsd = cityDeliveryUsd;
  const koreaDocsDeliveryKrw = finiteNumber(raw.koreaDocsDeliveryKrw, 0, 1_000_000_000);
  if (koreaDocsDeliveryKrw != null) input.koreaDocsDeliveryKrw = koreaDocsDeliveryKrw;
  const parkingFeeKrw = finiteNumber(raw.parkingFeeKrw, 0, 1_000_000_000);
  if (parkingFeeKrw != null) input.parkingFeeKrw = parkingFeeKrw;
  const brokerFeeRub = finiteNumber(raw.brokerFeeRub, 0, 1_000_000_000);
  if (brokerFeeRub != null) input.brokerFeeRub = brokerFeeRub;
  if (isDeliveryRoute(raw.deliveryRoute)) input.deliveryRoute = raw.deliveryRoute;
  const deliveryRub = finiteNumber(raw.deliveryRub, 0, 1_000_000_000);
  if (deliveryRub != null) input.deliveryRub = deliveryRub;
  const deliveryUsd = finiteNumber(raw.deliveryUsd, 0, 1_000_000_000);
  if (deliveryUsd != null) input.deliveryUsd = deliveryUsd;
  const escortRub = finiteNumber(raw.escortRub, 0, 1_000_000_000);
  if (escortRub != null) input.escortRub = escortRub;
  if (typeof raw.kyrgyzstanCustomsCleared === "boolean") {
    input.kyrgyzstanCustomsCleared = raw.kyrgyzstanCustomsCleared;
  }
  if (raw.recyclingFeeYear === "2026" || raw.recyclingFeeYear === "2027") {
    input.recyclingFeeYear = raw.recyclingFeeYear as RecyclingFeeYear;
  }
  const extras = parseExtraExpenses(raw.extraExpenses);
  if (extras) input.extraExpenses = extras;
  return input;
}

/** Разбор расчёта из формы подборки или meta.json. Битый JSON не роняет ссылку. */
export function parseOfferCalcInput(raw: unknown): CustomsCalculatorInput | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > OFFER_CALC_JSON_MAX) return null;
    try {
      return parseObject(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }
  return parseObject(raw);
}
