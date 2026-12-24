import { createHash, randomBytes } from "crypto";
import { createReadStream } from "fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { parseOfferCalcInput } from "@/lib/calculator/offer-calc";
import { parseOfferEquipmentKeys, snapshotOfferEquipment } from "@/lib/calculator/offer-equipment";
import {
  assertSafeOfferFileName,
  normalizeOfferMeta,
  type OfferItemMeta,
  type OfferMetaV2,
} from "@/lib/calculator/offer-meta";
import {
  OFFER_DESCRIPTION_MAX,
  OFFER_MAX_ITEMS,
  OFFER_MAX_PHOTO_BYTES,
  OFFER_MAX_PHOTOS,
  OFFER_MAX_TOTAL_BYTES,
  OFFER_MAX_VIDEO_BYTES,
  OFFER_SELECTION_TITLE_MAX,
  OFFER_TTL_MS,
  OFFER_VEHICLE_TITLE_MAX,
  buildSelectionLinkCaption,
  isOfferShareToken,
  parseOfferCarYear,
  parseOfferMileageKm,
  publicOfferFilePath,
  publicOfferPath,
  sanitizeOfferHttpUrl,
  type OwnedCalculatorOffer,
  type PublicCalculatorOffer,
  type PublicCalculatorOfferItem,
} from "@/lib/calculator/offer-share";
import type { AuthUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCompanyWorkspaceSettings } from "@/lib/services/company-workspace";
import { parseByteRange } from "@/lib/storage/http-range";
import { guessUploadContentType, localUploadsDir, uploadContentDisposition } from "@/lib/storage/local-uploads";
import {
  getCompanyMaxConfig,
  isCompanyMaxConfigured,
  sendMaxMessageWithToken,
} from "@/lib/max/bot";
import {
  getAppPublicUrl,
  getCompanyTelegramConfig,
  isCompanyTelegramConfigured,
  sendTelegramMessageWithToken,
} from "@/lib/telegram/bot";

const ALLOWED_PHOTO_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const ALLOWED_VIDEO_MIME = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/3gpp",
  "video/3gpp2",
  "video/x-m4v",
  "video/m4v",
]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov", "m4v", "3gp", "3gpp"]);

export { assertSafeOfferFileName, normalizeOfferMeta };

export function createOfferToken(): string {
  return randomBytes(24).toString("hex");
}

function hashOfferToken(token: string): string {
  return createHash("sha256").update(token.trim().toLowerCase()).digest("hex");
}

function offersRootDir(): string {
  return path.join(localUploadsDir(), "offers");
}

function offerDirForToken(token: string): string {
  return path.join(offersRootDir(), hashOfferToken(token));
}

function extensionForMime(mime: string, fallback = "jpg"): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "video/mp4") return "mp4";
  if (mime === "video/webm") return "webm";
  if (mime === "video/quicktime") return "mov";
  if (mime === "video/x-m4v" || mime === "video/m4v") return "m4v";
  if (mime === "video/3gpp" || mime === "video/3gpp2") return "3gp";
  return fallback;
}

function fileExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function offerUploadMime(file: File): string {
  const raw = file.type.trim().toLowerCase();
  if (raw && raw !== "application/octet-stream" && raw !== "binary/octet-stream") return raw;
  return guessUploadContentType(file.name);
}

