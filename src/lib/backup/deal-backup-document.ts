import { displayStoredFileName } from "@/lib/storage/local-uploads";

export const DEAL_BACKUP_FORMAT = "auto-crm.deals";
export const DEAL_BACKUP_VERSION = 1;

export type BackupUserRef = {
  id: string;
  name: string;
  email: string;
};

export type BackupStoredFile = {
  path: string | null;
  fileName: string;
  size: number | null;
  missing: boolean;
};

export type BackupMedia = {
  id: string;
  type: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  uploadedBy: BackupUserRef | null;
  file: BackupStoredFile;
  thumbnail: BackupStoredFile | null;
};

export type DealBackupCounts = {
  deals: number;
  documents: number;
  media: number;
  files: number;
  missingFiles: number;
};

export type DealBackupDocument = {
  format: typeof DEAL_BACKUP_FORMAT;
  version: typeof DEAL_BACKUP_VERSION;
  exportedAt: string;
  company: { id: string; name: string };
  counts: DealBackupCounts;
  deals: BackupDeal[];
};

export type BackupFileRequest = {
  storedKey: string | null;
  fileName: string;
  zipPath: string;
};

export type ResolveBackupFile = (request: BackupFileRequest) => Promise<BackupStoredFile>;

type UserSource = {
  id: string;
  name: string;
  email: string;
} | null;

type MediaSource = {
  id: string;
  type: string;
  fileName: string;
  fileUrl: string;
  thumbnailUrl: string | null;
  size: number;
  uploadedAt: string;
  uploadedBy: UserSource;
  taskId?: string | null;
  searchProcessEntryId?: string | null;
  importProcessEntryId?: string | null;
  carCarrierTrackingPointId?: string | null;
  catalogVehicleId?: string | null;
  catalogVehicleTrimId?: string | null;
};

type CatalogVehicleSource = {
  id: string;
  titleRu: string;
  titleZh: string;
  brand: string | null;
  model: string | null;
  carYear: number | null;
  vin: string | null;
} | null;

export type DealBackupSource = {
  id: string;
  clientName: string;
  phone: string | null;
  email: string | null;
  vin: string;
  carBrand: string | null;
  carModel: string | null;
  carYear: number | null;
  purchasePrice: number | null;
  prepayment: number | null;
  balance: number | null;
  destinationCity: string;
  destinationCountry: string;
  customFields: unknown;
  currentStage: string;
  stageEnteredAt: string;
  stageReminderEnabled: boolean;
  stageReminderIntervalDays: number;
  stageReminderSendTime: string;
  stageReminderTimeZone: string;
  stageReminderNextAt: string | null;
  expectedArrival: string | null;
  actualArrival: string | null;
  priority: number;
  inspectionLink: string | null;
  chinaAutotecaLink: string | null;
  searchProcessExchangeRate: number | null;
  importProcessEnabled: boolean;
  carCarrierDestinationLat: number | null;
  carCarrierDestinationLng: number | null;
  carCarrierDestinationTitle: string;
  createdAt: string;
  updatedAt: string;
  manager: UserSource;
  clientUser: UserSource;
  managerAssignments: { manager: UserSource }[];
  documents: {
    id: string;
    type: string;
    status: string;
    fileUrl: string | null;
    uploadedAt: string | null;
    uploadedBy: UserSource;
  }[];
  comments: { id: string; text: string; createdAt: string; author: UserSource }[];
  stageHistory: {
    id: string;
    fromStage: string;
    toStage: string;
    createdAt: string;
    changedBy: UserSource;
  }[];
  tasks: {
    id: string;
    title: string;
    description: string | null;
    link: string | null;
    createdAt: string;
    createdBy: UserSource;
    media: MediaSource[];
  }[];
  shipment: {
    id: string;
    purchaseDate: string | null;
    shippingDate: string | null;
    expectedArrival: string | null;
    actualArrival: string | null;
    customsCompleted: string | null;
  } | null;
  reminders: {
    id: string;
    title: string;
    dueDate: string;
    completed: boolean;
    notifiedAt: string | null;
    createdAt: string;
  }[];
  colleagueRequests: {
    id: string;
    kind: string;
    message: string;
    status: string;
    createdAt: string;
    completedAt: string | null;
    author: UserSource;
    assignee: UserSource;
  }[];
  additionalOptions: {
    id: string;
    optionKey: string;
    label: string | null;
    groupId: string | null;
    isCustom: boolean;
    checked: boolean;
    createdAt: string;
    updatedAt: string;
    updatedBy: UserSource;
  }[];
  expenses: {
    id: string;
    description: string;
    amount: number;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
  }[];
  customsEstimates: {
    id: string;
    input: unknown;
    result: unknown;
    totalWithCar: number;
    note: string | null;
    createdAt: string;
    createdBy: UserSource;
  }[];
  searchProcessEntries: {
    id: string;
    description: string;
    clientFeedback: string | null;
    clientFeedbackAt: string | null;
    publishedAt: string | null;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    catalogVehicle: CatalogVehicleSource;
    media: MediaSource[];
    customsEstimate: {
      id: string;
      price: number;
      currency: string;
      powerHp: number;
      volumeCc: number;
      carYear: number;
      input: unknown;
      result: unknown;
      totalWithCar: number;
      note: string | null;
      createdAt: string;
      updatedAt: string;
      createdBy: UserSource;
    } | null;
  }[];
  importProcessEntries: {
    id: string;
    description: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    media: MediaSource[];
  }[];
  carCarrierTrackingPoints: {
    id: string;
    latitude: number;
    longitude: number;
    title: string;
    description: string;
    recordedAt: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    media: MediaSource[];
  }[];
  media: MediaSource[];
};

