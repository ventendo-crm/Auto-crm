export const OFFER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const OFFER_MAX_PHOTOS = 15;
export const OFFER_MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const OFFER_MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export const OFFER_MAX_TOTAL_BYTES = 90 * 1024 * 1024;
export const OFFER_MEDIA_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,video/3gpp,video/x-m4v,video/*,.mp4,.webm,.mov,.m4v,.3gp";
export const OFFER_MAX_ITEMS = 8;
export const OFFER_DESCRIPTION_MAX = 4000;
export const OFFER_VEHICLE_TITLE_MAX = 120;
export const OFFER_SELECTION_TITLE_MAX = 120;
export const OFFER_MILEAGE_MAX_KM = 9_999_999;
export const OFFER_CAR_YEAR_MIN = 1980;
export const OFFER_CAR_YEAR_MAX = 2100;
export const OFFER_TOKEN_PATTERN = /^[a-f0-9]{48}$/;
export const DEFAULT_OFFER_LINK_CAPTION_TEMPLATE = 'Расчет автомобиля "{марка}"';
export const OFFER_LINK_CAPTION_TEMPLATE_MAX = 200;

export type PublicCalculatorOfferItem = {
  vehicleTitle: string | null;
  mileageKm: number | null;
  carYear: number | null;
  description: string;
  equipment: Array<{ key: string; label: string }>;
  sourceUrl: string | null;
  totalLabel: string | null;
  photoUrls: string[];
  estimateUrl: string | null;
};

export type PublicCalculatorOffer = {
  companyName: string;
  selectionTitle: string | null;
  items: PublicCalculatorOfferItem[];
  expiresAt: string;
};

export type CreatedCalculatorOffer = {
  token: string;
  expiresAt: string;
};

export type OwnedCalculatorOfferItem = {
  vehicleTitle: string | null;
  mileageKm: number | null;
  carYear: number | null;
  description: string;
  equipmentKeys: string[];
  sourceUrl: string | null;
  totalLabel: string | null;
  photoUrls: string[];
  estimateUrl: string | null;
  calc: import("@/lib/customs-calculator").CustomsCalculatorInput | null;
};

export type OwnedCalculatorOffer = {
  token: string;
  expiresAt: string;
  selectionTitle: string | null;
  items: OwnedCalculatorOfferItem[];
};

export function parseOfferMileageKm(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const n = Math.round(raw);
    if (n < 0 || n > OFFER_MILEAGE_MAX_KM) return null;
    return n;
  }
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "").slice(0, String(OFFER_MILEAGE_MAX_KM).length);
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n < 0 || n > OFFER_MILEAGE_MAX_KM) return null;
  return n;
}

function groupThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
}

/** 49000 → «49 000 км» */
export function formatOfferMileageKm(km: number | null | undefined): string | null {
  const parsed = parseOfferMileageKm(km);
  if (parsed == null) return null;
  return `${groupThousands(parsed)}\u00a0км`;
}

export function formatOfferMileageInput(km: number | null | undefined): string {
  const parsed = parseOfferMileageKm(km);
  if (parsed == null) return "";
  return String(parsed).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function parseOfferCarYear(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const n = Math.round(raw);
    if (n < OFFER_CAR_YEAR_MIN || n > OFFER_CAR_YEAR_MAX) return null;
    return n;
  }
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length !== 4) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n < OFFER_CAR_YEAR_MIN || n > OFFER_CAR_YEAR_MAX) return null;
  return n;
}

export function formatOfferCarYearInput(raw: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return parseOfferCarYear(raw) != null ? String(Math.round(raw)) : "";
  }
  if (typeof raw !== "string") return "";
  return raw.replace(/\D/g, "").slice(0, 4);
}

/** 2024 → «2024 г.» */
export function formatOfferCarYear(year: number | null | undefined): string | null {
  const parsed = parseOfferCarYear(year);
  if (parsed == null) return null;
  return `${parsed}\u00a0г.`;
}

export function normalizeOfferShareToken(token: string): string | null {
  const value = token.trim().toLowerCase();
  return OFFER_TOKEN_PATTERN.test(value) ? value : null;
}

export function isOfferShareToken(token: string): boolean {
  return Boolean(normalizeOfferShareToken(token));
}