function offerMediaKind(file: File): "photo" | "video" | null {
  const mime = offerUploadMime(file);
  if (ALLOWED_PHOTO_MIME.has(mime)) return "photo";
  if (ALLOWED_VIDEO_MIME.has(mime)) return "video";
  const ext = fileExtension(file.name);
  if (ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp" || ext === "gif") return "photo";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  return null;
}

function offerStoredExtension(file: File, kind: "photo" | "video"): string {
  const ext = fileExtension(file.name);
  if (kind === "video" && VIDEO_EXTENSIONS.has(ext)) return ext === "3gpp" ? "3gp" : ext;
  if (kind === "photo" && (ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp" || ext === "gif")) {
    return ext === "jpeg" ? "jpg" : ext;
  }
  return extensionForMime(offerUploadMime(file), kind === "video" ? "mp4" : "jpg");
}

async function readOfferMeta(dir: string): Promise<OfferMetaV2> {
  const raw = await readFile(path.join(dir, "meta.json"), "utf8");
  return normalizeOfferMeta(JSON.parse(raw));
}

function itemHasContent(item: {
  vehicleTitle?: string | null;
  mileageKm: number | null;
  carYear?: number | null;
  description: string;
  equipmentKeys: unknown[];
  sourceUrl: string | null;
  photos: unknown[];
  estimate: unknown;
  calcJson?: string | null;
}) {
  return Boolean(
    item.vehicleTitle?.trim() ||
      item.mileageKm != null ||
      item.carYear != null ||
      item.description.trim() ||
      item.equipmentKeys.length > 0 ||
      item.sourceUrl ||
      item.photos.length > 0 ||
      item.estimate ||
      item.calcJson,
  );
}

async function pruneExpiredOffers() {
  const root = offersRootDir();
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return;
  }

  const now = Date.now();
  let checked = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    checked += 1;
    if (checked > 40) break;
    const dir = path.join(root, entry.name);
    try {
      const meta = await readOfferMeta(dir);
      if (new Date(meta.expiresAt).getTime() <= now) {
        await rm(dir, { recursive: true, force: true });
      }
    } catch {
      // битый каталог не трогаем
    }
  }
}

export type ParsedOfferItem = {
  vehicleTitle: string;
  mileageKm: number | null;
  carYear: number | null;
  description: string;
  equipmentKeys: string[];
  sourceUrl: string | null;
  totalLabel: string | null;
  photos: File[];
  estimate: File | null;
  calcJson: string | null;
};