type BackupDeal = {
  id: string;
  clientName: string;
  phone: string | null;
  email: string | null;
  vin: string;
  carBrand: string | null;
  carModel: string | null;
  carYear: number | null;
  purchasePrice: number | null;
  prepayment: number | null;
  balance: number | null;
  destinationCity: string;
  destinationCountry: string;
  customFields: unknown;
  currentStage: string;
  stageEnteredAt: string;
  stageReminderEnabled: boolean;
  stageReminderIntervalDays: number;
  stageReminderSendTime: string;
  stageReminderTimeZone: string;
  stageReminderNextAt: string | null;
  expectedArrival: string | null;
  actualArrival: string | null;
  priority: number;
  inspectionLink: string | null;
  chinaAutotecaLink: string | null;
  searchProcessExchangeRate: number | null;
  importProcessEnabled: boolean;
  carCarrierDestinationLat: number | null;
  carCarrierDestinationLng: number | null;
  carCarrierDestinationTitle: string;
  createdAt: string;
  updatedAt: string;
  manager: BackupUserRef | null;
  clientUser: BackupUserRef | null;
  managers: BackupUserRef[];
  documents: {
    id: string;
    type: string;
    status: string;
    uploadedAt: string | null;
    uploadedBy: BackupUserRef | null;
    file: BackupStoredFile;
  }[];
  comments: { id: string; text: string; createdAt: string; author: BackupUserRef | null }[];
  stageHistory: {
    id: string;
    fromStage: string;
    toStage: string;
    createdAt: string;
    changedBy: BackupUserRef | null;
  }[];
  tasks: {
    id: string;
    title: string;
    description: string | null;
    link: string | null;
    createdAt: string;
    createdBy: BackupUserRef | null;
    media: BackupMedia[];
  }[];
  shipment: DealBackupSource["shipment"];
  reminders: DealBackupSource["reminders"];
  colleagueRequests: {
    id: string;
    kind: string;
    message: string;
    status: string;
    createdAt: string;
    completedAt: string | null;
    author: BackupUserRef | null;
    assignee: BackupUserRef | null;
  }[];
  additionalOptions: {
    id: string;
    optionKey: string;
    label: string | null;
    groupId: string | null;
    isCustom: boolean;
    checked: boolean;
    createdAt: string;
    updatedAt: string;
    updatedBy: BackupUserRef | null;
  }[];
  expenses: DealBackupSource["expenses"];
  customsEstimates: {
    id: string;
    input: unknown;
    result: unknown;
    totalWithCar: number;
    note: string | null;
    createdAt: string;
    createdBy: BackupUserRef | null;
  }[];
  searchProcessEntries: {
    id: string;
    description: string;
    clientFeedback: string | null;
    clientFeedbackAt: string | null;
    publishedAt: string | null;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    catalogVehicle: CatalogVehicleSource;
    media: BackupMedia[];
    customsEstimate: {
      id: string;
      price: number;
      currency: string;
      powerHp: number;
      volumeCc: number;
      carYear: number;
      input: unknown;
      result: unknown;
      totalWithCar: number;
      note: string | null;
      createdAt: string;
      updatedAt: string;
      createdBy: BackupUserRef | null;
    } | null;
  }[];
  importProcessEntries: {
    id: string;
    description: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    media: BackupMedia[];
  }[];
  carCarrierTrackingPoints: {
    id: string;
    latitude: number;
    longitude: number;
    title: string;
    description: string;
    recordedAt: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    media: BackupMedia[];
  }[];
  media: BackupMedia[];
};

