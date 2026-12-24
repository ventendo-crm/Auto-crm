"use client";

import { ClipboardPaste, Copy, FolderOpen, ImagePlus, Loader2, Plus, RefreshCw, RotateCcw, Send, Share2, X } from "lucide-react";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { toast } from "sonner";
import { AddOfferToDealButton } from "@/components/calculator/add-offer-to-deal-button";
import { mediaVideoPreviewSrc } from "@/components/media/media-thumb";
import {
  CustomsCalculator,
  type CalculatorCaptureApi,
} from "@/components/calculator/customs-calculator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import {
  buildSelectionLinkCaption,
  buildSelectionLinkClipboard,
  OFFER_DESCRIPTION_MAX,
  OFFER_MAX_ITEMS,
  OFFER_MAX_PHOTOS,
  OFFER_MAX_TOTAL_BYTES,
  OFFER_MAX_VIDEO_BYTES,
  OFFER_MEDIA_ACCEPT,
  OFFER_SELECTION_TITLE_MAX,
  OFFER_VEHICLE_TITLE_MAX,
  formatOfferCarYearInput,
  formatOfferMileageInput,
  isOfferVideoFileName,
  offerCarsDiffer,
  offerCarsLabel,
  parseOfferCarYear,
  parseOfferMileageKm,
  parseOfferShareTokenFromInput,
  resolvePublicOfferAbsoluteUrl,
} from "@/lib/calculator/offer-share";
import type { AdditionalOptionGroupDefinition } from "@/lib/additional-options";
import { parseOfferCalcInput } from "@/lib/calculator/offer-calc";
import { snapshotOfferEquipment } from "@/lib/calculator/offer-equipment";
import { isPhoneFileShare, buildOfferShareText, shareOfferPackage } from "@/lib/calculator/share-export";
import type { CustomsCalculatorInput } from "@/lib/customs-calculator";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { cn, formatCurrency } from "@/lib/utils";

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = OFFER_MAX_VIDEO_BYTES;
const STORAGE_DESCRIPTION = "crm-offer-description";
const STORAGE_TITLE = "crm-offer-vehicle-title";
const STORAGE_LINK = "crm-offer-link";
const STORAGE_SELECTION = "crm-offer-selection-title";
const STORAGE_EQUIPMENT = "crm-offer-equipment";
const STORAGE_MILEAGE = "crm-offer-mileage";
const STORAGE_CAR_YEAR = "crm-offer-car-year";
const STORAGE_CALC = "crm-offer-calc";
async function fileFromOfferUrl(url: string, fileName: string): Promise<File> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Не удалось загрузить файлы подборки");
  }
  const blob = await response.blob();
  const type =
    blob.type && (blob.type.startsWith("image/") || blob.type.startsWith("video/"))
      ? blob.type
      : isOfferVideoFileName(fileName)
        ? "video/mp4"
        : "image/jpeg";
  return new File([blob], fileName, { type });
}

function fileNameFromOfferUrl(url: string, fallback: string) {
  try {
    const path = new URL(url, "https://offer.local").pathname;
    const name = decodeURIComponent(path.split("/").pop() || "");
    return name || fallback;
  } catch {
    return fallback;
  }
}

type OfferPhoto = {
  id: string;
  file: File;
  previewUrl: string;
};

type OfferVariant = {
  id: string;
  vehicleTitle: string;
  mileageKm: number | null;
  carYearDigits: string;
  description: string;
  equipmentKeys: string[];
  sourceUrl: string;
  photos: OfferPhoto[];
  calcInput: CustomsCalculatorInput | null;
  calcEpoch: number;
  estimateFile: File | null;
  totalLabel: string | null;
};

function isImageFile(file: File) {
  return file.type.startsWith("image/");
}

function isOfferMediaFile(file: File) {
  if (file.type.startsWith("image/") || file.type.startsWith("video/")) return true;
  return /\.(jpe?g|png|webp|gif|mp4|webm|mov|m4v|3gp|3gpp)$/i.test(file.name);
}

function isVideoOfferFile(file: File) {
  return file.type.startsWith("video/") || isOfferVideoFileName(file.name);
}

function extensionForImageType(type: string) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/gif") return "gif";
  return "jpg";
}

function fileFromImageBlob(blob: Blob, index = 0): File {
  const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  const ext = extensionForImageType(type);
  return new File([blob], `clipboard-${Date.now()}-${index}.${ext}`, { type });
}

function filesFromPasteEvent(event: ClipboardEvent): File[] {
  const data = event.clipboardData;
  if (!data) return [];
  const fromFiles = Array.from(data.files).filter(isImageFile);
  if (fromFiles.length > 0) return fromFiles;
  const fromItems: File[] = [];
  for (const item of Array.from(data.items)) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) fromItems.push(file);
    }
  }
  return fromItems;
}

async function filesFromClipboardApi(): Promise<File[]> {
  if (typeof navigator === "undefined" || typeof navigator.clipboard?.read !== "function") {
    throw new Error("CLIPBOARD_UNAVAILABLE");
  }
  const items = await navigator.clipboard.read();
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((entry) => entry.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(fileFromImageBlob(blob, files.length));
  }
  return files;
}