function fileFromFormValue(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

function parseIndexedOfferItems(formData: FormData): ParsedOfferItem[] | null {
  const indices = new Set<number>();
  for (const key of formData.keys()) {
    const match =
      /^(?:photos|estimate|vehicleTitle|mileageKm|carYear|description|sourceUrl|totalLabel|equipment|calc)-(\d+)$/.exec(
        key,
      );
    if (match) indices.add(Number(match[1]));
  }
  if (indices.size === 0) return null;
  if (indices.size > OFFER_MAX_ITEMS) {
    throw new Error(`Не больше ${OFFER_MAX_ITEMS} авто в одной подборке`);
  }

  return [...indices]
    .sort((a, b) => a - b)
    .map((index) => {
      const photos = formData
        .getAll(`photos-${index}`)
        .filter((item): item is File => item instanceof File && item.size > 0);
      return {
        vehicleTitle: String(formData.get(`vehicleTitle-${index}`) ?? "")
          .trim()
          .slice(0, OFFER_VEHICLE_TITLE_MAX),
        mileageKm: parseOfferMileageKm(formData.get(`mileageKm-${index}`)),
        carYear: parseOfferCarYear(formData.get(`carYear-${index}`)),
        description: String(formData.get(`description-${index}`) ?? "")
          .trim()
          .slice(0, OFFER_DESCRIPTION_MAX),
        equipmentKeys: parseOfferEquipmentKeys(formData.get(`equipment-${index}`)),
        sourceUrl: sanitizeOfferHttpUrl(String(formData.get(`sourceUrl-${index}`) ?? "")),
        totalLabel: String(formData.get(`totalLabel-${index}`) ?? "")
          .trim()
          .slice(0, 80) || null,
        photos,
        estimate: fileFromFormValue(formData.get(`estimate-${index}`)),
        calcJson: String(formData.get(`calc-${index}`) ?? "")
          .trim()
          .slice(0, 20_000) || null,
      };
    });
}

function parseLegacyOfferItem(formData: FormData): ParsedOfferItem {
  const photos = formData.getAll("photos").filter((item): item is File => item instanceof File && item.size > 0);
  return {
    vehicleTitle: String(formData.get("vehicleTitle") ?? "")
      .trim()
      .slice(0, OFFER_VEHICLE_TITLE_MAX),
    mileageKm: parseOfferMileageKm(formData.get("mileageKm")),
    carYear: parseOfferCarYear(formData.get("carYear")),
    description: String(formData.get("description") ?? "")
      .trim()
      .slice(0, OFFER_DESCRIPTION_MAX),
    equipmentKeys: parseOfferEquipmentKeys(formData.get("equipment")),
    sourceUrl: sanitizeOfferHttpUrl(String(formData.get("sourceUrl") ?? "")),
    totalLabel: String(formData.get("totalLabel") ?? "").trim().slice(0, 80) || null,
    photos,
    estimate: fileFromFormValue(formData.get("estimate")),
    calcJson: String(formData.get("calc") ?? "").trim().slice(0, 20_000) || null,
  };
}

function validateOfferItemFiles(item: ParsedOfferItem) {
  if (item.photos.length > OFFER_MAX_PHOTOS) {
    throw new Error(`Не больше ${OFFER_MAX_PHOTOS} фото у одного авто`);
  }
  let totalBytes = 0;
  for (const photo of item.photos) {
    const kind = offerMediaKind(photo);
    if (!kind) {
      throw new Error("Допустимы фото JPEG, PNG, WebP, GIF и видео MP4, WebM, MOV");
    }
    if (kind === "photo" && photo.size > OFFER_MAX_PHOTO_BYTES) {
      throw new Error("Каждое фото должно быть до 8 МБ");
    }
    if (kind === "video" && photo.size > OFFER_MAX_VIDEO_BYTES) {
      throw new Error("Каждое видео должно быть до 80 МБ");
    }
    totalBytes += photo.size;
  }
  if (item.estimate) {
    if (item.estimate.size > OFFER_MAX_PHOTO_BYTES) {
      throw new Error("Картинка расчёта должна быть до 8 МБ");
    }
    const mime = item.estimate.type || guessUploadContentType(item.estimate.name);
    if (mime !== "image/jpeg" && mime !== "image/png") {
      throw new Error("Расчёт нужно отправить картинкой JPEG");
    }
    totalBytes += item.estimate.size;
  }
  return totalBytes;
}

function allowedFilesFromMeta(meta: OfferMetaV2): Set<string> {
  const allowed = new Set<string>();
  for (const item of meta.items) {
    for (const fileName of item.photos) allowed.add(fileName);
    if (item.estimateFile) allowed.add(item.estimateFile);
  }
  return allowed;
}

export function parseCalculatorOfferForm(
  formData: FormData,
): { selectionTitle: string; items: ParsedOfferItem[] } {
  const selectionTitle = String(formData.get("selectionTitle") ?? "")
    .trim()
    .slice(0, OFFER_SELECTION_TITLE_MAX);
  const parsedItems = parseIndexedOfferItems(formData) ?? [parseLegacyOfferItem(formData)];
  const items = parsedItems.filter(itemHasContent);
  if (items.length === 0) {
    throw new Error("Добавьте марку, комплектацию, описание, фото, видео или расчёт");
  }
  if (items.length > OFFER_MAX_ITEMS) {
    throw new Error(`Не больше ${OFFER_MAX_ITEMS} авто в одной подборке`);
  }

  let totalBytes = 0;
  for (const item of items) {
    totalBytes += validateOfferItemFiles(item);
  }
  if (totalBytes > OFFER_MAX_TOTAL_BYTES) {
    throw new Error("Слишком большой набор файлов — уберите часть фото или видео");
  }

  return { selectionTitle, items };
}

async function materializeOfferDir(params: {
  dir: string;
  companyId: string;
  companyName: string;
  createdByUserId: string;
  createdAt: string;
  selectionTitle: string;
  items: ParsedOfferItem[];
  equipmentGroups: Parameters<typeof snapshotOfferEquipment>[1];
}): Promise<OfferMetaV2> {
  await mkdir(params.dir, { recursive: true });

  const savedItems: OfferItemMeta[] = [];
  for (const [itemIndex, item] of params.items.entries()) {
    const prefix = `i${String(itemIndex + 1).padStart(2, "0")}-`;
    const savedPhotos: string[] = [];
    for (const [photoIndex, photo] of item.photos.entries()) {
      const kind = offerMediaKind(photo) ?? "photo";
      const ext = offerStoredExtension(photo, kind);
      const fileName = `${prefix}photo-${String(photoIndex + 1).padStart(2, "0")}.${ext}`;
      assertSafeOfferFileName(fileName);
      await writeFile(path.join(params.dir, fileName), Buffer.from(await photo.arrayBuffer()));
      savedPhotos.push(fileName);
    }

    let estimateFile: string | null = null;
    if (item.estimate) {
      estimateFile = `${prefix}estimate.jpg`;
      assertSafeOfferFileName(estimateFile);
      await writeFile(path.join(params.dir, estimateFile), Buffer.from(await item.estimate.arrayBuffer()));
    }

    savedItems.push({
      vehicleTitle: item.vehicleTitle || null,
      mileageKm: item.mileageKm,
      carYear: item.carYear,
      description: item.description,
      equipment: snapshotOfferEquipment(item.equipmentKeys, params.equipmentGroups),
      sourceUrl: item.sourceUrl,
      totalLabel: item.totalLabel,
      photos: savedPhotos,
      estimateFile,
      calc: parseOfferCalcInput(item.calcJson),
    });
  }

  const meta: OfferMetaV2 = {
    version: 2,
    companyId: params.companyId,
    companyName: params.companyName,
    createdByUserId: params.createdByUserId,
    createdAt: params.createdAt,
    expiresAt: new Date(Date.now() + OFFER_TTL_MS).toISOString(),
    selectionTitle: params.selectionTitle || null,
    items: savedItems,
  };
  await writeFile(path.join(params.dir, "meta.json"), JSON.stringify(meta), "utf8");
  return meta;
}

async function resolveOfferCompany(user: AuthUser) {
  const [company, workspace] = await Promise.all([
    prisma.company.findUnique({
      where: { id: user.companyId },
      select: { name: true },
    }),
    getCompanyWorkspaceSettings(user.companyId),
  ]);
  if (!company) {
    throw new Error("Not found");
  }
  return { company, workspace };
}

export async function createCalculatorOffer(
  user: AuthUser,
  formData: FormData,
): Promise<{ token: string; expiresAt: string }> {
  const parsed = parseCalculatorOfferForm(formData);
  const { company, workspace } = await resolveOfferCompany(user);
  const token = createOfferToken();
  const meta = await materializeOfferDir({
    dir: offerDirForToken(token),
    companyId: user.companyId,
    companyName: company.name,
    createdByUserId: user.id,
    createdAt: new Date().toISOString(),
    selectionTitle: parsed.selectionTitle,
    items: parsed.items,
    equipmentGroups: workspace.offerEquipmentGroups,
  });
  void pruneExpiredOffers();
  return { token, expiresAt: meta.expiresAt };
}

export async function updateCalculatorOffer(
  user: AuthUser,
  token: string,
  formData: FormData,
): Promise<{ token: string; expiresAt: string }> {
  const existing = await loadOwnedOfferMeta(user, token);
  const parsed = parseCalculatorOfferForm(formData);
  const { company, workspace } = await resolveOfferCompany(user);
  const dir = offerDirForToken(token);
  const staging = `${dir}.staging-${randomBytes(4).toString("hex")}`;
  const backup = `${dir}.backup-${randomBytes(4).toString("hex")}`;

  let meta: OfferMetaV2;
  try {
    meta = await materializeOfferDir({
      dir: staging,
      companyId: user.companyId,
      companyName: company.name,
      createdByUserId: existing.createdByUserId,
      createdAt: existing.createdAt,
      selectionTitle: parsed.selectionTitle,
      items: parsed.items,
      equipmentGroups: workspace.offerEquipmentGroups,
    });
    await rename(dir, backup);
    try {
      await rename(staging, dir);
    } catch (error) {
      await rename(backup, dir).catch(() => undefined);
      throw error;
    }
    await rm(backup, { recursive: true, force: true });
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }

  void pruneExpiredOffers();
  return { token, expiresAt: meta.expiresAt };
}

export async function getOwnedCalculatorOffer(
  user: AuthUser,
  token: string,
): Promise<OwnedCalculatorOffer> {
  const meta = await loadOwnedOfferMeta(user, token);
  const normalized = token.trim().toLowerCase();
  return {
    token: normalized,
    expiresAt: meta.expiresAt,
    selectionTitle: meta.selectionTitle?.trim() ? meta.selectionTitle.trim() : null,
    items: meta.items.map((item) => ({
      vehicleTitle: item.vehicleTitle?.trim() ? item.vehicleTitle.trim() : null,
      mileageKm: item.mileageKm,
      carYear: item.carYear,
      description: item.description,
      equipmentKeys: item.equipment.map((entry) => entry.key),
      sourceUrl: item.sourceUrl,
      totalLabel: item.totalLabel,
      photoUrls: item.photos.map((fileName) => publicOfferFilePath(normalized, fileName, meta.expiresAt)),
      estimateUrl: item.estimateFile
        ? publicOfferFilePath(normalized, item.estimateFile, meta.expiresAt)
        : null,
      calc: item.calc ?? null,
    })),
  };
}

export async function getPublicCalculatorOffer(token: string): Promise<PublicCalculatorOffer> {
  if (!isOfferShareToken(token)) {
    throw new Error("NOT_FOUND");
  }

  const dir = offerDirForToken(token);
  let meta: OfferMetaV2;
  try {
    meta = await readOfferMeta(dir);
  } catch {
    throw new Error("NOT_FOUND");
  }

  if (new Date(meta.expiresAt).getTime() <= Date.now()) {
    throw new Error("EXPIRED");
  }

  const items: PublicCalculatorOfferItem[] = meta.items.map((item) => ({
    vehicleTitle: item.vehicleTitle?.trim() ? item.vehicleTitle.trim() : null,
    mileageKm: item.mileageKm,
    carYear: item.carYear,
    description: item.description,
    equipment: item.equipment,
    sourceUrl: item.sourceUrl,
    totalLabel: item.totalLabel,
    photoUrls: item.photos.map((fileName) => publicOfferFilePath(token, fileName, meta.expiresAt)),
    estimateUrl: item.estimateFile
      ? publicOfferFilePath(token, item.estimateFile, meta.expiresAt)
      : null,
  }));

  return {
    companyName: meta.companyName,
    selectionTitle: meta.selectionTitle?.trim() ? meta.selectionTitle.trim() : null,
    items,
    expiresAt: meta.expiresAt,
  };
}

export async function openPublicOfferFile(
  token: string,
  fileName: string,
  rangeHeader?: string | null,
): Promise<{
  stream: ReadableStream | null;
  contentType: string;
  fileName: string;
  size: number;
  downloadName: string;
  range: { start: number; end: number } | null;
  status: 200 | 206 | 416;
}> {
  if (!isOfferShareToken(token)) {
    throw new Error("NOT_FOUND");
  }

  const safeName = assertSafeOfferFileName(fileName);
  const dir = offerDirForToken(token);
  let meta: OfferMetaV2;
  try {
    meta = await readOfferMeta(dir);
  } catch {
    throw new Error("NOT_FOUND");
  }

  if (new Date(meta.expiresAt).getTime() <= Date.now()) {
    throw new Error("EXPIRED");
  }

  const allowed = allowedFilesFromMeta(meta);
  if (!allowed.has(safeName)) {
    throw new Error("NOT_FOUND");
  }

  const filePath = path.resolve(dir, safeName);
  const relative = path.relative(path.resolve(dir), filePath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("NOT_FOUND");
  }

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    throw new Error("NOT_FOUND");
  }

  const size = fileStat.size;
  const parsed = parseByteRange(rangeHeader, size);
  if (parsed === "unsatisfiable") {
    return {
      stream: null,
      contentType: guessUploadContentType(safeName),
      fileName: safeName,
      size,
      downloadName: safeName,
      range: null,
      status: 416,
    };
  }

  const start = parsed?.start ?? 0;
  const end = parsed?.end ?? Math.max(size - 1, 0);
  return {
    stream: Readable.toWeb(createReadStream(filePath, size > 0 ? { start, end } : undefined)) as ReadableStream,
    contentType: guessUploadContentType(safeName),
    fileName: safeName,
    size,
    downloadName: safeName,
    range: parsed,
    status: parsed ? 206 : 200,
  };
}

function escapeTelegramHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function loadOwnedOfferMeta(user: AuthUser, token: string): Promise<OfferMetaV2> {
  if (!isOfferShareToken(token)) {
    throw new Error("Подбор недоступен");
  }

  const dir = offerDirForToken(token);
  let meta: OfferMetaV2;
  try {
    meta = await readOfferMeta(dir);
  } catch {
    throw new Error("Подбор недоступен");
  }

  if (meta.companyId !== user.companyId) {
    throw new Error("Подбор недоступен");
  }
  if (new Date(meta.expiresAt).getTime() <= Date.now()) {
    throw new Error("Ссылка истекла");
  }
  return meta;
}

async function buildOfferShareCaption(user: AuthUser, token: string, meta: OfferMetaV2): Promise<string> {
  const workspace = await getCompanyWorkspaceSettings(user.companyId);
  const caption = buildSelectionLinkCaption({
    selectionTitle: meta.selectionTitle,
    itemCount: meta.items.length,
    firstVehicleTitle: meta.items[0]?.vehicleTitle,
    template: workspace.offerLinkCaptionTemplate,
  });
  const url = `${getAppPublicUrl()}${publicOfferPath(token)}`;
  return `${caption}\n\n${url}`;
}

export async function sendCalculatorOfferToManagerTelegram(user: AuthUser, token: string) {
  const meta = await loadOwnedOfferMeta(user, token);

  const config = await getCompanyTelegramConfig(user.companyId);
  if (!config.token || !isCompanyTelegramConfigured(config)) {
    throw new Error("Telegram не настроен: привяжите бота компании в Настройки → Мессенджеры");
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { telegramChatId: true },
  });
  const chatId = account?.telegramChatId?.trim();
  if (!chatId) {
    throw new Error("Сначала привяжите Chat ID в Настройки → Профиль");
  }

  const workspace = await getCompanyWorkspaceSettings(user.companyId);
  const caption = buildSelectionLinkCaption({
    selectionTitle: meta.selectionTitle,
    itemCount: meta.items.length,
    firstVehicleTitle: meta.items[0]?.vehicleTitle,
    template: workspace.offerLinkCaptionTemplate,
  });
  const url = `${getAppPublicUrl()}${publicOfferPath(token)}`;
  const delivered = await sendTelegramMessageWithToken(
    config.token,
    chatId,
    `${escapeTelegramHtml(caption)}\n\n${url}`,
    { disableWebPagePreview: false },
  );
  if (!delivered) {
    throw new Error("Не удалось отправить сообщение в Telegram");
  }
}

export async function sendCalculatorOfferToManagerMax(user: AuthUser, token: string) {
  const meta = await loadOwnedOfferMeta(user, token);

  const config = await getCompanyMaxConfig(user.companyId);
  if (!config.token || !isCompanyMaxConfigured(config)) {
    throw new Error("MAX не настроен: привяжите бота компании в Настройки → Мессенджеры");
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { maxUserId: true },
  });
  const maxUserId = account?.maxUserId?.trim();
  if (!maxUserId) {
    throw new Error("Сначала привяжите MAX в Настройки → Профиль");
  }

  const delivered = await sendMaxMessageWithToken(
    config.token,
    maxUserId,
    await buildOfferShareCaption(user, token, meta),
  );
  if (!delivered) {
    throw new Error("Не удалось отправить сообщение в MAX");
  }
}

export { uploadContentDisposition };