function userRef(user: UserSource | undefined): BackupUserRef | null {
  if (!user?.id || !user.email) return null;
  return { id: user.id, name: user.name ?? "", email: user.email };
}

function safeId(id: string): string {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    throw new Error("Недопустимый идентификатор в резервной копии");
  }
  return id;
}

function fileExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/(\.[a-z0-9]{1,8})$/);
  return match?.[1] ?? "";
}

export function storedFileLabel(storedKey: string, fallback: string): string {
  const base = storedKey.split("/").pop() || fallback;
  try {
    return displayStoredFileName(base) || fallback;
  } catch {
    return fallback;
  }
}

function catalogSnapshot(vehicle: CatalogVehicleSource | undefined): CatalogVehicleSource {
  if (!vehicle?.id) return null;
  return {
    id: vehicle.id,
    titleRu: vehicle.titleRu ?? "",
    titleZh: vehicle.titleZh ?? "",
    brand: vehicle.brand ?? null,
    model: vehicle.model ?? null,
    carYear: vehicle.carYear ?? null,
    vin: vehicle.vin ?? null,
  };
}

function isDealGalleryMedia(media: MediaSource): boolean {
  return (
    !media.taskId &&
    !media.searchProcessEntryId &&
    !media.importProcessEntryId &&
    !media.carCarrierTrackingPointId &&
    !media.catalogVehicleId &&
    !media.catalogVehicleTrimId
  );
}