function createVariantId() {
  return Math.random().toString(36).slice(2, 10);
}

function createVariant(overrides: Partial<OfferVariant> = {}): OfferVariant {
  return {
    id: createVariantId(),
    vehicleTitle: "",
    mileageKm: null,
    carYearDigits: "",
    description: "",
    equipmentKeys: [],
    sourceUrl: "",
    photos: [],
    calcInput: null,
    calcEpoch: 0,
    estimateFile: null,
    totalLabel: null,
    ...overrides,
  };
}

function toOfferFormItem(item: OfferVariant) {
  return {
    vehicleTitle: item.vehicleTitle,
    mileageKm: item.mileageKm,
    carYear: parseOfferCarYear(item.carYearDigits),
    description: item.description,
    equipmentKeys: item.equipmentKeys,
    sourceUrl: item.sourceUrl,
    totalLabel: item.totalLabel,
    photos: item.photos.map((photo) => photo.file),
    estimate: item.estimateFile,
    calc: item.calcInput,
  };
}

async function variantsFromOwnedOffer(token: string): Promise<{
  selectionTitle: string;
  variants: OfferVariant[];
}> {
  const offer = await api.calculatorOffers.get(token);
  const loaded = await Promise.all(
    offer.items.map(async (item, index) => {
      const photos: OfferPhoto[] = await Promise.all(
        item.photoUrls.map(async (url, photoIndex) => {
          const fileName = fileNameFromOfferUrl(url, `photo-${photoIndex + 1}.jpg`);
          const file = await fileFromOfferUrl(url, fileName);
          return {
            id: `${token}-${index}-${photoIndex}-${fileName}`,
            file,
            previewUrl: URL.createObjectURL(file),
          };
        }),
      );
      let estimateFile: File | null = null;
      if (item.estimateUrl) {
        estimateFile = await fileFromOfferUrl(
          item.estimateUrl,
          fileNameFromOfferUrl(item.estimateUrl, "estimate.jpg"),
        );
      }
      return createVariant({
        vehicleTitle: item.vehicleTitle ?? "",
        mileageKm: item.mileageKm,
        carYearDigits: item.carYear != null ? String(item.carYear) : "",
        description: item.description,
        equipmentKeys: item.equipmentKeys,
        sourceUrl: item.sourceUrl ?? "",
        photos,
        estimateFile,
        totalLabel: item.totalLabel,
        calcInput: parseOfferCalcInput(item.calc),
        calcEpoch: Date.now() + index,
      });
    }),
  );
  return {
    selectionTitle: offer.selectionTitle ?? "",
    variants: loaded.length > 0 ? loaded : [createVariant()],
  };
}

function variantHasContent(variant: OfferVariant, isActive: boolean, captureApi: CalculatorCaptureApi | null) {
  return Boolean(
    variant.vehicleTitle.trim() ||
      variant.mileageKm != null ||
      parseOfferCarYear(variant.carYearDigits) != null ||
      variant.description.trim() ||
      variant.equipmentKeys.length > 0 ||
      variant.sourceUrl.trim() ||
      variant.photos.length > 0 ||
      variant.estimateFile ||
      variant.calcInput ||
      variant.totalLabel ||
      (isActive && captureApi?.canCapture()),
  );
}

function variantChipLabel(variant: OfferVariant, index: number) {
  const title = variant.vehicleTitle.trim();
  if (!title) return `Вариант ${index + 1}`;
  return title.length > 18 ? `${title.slice(0, 17)}…` : title;
}

