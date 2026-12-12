import { formatOfferEquipmentLines } from "@/lib/calculator/offer-equipment";
import { formatOfferCarYear, formatOfferMileageKm, parseOfferCarYear } from "@/lib/calculator/offer-share";
import type { CustomsCalculatorInput } from "@/lib/customs-calculator";
import type { CarAge } from "@/lib/customs-calculator/rates";
import { upsertVariantCustomsEstimateSchema } from "@/lib/validators/variant-customs-estimate";
import { z } from "zod";

export const SEARCH_VARIANT_DESCRIPTION_MAX = 5000;

export type OfferSearchEstimateBody = z.infer<typeof upsertVariantCustomsEstimateSchema>;

/**
 * Год выпуска для вкладки «Поиск авто»: калькулятор хранит возрастную корзину,
 * а расчёт варианта требует год. Берём год из середины той же корзины,
 * что `resolveCarAge` в search-process-entry-estimates.
 */
export function carYearFromCalculatorAge(age: CarAge, nowYear = new Date().getFullYear()): number {
  switch (age) {
    case "new":
      return nowYear;
    case "under3":
      return nowYear - 1;
    case "from3to5":
      return nowYear - 4;
    case "from5to7":
      return nowYear - 6;
    case "over7":
      return nowYear - 10;
    default:
      return nowYear - 1;
  }
}

export function estimateBodyFromCalcInput(
  input: CustomsCalculatorInput | null | undefined,
  carYear?: number | null,
): OfferSearchEstimateBody | null {
  if (!input) return null;
  if (!(input.price > 0) || !(input.powerHp > 0)) return null;
  const volumeCc = Number.isFinite(input.volumeCc) ? Math.max(0, Math.round(input.volumeCc)) : 0;
  const powerHp = Math.round(input.powerHp);
  if (!Number.isFinite(powerHp) || powerHp < 1) return null;

  return {
    price: input.price,
    currency: input.currency,
    powerHp,
    volumeCc,
    carYear: parseOfferCarYear(carYear) ?? carYearFromCalculatorAge(input.age),
    vehicleCategory: input.vehicleCategory,
    engine: input.engine,
    gvwKg: input.gvwKg,
    chinaExpensesCny: input.chinaExpensesCny,
    cityDeliveryUsd: input.cityDeliveryUsd,
    koreaDocsDeliveryKrw: input.koreaDocsDeliveryKrw,
    parkingFeeKrw: input.parkingFeeKrw,
    brokerFeeRub: input.brokerFeeRub,
    deliveryRoute: input.deliveryRoute,
    deliveryRub: input.deliveryRub,
    deliveryUsd: input.deliveryUsd,
    escortRub: input.escortRub,
  };
}

export function parseOfferCalcPayload(
  raw: unknown,
  carYear?: number | null,
): OfferSearchEstimateBody | null {
  if (raw == null) return null;
  let value: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      value = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const body = estimateBodyFromCalcInput(value as CustomsCalculatorInput, carYear);
  if (!body) return null;
  const parsed = upsertVariantCustomsEstimateSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

export function buildSearchVariantDescription(input: {
  vehicleTitle?: string | null;
  mileageKm?: number | null;
  carYear?: number | null;
  equipment?: Array<{ label: string }> | null;
  description?: string | null;
  sourceUrl?: string | null;
  totalLabel?: string | null;
  includeTotal?: boolean;
}): string {
  const parts: string[] = [];
  const title = input.vehicleTitle?.trim();
  if (title) parts.push(title);

  const year = formatOfferCarYear(input.carYear);
  if (year) parts.push(`Год выпуска: ${year}`);

  const mileage = formatOfferMileageKm(input.mileageKm);
  if (mileage) parts.push(`Пробег: ${mileage}`);

  const equipmentLines = formatOfferEquipmentLines(input.equipment);
  if (equipmentLines) parts.push(`Комплектация:\n${equipmentLines}`);

  const comment = input.description?.trim();
  if (comment) parts.push(comment);

  const source = input.sourceUrl?.trim();
  if (source) parts.push(`Источник: ${source}`);

  if (input.includeTotal) {
    const total = input.totalLabel?.trim();
    if (total) parts.push(`Итого: ${total}`);
  }

  return parts.join("\n\n").slice(0, SEARCH_VARIANT_DESCRIPTION_MAX);
}