export async function buildDealBackupDocument(input: {
  company: { id: string; name: string };
  exportedAt: string;
  deals: DealBackupSource[];
  resolveFile: ResolveBackupFile;
}): Promise<DealBackupDocument> {
  const filePaths = new Set<string>();
  let documents = 0;
  let media = 0;
  let missingFiles = 0;

  const note = (file: BackupStoredFile | null) => {
    if (!file) return;
    if (file.missing || !file.path) {
      missingFiles += 1;
      return;
    }
    filePaths.add(file.path);
  };

  const resolveMedia = async (item: MediaSource): Promise<BackupMedia> => {
    media += 1;
    const fileName = item.fileName || "file";
    const file = await input.resolveFile({
      storedKey: item.fileUrl || null,
      fileName,
      zipPath: `files/media/${safeId(item.id)}${fileExtension(fileName)}`,
    });
    note(file);

    let thumbnail: BackupStoredFile | null = null;
    if (item.thumbnailUrl && item.thumbnailUrl !== item.fileUrl) {
      thumbnail = await input.resolveFile({
        storedKey: item.thumbnailUrl,
        fileName: `${item.id}-thumb.jpg`,
        zipPath: `files/thumbs/${safeId(item.id)}.jpg`,
      });
      note(thumbnail);
    } else if (item.thumbnailUrl) {
      thumbnail = file;
    }

    return {
      id: item.id,
      type: item.type,
      fileName,
      size: item.size,
      uploadedAt: item.uploadedAt,
      uploadedBy: userRef(item.uploadedBy),
      file,
      thumbnail,
    };
  };

  const deals: BackupDeal[] = [];
  for (const deal of input.deals) {
    const dealDocuments = [];
    for (const document of deal.documents ?? []) {
      documents += 1;
      const fileName = document.fileUrl ? storedFileLabel(document.fileUrl, document.type) : document.type;
      const file = await input.resolveFile({
        storedKey: document.fileUrl,
        fileName,
        zipPath: `files/documents/${safeId(document.id)}${fileExtension(fileName)}`,
      });
      note(file);
      dealDocuments.push({
        id: document.id,
        type: document.type,
        status: document.status,
        uploadedAt: document.uploadedAt,
        uploadedBy: userRef(document.uploadedBy),
        file,
      });
    }

    deals.push({
      id: deal.id,
      clientName: deal.clientName,
      phone: deal.phone,
      email: deal.email,
      vin: deal.vin,
      carBrand: deal.carBrand,
      carModel: deal.carModel,
      carYear: deal.carYear,
      purchasePrice: deal.purchasePrice,
      prepayment: deal.prepayment,
      balance: deal.balance,
      destinationCity: deal.destinationCity,
      destinationCountry: deal.destinationCountry,
      customFields: deal.customFields ?? {},
      currentStage: deal.currentStage,
      stageEnteredAt: deal.stageEnteredAt,
      stageReminderEnabled: deal.stageReminderEnabled,
      stageReminderIntervalDays: deal.stageReminderIntervalDays,
      stageReminderSendTime: deal.stageReminderSendTime,
      stageReminderTimeZone: deal.stageReminderTimeZone,
      stageReminderNextAt: deal.stageReminderNextAt,
      expectedArrival: deal.expectedArrival,
      actualArrival: deal.actualArrival,
      priority: deal.priority,
      inspectionLink: deal.inspectionLink,
      chinaAutotecaLink: deal.chinaAutotecaLink,
      searchProcessExchangeRate: deal.searchProcessExchangeRate,
      importProcessEnabled: deal.importProcessEnabled,
      carCarrierDestinationLat: deal.carCarrierDestinationLat,
      carCarrierDestinationLng: deal.carCarrierDestinationLng,
      carCarrierDestinationTitle: deal.carCarrierDestinationTitle,
      createdAt: deal.createdAt,
      updatedAt: deal.updatedAt,
      manager: userRef(deal.manager),
      clientUser: userRef(deal.clientUser),
      managers: (deal.managerAssignments ?? [])
        .map((assignment) => userRef(assignment.manager))
        .filter((manager): manager is BackupUserRef => manager !== null),
      documents: dealDocuments,
      comments: (deal.comments ?? []).map((comment) => ({
        id: comment.id,
        text: comment.text,
        createdAt: comment.createdAt,
        author: userRef(comment.author),
      })),
      stageHistory: (deal.stageHistory ?? []).map((entry) => ({
        id: entry.id,
        fromStage: entry.fromStage,
        toStage: entry.toStage,
        createdAt: entry.createdAt,
        changedBy: userRef(entry.changedBy),
      })),
      tasks: await Promise.all(
        (deal.tasks ?? []).map(async (task) => ({
          id: task.id,
          title: task.title,
          description: task.description,
          link: task.link,
          createdAt: task.createdAt,
          createdBy: userRef(task.createdBy),
          media: await Promise.all((task.media ?? []).map(resolveMedia)),
        })),
      ),
      shipment: deal.shipment
        ? {
            id: deal.shipment.id,
            purchaseDate: deal.shipment.purchaseDate,
            shippingDate: deal.shipment.shippingDate,
            expectedArrival: deal.shipment.expectedArrival,
            actualArrival: deal.shipment.actualArrival,
            customsCompleted: deal.shipment.customsCompleted,
          }
        : null,
      reminders: deal.reminders ?? [],
      colleagueRequests: (deal.colleagueRequests ?? []).map((request) => ({
        id: request.id,
        kind: request.kind,
        message: request.message,
        status: request.status,
        createdAt: request.createdAt,
        completedAt: request.completedAt,
        author: userRef(request.author),
        assignee: userRef(request.assignee),
      })),
      additionalOptions: (deal.additionalOptions ?? []).map((option) => ({
        id: option.id,
        optionKey: option.optionKey,
        label: option.label,
        groupId: option.groupId,
        isCustom: option.isCustom,
        checked: option.checked,
        createdAt: option.createdAt,
        updatedAt: option.updatedAt,
        updatedBy: userRef(option.updatedBy),
      })),
      expenses: deal.expenses ?? [],
      customsEstimates: (deal.customsEstimates ?? []).map((estimate) => ({
        id: estimate.id,
        input: estimate.input,
        result: estimate.result,
        totalWithCar: estimate.totalWithCar,
        note: estimate.note,
        createdAt: estimate.createdAt,
        createdBy: userRef(estimate.createdBy),
      })),
      searchProcessEntries: await Promise.all(
        (deal.searchProcessEntries ?? []).map(async (entry) => ({
          id: entry.id,
          description: entry.description,
          clientFeedback: entry.clientFeedback,
          clientFeedbackAt: entry.clientFeedbackAt,
          publishedAt: entry.publishedAt,
          sortOrder: entry.sortOrder,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          catalogVehicle: catalogSnapshot(entry.catalogVehicle),
          media: await Promise.all((entry.media ?? []).map(resolveMedia)),
          customsEstimate: entry.customsEstimate
            ? {
                id: entry.customsEstimate.id,
                price: entry.customsEstimate.price,
                currency: entry.customsEstimate.currency,
                powerHp: entry.customsEstimate.powerHp,
                volumeCc: entry.customsEstimate.volumeCc,
                carYear: entry.customsEstimate.carYear,
                input: entry.customsEstimate.input,
                result: entry.customsEstimate.result,
                totalWithCar: entry.customsEstimate.totalWithCar,
                note: entry.customsEstimate.note,
                createdAt: entry.customsEstimate.createdAt,
                updatedAt: entry.customsEstimate.updatedAt,
                createdBy: userRef(entry.customsEstimate.createdBy),
              }
            : null,
        })),
      ),
      importProcessEntries: await Promise.all(
        (deal.importProcessEntries ?? []).map(async (entry) => ({
          id: entry.id,
          description: entry.description,
          sortOrder: entry.sortOrder,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          media: await Promise.all((entry.media ?? []).map(resolveMedia)),
        })),
      ),
      carCarrierTrackingPoints: await Promise.all(
        (deal.carCarrierTrackingPoints ?? []).map(async (point) => ({
          id: point.id,
          latitude: point.latitude,
          longitude: point.longitude,
          title: point.title,
          description: point.description,
          recordedAt: point.recordedAt,
          sortOrder: point.sortOrder,
          createdAt: point.createdAt,
          updatedAt: point.updatedAt,
          media: await Promise.all((point.media ?? []).map(resolveMedia)),
        })),
      ),
      media: await Promise.all((deal.media ?? []).filter(isDealGalleryMedia).map(resolveMedia)),
    });
  }

  return {
    format: DEAL_BACKUP_FORMAT,
    version: DEAL_BACKUP_VERSION,
    exportedAt: input.exportedAt,
    company: { id: input.company.id, name: input.company.name },
    counts: {
      deals: deals.length,
      documents,
      media,
      files: filePaths.size,
      missingFiles,
    },
    deals,
  };
}