function OfferEquipmentChecklist({
  groups,
  selectedKeys,
  onChange,
  disabled,
}: {
  groups: AdditionalOptionGroupDefinition[];
  selectedKeys: string[];
  onChange: (keys: string[]) => void;
  disabled?: boolean;
}) {
  const selected = new Set(selectedKeys);
  const toggle = (key: string) => {
    if (selected.has(key)) onChange(selectedKeys.filter((item) => item !== key));
    else onChange([...selectedKeys, key]);
  };

  if (groups.length === 0) return null;

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.id} className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{group.title}</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {group.options.map((option) => (
              <label key={option.key} className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
                  checked={selected.has(option.key)}
                  disabled={disabled}
                  onChange={() => toggle(option.key)}
                />
                <span className="leading-snug">{option.label}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function copyOfferCalcCharacteristics(
  from: CustomsCalculatorInput,
  onto: CustomsCalculatorInput | null,
): CustomsCalculatorInput {
  return {
    ...(onto ?? from),
    originCountry: from.originCountry,
    importer: from.importer,
    age: from.age,
    engine: from.engine,
    vehicleCategory: from.vehicleCategory,
    gvwKg: from.gvwKg,
    powerHp: from.powerHp,
    volumeCc: from.volumeCc,
    currency: from.currency,
    rates: { ...from.rates },
    recyclingFeeYear: from.recyclingFeeYear,
    price: onto?.price ?? 0,
    customsPrice: onto?.customsPrice,
  };
}

export function CalculatorOfferWorkspace() {
  const { user } = useAuth();
  const { settings } = useCompanyWorkspace();
  const captionTemplate = settings.offerLinkCaptionTemplate;
  const equipmentGroups = settings.offerEquipmentGroups ?? [];
  const captureRefs = useRef(new Map<string, MutableRefObject<CalculatorCaptureApi | null>>());
  const captureRefFor = (id: string) => {
    const existing = captureRefs.current.get(id);
    if (existing) return existing;
    const created: MutableRefObject<CalculatorCaptureApi | null> = { current: null };
    captureRefs.current.set(id, created);
    return created;
  };
  const photoInputRef = useRef<HTMLInputElement>(null);
  const addPhotosRef = useRef<(fileList: FileList | File[]) => number>(() => 0);
  const [selectionTitle, setSelectionTitle] = useState("");
  const [variants, setVariants] = useState<OfferVariant[]>(() => [createVariant()]);
  const [activeId, setActiveId] = useState(() => variants[0]!.id);
  const [sharing, setSharing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [sendingMax, setSendingMax] = useState(false);
  const [pastingPhotos, setPastingPhotos] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openLinkInput, setOpenLinkInput] = useState("");
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [replacePrompt, setReplacePrompt] = useState<{
    fromLabel: string;
    toLabel: string;
    list: OfferVariant[];
    token: string;
  } | null>(null);
  const busy = sharing || switching || updating || opening;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const variantsRef = useRef(variants);
  variantsRef.current = variants;

  const active = variants.find((variant) => variant.id === activeId) ?? variants[0]!;
  const activeIndex = Math.max(
    0,
    variants.findIndex((variant) => variant.id === active.id),
  );
  const previousVariant = activeIndex > 0 ? variants[activeIndex - 1]! : null;
  const filledCount = variants.filter((variant) =>
    variantHasContent(
      variant,
      variant.id === active.id,
      captureRefFor(variant.id).current,
    ),
  ).length;

  const restoreDraftFromSession = () => {
    try {
      const storedTitle = sessionStorage.getItem(STORAGE_TITLE) ?? "";
      const storedDescription = sessionStorage.getItem(STORAGE_DESCRIPTION) ?? "";
      const storedLink = sessionStorage.getItem(STORAGE_LINK) ?? "";
      const storedMileage = parseOfferMileageKm(sessionStorage.getItem(STORAGE_MILEAGE));
      const storedYear = formatOfferCarYearInput(sessionStorage.getItem(STORAGE_CAR_YEAR) ?? "");
      const storedCalc = parseOfferCalcInput(sessionStorage.getItem(STORAGE_CALC));
      let storedEquipment: string[] = [];
      try {
        storedEquipment = JSON.parse(sessionStorage.getItem(STORAGE_EQUIPMENT) ?? "[]") as string[];
        if (!Array.isArray(storedEquipment)) storedEquipment = [];
      } catch {
        storedEquipment = [];
      }
      setSelectionTitle(sessionStorage.getItem(STORAGE_SELECTION) ?? "");
      if (
        storedTitle ||
        storedDescription ||
        storedLink ||
        storedEquipment.length > 0 ||
        storedMileage != null ||
        storedYear ||
        storedCalc
      ) {
        setVariants((current) =>
          current.map((variant, index) =>
            index === 0
              ? {
                  ...variant,
                  vehicleTitle: storedTitle,
                  mileageKm: storedMileage,
                  carYearDigits: storedYear,
                  description: storedDescription,
                  equipmentKeys: storedEquipment.filter((key) => typeof key === "string"),
                  sourceUrl: storedLink,
                  calcInput: storedCalc ?? variant.calcInput,
                  calcEpoch: variant.calcEpoch + 1,
                }
              : variant,
          ),
        );
      }
    } catch {
      // sessionStorage может быть недоступен
    }
  };

  useEffect(() => {
    restoreDraftFromSession();
    setDraftHydrated(true);
  }, []);

  useEffect(() => {
    if (!draftHydrated) return;
    try {
      const first = variants[0];
      sessionStorage.setItem(STORAGE_SELECTION, selectionTitle);
      sessionStorage.setItem(STORAGE_TITLE, first?.vehicleTitle ?? "");
      sessionStorage.setItem(STORAGE_MILEAGE, first?.mileageKm != null ? String(first.mileageKm) : "");
      sessionStorage.setItem(STORAGE_CAR_YEAR, first?.carYearDigits ?? "");
      sessionStorage.setItem(STORAGE_DESCRIPTION, first?.description ?? "");
      sessionStorage.setItem(STORAGE_EQUIPMENT, JSON.stringify(first?.equipmentKeys ?? []));
      sessionStorage.setItem(STORAGE_LINK, first?.sourceUrl ?? "");
      sessionStorage.setItem(STORAGE_CALC, first?.calcInput ? JSON.stringify(first.calcInput) : "");
    } catch {
      // ignore quota
    }
  }, [draftHydrated, selectionTitle, variants]);

  useEffect(() => {
    return () => {
      variantsRef.current.forEach((variant) => {
        variant.photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      });
    };
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const files = filesFromPasteEvent(event);
      if (files.length === 0) return;
      event.preventDefault();
      const added = addPhotosRef.current(files);
      if (added > 0) {
        toast.success(added === 1 ? "Фото из буфера добавлено" : `Добавлено фото из буфера: ${added}`);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const updateActive = (patch: Partial<OfferVariant>) => {
    const id = activeIdRef.current;
    setVariants((current) => current.map((variant) => (variant.id === id ? { ...variant, ...patch } : variant)));
  };

  const snapshotVariant = async (variant: OfferVariant): Promise<OfferVariant> => {
    const captureApi = captureRefFor(variant.id).current;
    let estimateFile: File | null | undefined;
    if (captureApi?.canCapture()) {
      try {
        estimateFile = await captureApi.captureJpeg();
      } catch {
        const label = variant.vehicleTitle.trim() || "этот вариант";
        throw new Error(
          `Не удалось обновить картинку расчёта (${label}) — откройте вариант, нажмите Рассчитать и попробуйте ещё раз`,
        );
      }
    }
    const total = captureApi?.totalWithCar() ?? null;
    const liveInput = captureApi?.currentInput() ?? null;
    const keepLiveCalc = Boolean(liveInput && (variant.calcInput || captureApi?.canCapture()));
    return {
      ...variant,
      calcInput: keepLiveCalc ? liveInput : variant.calcInput,
      estimateFile: estimateFile ?? variant.estimateFile,
      totalLabel: total != null ? formatCurrency(total) : variant.totalLabel,
    };
  };

  const snapshotActive = async (list: OfferVariant[] = variantsRef.current): Promise<OfferVariant[]> => {
    const id = activeIdRef.current;
    return Promise.all(list.map((variant) => (variant.id === id ? snapshotVariant(variant) : variant)));
  };

  const snapshotAll = async (list: OfferVariant[] = variantsRef.current): Promise<OfferVariant[]> => {
    const next: OfferVariant[] = [];
    for (const variant of list) {
      next.push(await snapshotVariant(variant));
    }
    return next;
  };

  const addPhotos = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter(isOfferMediaFile);
    if (incoming.length === 0) {
      toast.error("Можно добавить фото или видео");
      return 0;
    }

    const room = OFFER_MAX_PHOTOS - active.photos.length;
    if (room <= 0) {
      toast.error(`Не больше ${OFFER_MAX_PHOTOS} фото и видео`);
      return 0;
    }

    const accepted: OfferPhoto[] = [];
    for (const file of incoming.slice(0, room)) {
      const video = isVideoOfferFile(file);
      const limit = video ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES;
      if (file.size > limit) {
        toast.error(video ? `«${file.name}» больше 80 МБ` : `«${file.name}» больше 8 МБ`);
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (incoming.length > room) {
      toast.error(`Добавлены первые ${room} файлов, лимит ${OFFER_MAX_PHOTOS}`);
    }
    if (accepted.length > 0) {
      updateActive({ photos: [...active.photos, ...accepted] });
    }
    return accepted.length;
  };
  addPhotosRef.current = addPhotos;

  const handleAddFromClipboard = async () => {
    if (active.photos.length >= OFFER_MAX_PHOTOS) {
      toast.error(`Не больше ${OFFER_MAX_PHOTOS} фото и видео`);
      return;
    }
    setPastingPhotos(true);
    try {
      const files = await filesFromClipboardApi();
      if (files.length === 0) {
        toast.error("В буфере нет фото. На сайте: правая кнопка → Копировать изображение.");
        return;
      }
      const added = addPhotos(files);
      if (added > 0) {
        toast.success(added === 1 ? "Фото из буфера добавлено" : `Добавлено фото из буфера: ${added}`);
      }
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError") {
        toast.error("В буфере нет фото. На сайте: правая кнопка → Копировать изображение.");
        return;
      }
      if (name === "NotAllowedError" || (error instanceof Error && error.message === "CLIPBOARD_UNAVAILABLE")) {
        toast.error("Не удалось прочитать буфер. Скопируйте фото и нажмите Ctrl+V (на Mac ⌘V) на этой странице.");
        return;
      }
      toast.error("Не удалось взять фото из буфера");
    } finally {
      setPastingPhotos(false);
    }
  };

  const removePhoto = (id: string) => {
    const next = active.photos.filter((photo) => photo.id !== id);
    const removed = active.photos.find((photo) => photo.id === id);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    updateActive({ photos: next });
  };

  const handleCopyPreviousSpecs = () => {
    if (!previousVariant) return;
    const from = previousVariant.calcInput;
    if (!from) {
      toast.error("Сначала посчитайте предыдущий вариант");
      return;
    }
    const onto = captureRefFor(active.id).current?.currentInput() ?? active.calcInput;
    updateActive({
      calcInput: copyOfferCalcCharacteristics(from, onto),
      calcEpoch: active.calcEpoch + 1,
      estimateFile: null,
      totalLabel: null,
    });
    toast.success("Скопированы курс, объём и мощность");
  };

  const handleClearEquipment = () => {
    if (active.equipmentKeys.length === 0) {
      toast.error("Ничего не отмечено");
      return;
    }
    updateActive({ equipmentKeys: [] });
    toast.success("Галочки комплектации сброшены");
  };

  const handleCopyPreviousEquipment = () => {
    if (!previousVariant) return;
    if (previousVariant.equipmentKeys.length === 0) {
      toast.error("На предыдущем варианте ничего не отмечено");
      return;
    }
    updateActive({ equipmentKeys: [...previousVariant.equipmentKeys] });
    toast.success("Комплектация скопирована с предыдущего варианта");
  };

  const handleAddVariant = () => {
    if (variants.length >= OFFER_MAX_ITEMS) {
      toast.error(`Не больше ${OFFER_MAX_ITEMS} авто в одной подборке`);
      return;
    }
    const created = createVariant();
    setVariants((current) => [...current, created]);
    setActiveId(created.id);
  };

  const handleSelectVariant = (id: string) => {
    if (id === activeId) return;
    setActiveId(id);
  };

  const handleRemoveVariant = async (id: string) => {
    if (variants.length <= 1) return;
    setSwitching(true);
    try {
      const snapped = id === activeId ? variants : await snapshotActive();
      const removedIndex = snapped.findIndex((variant) => variant.id === id);
      const removed = snapped[removedIndex];
      removed?.photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      const next = snapped.filter((variant) => variant.id !== id);
      setVariants(next);
      if (activeId === id) {
        setActiveId(next[Math.max(0, removedIndex - 1)]?.id ?? next[0]!.id);
      }
    } finally {
      setSwitching(false);
    }
  };

  const collectFilledItems = (list: OfferVariant[]) =>
    list.filter((variant) =>
      variantHasContent(
        variant,
        variant.id === activeIdRef.current,
        captureRefFor(variant.id).current,
      ),
    );

  const publishOfferLink = async (list: OfferVariant[]) => {
    const items = collectFilledItems(list);
    if (items.length === 0) {
      throw new Error("Добавьте марку, комплектацию, описание, ссылку, фото, видео или расчёт");
    }

    const files = items.flatMap((item) => [
      ...item.photos.map((photo) => photo.file),
      ...(item.estimateFile ? [item.estimateFile] : []),
    ]);
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > OFFER_MAX_TOTAL_BYTES) {
      throw new Error("Слишком большой набор файлов — уберите часть фото или видео");
    }

    const created = await api.calculatorOffers.create({
      selectionTitle,
      items: items.map(toOfferFormItem),
    });
    const url = resolvePublicOfferAbsoluteUrl(created.token);
    const clipboard = buildSelectionLinkClipboard(url, {
      selectionTitle,
      itemCount: items.length,
      firstVehicleTitle: items[0]?.vehicleTitle,
      template: captionTemplate,
    });
    try {
      await navigator.clipboard.writeText(clipboard);
    } catch {
      // ссылку всё равно покажем на экране
    }
    setCreatedLink(url);
    setCreatedToken(created.token);
    setOpenLinkInput(created.token);
    return { url, items };
  };

  const updateExistingOfferLink = async (list: OfferVariant[], token: string) => {
    const items = collectFilledItems(list);
    if (items.length === 0) {
      throw new Error("Добавьте марку, комплектацию, описание, ссылку, фото, видео или расчёт");
    }

    const files = items.flatMap((item) => [
      ...item.photos.map((photo) => photo.file),
      ...(item.estimateFile ? [item.estimateFile] : []),
    ]);
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > OFFER_MAX_TOTAL_BYTES) {
      throw new Error("Слишком большой набор файлов — уберите часть фото или видео");
    }

    const updated = await api.calculatorOffers.update(token, {
      selectionTitle,
      items: items.map(toOfferFormItem),
    });
    const url = resolvePublicOfferAbsoluteUrl(updated.token);
    const clipboard = buildSelectionLinkClipboard(url, {
      selectionTitle,
      itemCount: items.length,
      firstVehicleTitle: items[0]?.vehicleTitle,
      template: captionTemplate,
    });
    try {
      await navigator.clipboard.writeText(clipboard);
    } catch {
      // ссылку всё равно покажем
    }
    setCreatedLink(url);
    setCreatedToken(updated.token);
    return { url, items };
  };

  const finishOfferLinkUpdate = async (list: OfferVariant[], token: string) => {
    const { items } = await updateExistingOfferLink(list, token);
    toast.success(items.length > 1 ? "Подборка обновлена" : "Ссылка обновлена", {
      description: "Клиент откроет ту же страницу. Срок снова 30 дней.",
      duration: 6000,
    });
    requestAnimationFrame(() => {
      document.getElementById("offer-created-link")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const list = await snapshotAll();
      setVariants(list);
      const items = collectFilledItems(list);
      if (items.length === 0) {
        toast.error("Добавьте марку, комплектацию, описание, ссылку, фото, видео или расчёт");
        return;
      }

      if (items.length === 1 && isPhoneFileShare()) {
        const only = items[0]!;
        const previewText = buildOfferShareText({
          vehicleTitle: only.vehicleTitle,
          mileageKm: only.mileageKm,
          carYear: parseOfferCarYear(only.carYearDigits),
          description: only.description,
          equipment: snapshotOfferEquipment(only.equipmentKeys, equipmentGroups),
          sourceUrl: only.sourceUrl,
          totalLabel: only.totalLabel,
        });
        if (previewText) {
          try {
            await navigator.clipboard.writeText(previewText);
          } catch {
            // на части телефонов буфер недоступен до шаринга
          }
        }
        const files = [
          ...only.photos.map((photo) => photo.file),
          ...(only.estimateFile ? [only.estimateFile] : []),
        ];
        if (files.length > 0) {
          try {
            await shareOfferPackage({
              title: previewText || "Авто из ImportCRM",
              text: previewText,
              files,
            });
            if (previewText) {
              toast.success("Текст скопирован", {
                description: "Вставьте его в сообщение — Telegram и Max сами подпись не подставляют.",
                duration: 8000,
              });
            }
            return;
          } catch (shareError) {
            if (shareError instanceof DOMException && shareError.name === "AbortError") return;
            if (
              !(shareError instanceof Error) ||
              (shareError.message !== "SHARE_TEXT_ONLY" &&
                shareError.message !== "SHARE_UNAVAILABLE" &&
                shareError.message !== "SHARE_FILES_UNSUPPORTED")
            ) {
              throw shareError;
            }
          }
        }
      }

      await publishOfferLink(list);
      toastCreatedLink(items.length);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось создать ссылку");
    } finally {
      setSharing(false);
    }
  };

  const handleUpdateLink = async () => {
    if (!createdToken) {
      toast.error("Сначала откройте или создайте ссылку");
      return;
    }
    setUpdating(true);
    try {
      const list = await snapshotAll();
      setVariants(list);
      const items = collectFilledItems(list);
      if (items.length === 0) {
        throw new Error("Добавьте марку, комплектацию, описание, ссылку, фото, видео или расчёт");
      }
      const stored = await api.calculatorOffers.get(createdToken);
      if (
        offerCarsDiffer(
          {
            selectionTitle: stored.selectionTitle,
            vehicleTitles: stored.items.map((item) => item.vehicleTitle),
          },
          {
            selectionTitle,
            vehicleTitles: items.map((item) => item.vehicleTitle),
          },
        )
      ) {
        setReplacePrompt({
          fromLabel: offerCarsLabel(
            stored.selectionTitle,
            stored.items.map((item) => item.vehicleTitle),
          ),
          toLabel: offerCarsLabel(
            selectionTitle,
            items.map((item) => item.vehicleTitle),
          ),
          list,
          token: createdToken,
        });
        return;
      }
      await finishOfferLinkUpdate(list, createdToken);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить ссылку");
    } finally {
      setUpdating(false);
    }
  };

  const confirmReplaceOfferCars = async () => {
    if (!replacePrompt) return;
    const pending = replacePrompt;
    setReplacePrompt(null);
    setUpdating(true);
    try {
      await finishOfferLinkUpdate(pending.list, pending.token);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить ссылку");
    } finally {
      setUpdating(false);
    }
  };

  const handleOpenByLink = async () => {
    const token = parseOfferShareTokenFromInput(openLinkInput);
    if (!token) {
      toast.error("Вставьте ссылку подборки");
      return;
    }
    setOpening(true);
    try {
      const loaded = await variantsFromOwnedOffer(token);
      variantsRef.current.forEach((variant) => {
        variant.photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      });
      setSelectionTitle(loaded.selectionTitle);
      setVariants(loaded.variants);
      setActiveId(loaded.variants[0]!.id);
      const url = resolvePublicOfferAbsoluteUrl(token);
      setCreatedLink(url);
      setCreatedToken(token);
      setOpenLinkInput(token);
      toast.success("Подборка открыта", {
        description: "Правите форму и нажмите Обновить ссылку — клиент увидит ту же страницу.",
        duration: 7000,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось открыть подборку");
    } finally {
      setOpening(false);
    }
  };

  const handleSendToTelegram = async () => {
    if (!createdToken) {
      toast.error("Сначала создайте ссылку");
      return;
    }
    if (!user?.telegramChatId) {
      toast.error("Сначала привяжите Chat ID в Настройки → Профиль");
      return;
    }
    setSendingTelegram(true);
    try {
      await api.calculatorOffers.sendToTelegram(createdToken);
      toast.success("Отправлено в Telegram", {
        description: "Сообщение пришло в бот уведомлений. Перешлите его клиенту из чата с ботом.",
        duration: 7000,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить в Telegram");
    } finally {
      setSendingTelegram(false);
    }
  };

  const handleSendToMax = async () => {
    if (!createdToken) {
      toast.error("Сначала создайте ссылку");
      return;
    }
    setSendingMax(true);
    try {
      await api.calculatorOffers.sendToMax(createdToken);
      toast.success("Отправлено в MAX", {
        description: "Сообщение пришло в бот уведомлений. Перешлите его клиенту из чата с ботом.",
        duration: 7000,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось отправить в MAX");
    } finally {
      setSendingMax(false);
    }
  };

  const toastCreatedLink = (itemCount = filledCount) => {
    toast.success(itemCount > 1 ? "Ссылка на подборку создана" : "Ссылка создана", {
      description: "Скопирована в буфер, действует 30 дней.",
      duration: 6000,
    });
    requestAnimationFrame(() => {
      document.getElementById("offer-created-link")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const captionInput = {
    selectionTitle,
    itemCount: Math.max(filledCount, 1),
    firstVehicleTitle: collectFilledItems(variants)[0]?.vehicleTitle ?? active.vehicleTitle,
    template: captionTemplate,
  };

  return (
    <div className="space-y-6 pb-24">
      <Card className="border-0 shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Подбор авто</CardTitle>
          <p className="text-sm text-muted-foreground">
            Одно или несколько авто: фото, видео, комплектация и расчёт. Клиенту уходит одна ссылка на 30 дней.
            Новая подборка открывается без прошлой ссылки. Уже отправленную откройте по адресу и обновите.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <Label htmlFor="offer-open-link">Открыть по ссылке</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="offer-open-link"
                value={openLinkInput}
                onChange={(event) => setOpenLinkInput(event.target.value)}
                placeholder="Вставьте ссылку /o/…"
                disabled={busy}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleOpenByLink();
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleOpenByLink()}
              >
                {opening ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderOpen className="h-3.5 w-3.5" />}
                Открыть
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Подтянется подборка. Правки сохраняйте кнопкой «Обновить ссылку» — адрес для клиента не
              изменится. После обновления страницы ссылка сама не откроется.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {variants.map((variant, index) => {
              const selected = variant.id === active.id;
              return (
                <div key={variant.id} className="flex items-center">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSelectVariant(variant.id)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm transition-colors",
                      selected
                        ? "border-brand bg-brand text-brand-foreground"
                        : "bg-background hover:bg-muted/40",
                    )}
                  >
                    {variantChipLabel(variant, index)}
                  </button>
                  {variants.length > 1 && selected && (
                    <button
                      type="button"
                      disabled={busy}
                      className="-ml-1 rounded-full p-1 text-muted-foreground hover:text-foreground"
                      onClick={() => void handleRemoveVariant(variant.id)}
                      aria-label="Удалить вариант"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {variants.length < OFFER_MAX_ITEMS && (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleAddVariant()}>
                <Plus className="h-3.5 w-3.5" />
                Добавить авто
              </Button>
            )}
          </div>

          {variants.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="offer-selection-title">Название подборки</Label>
              <Input
                id="offer-selection-title"
                value={selectionTitle}
                onChange={(event) => setSelectionTitle(event.target.value.slice(0, OFFER_SELECTION_TITLE_MAX))}
                placeholder="Для Ивана, до 2 млн…"
                maxLength={OFFER_SELECTION_TITLE_MAX}
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="offer-photos">
                Фото и видео ({active.photos.length}/{OFFER_MAX_PHOTOS})
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || pastingPhotos || active.photos.length >= OFFER_MAX_PHOTOS}
                onClick={() => void handleAddFromClipboard()}
              >
                {pastingPhotos ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ClipboardPaste className="h-3.5 w-3.5" />
                )}
                Добавить из буфера
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Фото — до 8 МБ, видео — до 80 МБ. Скопируйте картинку на сайте и нажмите кнопку или Ctrl+V (⌘V). Сохранять файл не нужно.
            </p>
            <input
              ref={photoInputRef}
              id="offer-photos"
              type="file"
              accept={OFFER_MEDIA_ACCEPT}
              multiple
              className="sr-only"
              onChange={(event) => {
                if (event.target.files) addPhotos(event.target.files);
                event.target.value = "";
              }}
            />
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {active.photos.map((photo) => (
                <div key={photo.id} className="relative aspect-square overflow-hidden rounded-lg border bg-muted">
                  {isVideoOfferFile(photo.file) ? (
                    <video
                      src={mediaVideoPreviewSrc(photo.previewUrl)}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img src={photo.previewUrl} alt="" className="h-full w-full object-cover" />
                  )}
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                    onClick={() => removePhoto(photo.id)}
                    aria-label={isVideoOfferFile(photo.file) ? "Удалить видео" : "Удалить фото"}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {active.photos.length < OFFER_MAX_PHOTOS && (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-muted-foreground hover:bg-muted/40"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span className="text-[11px]">Добавить</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="offer-vehicle-title">Марка, модель</Label>
            <Input
              id="offer-vehicle-title"
              value={active.vehicleTitle}
              onChange={(event) => updateActive({ vehicleTitle: event.target.value.slice(0, OFFER_VEHICLE_TITLE_MAX) })}
              placeholder="Toyota Camry, Li L7…"
              maxLength={OFFER_VEHICLE_TITLE_MAX}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="offer-car-year">Год выпуска</Label>
            <Input
              id="offer-car-year"
              inputMode="numeric"
              value={active.carYearDigits}
              onChange={(event) => updateActive({ carYearDigits: formatOfferCarYearInput(event.target.value) })}
              placeholder="2024"
              maxLength={4}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="offer-mileage">Пробег</Label>
            <Input
              id="offer-mileage"
              inputMode="numeric"
              value={formatOfferMileageInput(active.mileageKm)}
              onChange={(event) => updateActive({ mileageKm: parseOfferMileageKm(event.target.value) })}
              placeholder="49 000"
            />
          </div>

          <div className="space-y-2">
            <Label>Комплектация</Label>
            <p className="text-xs text-muted-foreground">
              Что уже стоит на этом авто. Список правит администратор в{" "}
              <span className="whitespace-nowrap">Настройки → Компания</span>.
            </p>
            <div className="flex flex-wrap gap-2">
              {previousVariant ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto whitespace-normal py-2 text-left"
                  disabled={busy}
                  onClick={handleCopyPreviousEquipment}
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Скопировать комплектацию с предыдущего варианта
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-auto whitespace-normal py-2 text-left"
                disabled={busy || active.equipmentKeys.length === 0}
                onClick={handleClearEquipment}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                Сбросить выбранные галочки с комплектации
              </Button>
            </div>
            <OfferEquipmentChecklist
              groups={equipmentGroups}
              selectedKeys={active.equipmentKeys}
              disabled={busy}
              onChange={(equipmentKeys) => updateActive({ equipmentKeys })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="offer-description">Комментарий</Label>
            <Textarea
              id="offer-description"
              value={active.description}
              onChange={(event) => updateActive({ description: event.target.value.slice(0, OFFER_DESCRIPTION_MAX) })}
              placeholder="Состояние, что важно клиенту…"
              rows={4}
              maxLength={OFFER_DESCRIPTION_MAX}
            />
            <p className="text-xs text-muted-foreground">
              {active.description.length}/{OFFER_DESCRIPTION_MAX}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="offer-link">Ссылка на объявление</Label>
            <Input
              id="offer-link"
              type="url"
              inputMode="url"
              value={active.sourceUrl}
              onChange={(event) => updateActive({ sourceUrl: event.target.value })}
              placeholder="https://…"
            />
          </div>
        </CardContent>
      </Card>

      <div className="relative">
        {variants.map((variant) => {
          const isActive = variant.id === active.id;
          const variantIndex = variants.findIndex((item) => item.id === variant.id);
          const previous = variantIndex > 0 ? variants[variantIndex - 1]! : null;
          return (
            <div
              key={variant.id}
              data-offer-variant={variant.id}
              data-offer-variant-active={isActive ? "true" : "false"}
              className={
                isActive
                  ? undefined
                  : "pointer-events-none fixed top-0 w-[24rem] -translate-x-[120vw]"
              }
              aria-hidden={!isActive}
              inert={!isActive ? true : undefined}
            >
              <CustomsCalculator
                key={`${variant.id}-${variant.calcEpoch}`}
                captureApiRef={captureRefFor(variant.id)}
                embedded
                persistLocal={false}
                idPrefix={`${variant.id}-`}
                initialInput={variant.calcInput}
                embeddedActions={
                  isActive && previous ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-auto whitespace-normal py-2 text-left"
                      disabled={busy}
                      onClick={handleCopyPreviousSpecs}
                    >
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      Скопировать характеристики с предыдущего варианта
                    </Button>
                  ) : null
                }
                onCalculated={(input, result) => {
                  setVariants((current) =>
                    current.map((item) =>
                      item.id === variant.id
                        ? { ...item, calcInput: input, totalLabel: formatCurrency(result.totalWithCar) }
                        : item,
                    ),
                  );
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-3 z-30 space-y-3">
        {createdLink && (
          <div id="offer-created-link" className="space-y-2 rounded-xl border bg-card p-3 shadow-lg">
            <p className="text-sm font-medium">Ссылка клиенту · 30 дней</p>
            <p className="break-all text-xs text-muted-foreground">{createdLink}</p>
            <p className="text-xs text-muted-foreground">
              «Обновить ссылку» сохраняет правки сюда. Если в форме другое авто, сначала спросим
              подтверждение. «Поделиться» создаст новую ссылку.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="brand"
                disabled={busy}
                onClick={() => void handleUpdateLink()}
              >
                {updating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Обновить ссылку
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(buildSelectionLinkClipboard(createdLink, captionInput));
                  toast.success("Ссылка скопирована");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Копировать ссылку
              </Button>
              <Button
                type="button"
                size="sm"
                variant="brand"
                disabled={sendingTelegram}
                onClick={() => void handleSendToTelegram()}
              >
                {sendingTelegram ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Отправить в Telegram
              </Button>
              <Button
                type="button"
                size="sm"
                variant="brand"
                disabled={sendingMax}
                onClick={() => void handleSendToMax()}
              >
                {sendingMax ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Отправить в МАКС
              </Button>
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <AddOfferToDealButton
            disabled={busy}
            selectionTitle={selectionTitle}
            collectItems={async () => {
              const list = await snapshotAll();
              setVariants(list);
              return collectFilledItems(list).map(toOfferFormItem);
            }}
          />
          <Button
            type="button"
            variant="brand"
            className="h-12 w-full shadow-lg"
            disabled={busy}
            onClick={() => void handleShare()}
          >
            {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            Поделиться
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(replacePrompt)} onOpenChange={(open) => !open && setReplacePrompt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>На ссылке другое авто</DialogTitle>
            <DialogDescription>
              Сейчас клиент по этой ссылке видит «{replacePrompt?.fromLabel}». В форме «
              {replacePrompt?.toLabel}». Если обновить ссылку, прежнее авто с неё пропадёт.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setReplacePrompt(null)}>
              Отмена
            </Button>
            <Button type="button" variant="brand" onClick={() => void confirmReplaceOfferCars()}>
              Заменить авто на ссылке
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