/** Токен из сырой строки: 48 hex, `/o/…` или полная ссылка. */
export function parseOfferShareTokenFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = normalizeOfferShareToken(trimmed);
  if (direct) return direct;

  const fromPath = (pathname: string): string | null => {
    const match = pathname.match(/\/o\/([a-f0-9]{48})(?:\/|$)/i);
    return match ? normalizeOfferShareToken(match[1]) : null;
  };

  try {
    const fromAbsolute = fromPath(new URL(trimmed).pathname);
    if (fromAbsolute) return fromAbsolute;
  } catch {
    // не абсолютный URL
  }

  const pathOnly = trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  if (pathOnly.startsWith("/")) {
    const fromRelative = fromPath(pathOnly);
    if (fromRelative) return fromRelative;
  }

  const embedded = trimmed.match(/(?:^|\/)o\/([a-f0-9]{48})(?:\/|$|[?#])/i);
  if (embedded) return normalizeOfferShareToken(embedded[1]);

  const hex = trimmed.match(/\b([a-f0-9]{48})\b/i);
  return hex ? normalizeOfferShareToken(hex[1]) : null;
}

export function parseOfferToken(value: string): string | null {
  const trimmed = value.trim();
  if (isOfferShareToken(trimmed)) return trimmed.toLowerCase();
  const match = trimmed.match(/\/o\/([a-f0-9]{48})(?:[/?#]|$)/i);
  if (!match) return null;
  const token = match[1].toLowerCase();
  return isOfferShareToken(token) ? token : null;
}

export type StaffCalculatorOffer = {
  token: string;
  expiresAt: string;
  vehicleTitle: string | null;
  description: string;
  sourceUrl: string | null;
  totalLabel: string | null;
  photos: Array<{ fileName: string; url: string }>;
};

export function publicOfferPath(token: string): string {
  return `/o/${token}`;
}

export function isOfferVideoFileName(fileName: string): boolean {
  const path = fileName.split("?")[0]?.split("#")[0] ?? fileName;
  return /\.(mp4|webm|mov|m4v|3gp|3gpp)$/i.test(path);
}

export function publicOfferFilePath(token: string, fileName: string, revision?: string | null): string {
  const path = `/api/public/offers/${token}/files/${encodeURIComponent(fileName)}`;
  const stamp = revision?.trim();
  if (!stamp) return path;
  return `${path}?v=${encodeURIComponent(stamp)}`;
}

export function resolvePublicOfferAbsoluteUrl(token: string): string {
  const path = publicOfferPath(token);
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) return `${fromEnv.replace(/\/$/, "")}${path}`;
  if (typeof window !== "undefined") return `${window.location.origin}${path}`;
  return path;
}

export function buildTelegramShareUrl(url: string, text: string): string {
  const params = new URLSearchParams();
  params.set("url", url);
  if (text.trim()) params.set("text", text.trim());
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildOfferLinkCaption(vehicleTitle?: string | null, template?: string | null) {
  const title = vehicleTitle?.trim() ?? "";
  const source = (template?.trim() || DEFAULT_OFFER_LINK_CAPTION_TEMPLATE).slice(
    0,
    OFFER_LINK_CAPTION_TEMPLATE_MAX,
  );
  let result = source.replaceAll("{марка}", title).replaceAll("{title}", title);
  result = result
    .replace(/\s*"\s*"/g, "")
    .replace(/\s*«\s*»/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!result) {
    return title ? `Расчет автомобиля "${title}"` : "Расчет автомобиля";
  }
  return result;
}

export function buildOfferLinkClipboard(
  url: string,
  vehicleTitle?: string | null,
  template?: string | null,
) {
  return `${buildOfferLinkCaption(vehicleTitle, template)}\n\n${url}`;
}

export function buildSelectionLinkCaption(input: {
  selectionTitle?: string | null;
  itemCount: number;
  firstVehicleTitle?: string | null;
  template?: string | null;
}) {
  const selectionTitle = input.selectionTitle?.trim() ?? "";
  if (input.itemCount <= 1) {
    return buildOfferLinkCaption(selectionTitle || input.firstVehicleTitle, input.template);
  }
  if (selectionTitle) {
    return `Подборка "${selectionTitle}"`;
  }
  return `Подборка (${input.itemCount} авто)`;
}

export function buildSelectionLinkClipboard(
  url: string,
  input: {
    selectionTitle?: string | null;
    itemCount: number;
    firstVehicleTitle?: string | null;
    template?: string | null;
  },
) {
  return `${buildSelectionLinkCaption(input)}\n\n${url}`;
}

function normalizeOfferCarName(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ru-RU");
}

export function offerCarsLabel(
  selectionTitle: string | null | undefined,
  vehicleTitles: Array<string | null | undefined>,
): string {
  const cars = vehicleTitles.map((title) => (title ?? "").trim()).filter(Boolean);
  if (cars.length === 1) return cars[0]!;
  if (cars.length > 1) return cars.join(", ");
  const selection = (selectionTitle ?? "").trim();
  return selection || "без названия";
}

/** Другое авто на ссылке: другое название, другой состав или другое число машин. */
export function offerCarsDiffer(
  stored: { selectionTitle?: string | null; vehicleTitles: Array<string | null | undefined> },
  form: { selectionTitle?: string | null; vehicleTitles: Array<string | null | undefined> },
): boolean {
  const storedCars = stored.vehicleTitles.map(normalizeOfferCarName);
  const formCars = form.vehicleTitles.map(normalizeOfferCarName);
  if (storedCars.length !== formCars.length) return true;
  if (storedCars.some((title, index) => title !== formCars[index])) return true;
  if (storedCars.some(Boolean) || formCars.some(Boolean)) return false;
  return normalizeOfferCarName(stored.selectionTitle) !== normalizeOfferCarName(form.selectionTitle);
}

export function sanitizeOfferHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
