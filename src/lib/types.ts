import {
  DealStageType,
  DocumentStatus,
  MediaType,
  NotificationType,
} from "@prisma/client";

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}

export interface User {
  id: string;
  name: string;
  email: string;
  telegramChatId?: string | null;
  maxUserId?: string | null;
  createdAt: string;
  companyId?: string;
  isPlatformAdmin?: boolean;
  company?: { id: string; name: string; slug: string } | null;
  role: { id: string; name: string };
  clientDeal?: { id: string; clientName: string } | null;
  _count?: {
    deals?: number;
    comments?: number;
  };
}

export interface AuthProfile {
  id: string;
  name: string;
  email: string;
  companyId: string;
  isPlatformAdmin: boolean;
  company: { id: string; name: string; slug: string };
  role: { id: string; name: string };
  isCurrent: boolean;
}

export interface CompanyListItem {
  id: string;
  name: string;
  slug: string;
  telegramBotUsername: string | null;
  telegramConnectedAt: string | null;
  createdAt: string;
  _count: { users: number; deals: number };
}

export interface DealStageReminderSettings {
  enabled: boolean;
  intervalDays: number;
  sendTime: string;
  timeZone: string;
  nextAt: string | null;
  activeOnStage: boolean;
  managersMissingTelegram: Array<{ id: string; name: string }>;
  hasManager: boolean;
}

export interface CompanyTelegramBotSettings {
  companyId: string;
  companyName: string;
  companySlug: string;
  connected: boolean;
  botId: string | null;
  botUsername: string | null;
  botName: string | null;
  defaultChatId: string | null;
  connectedAt: string | null;
  hasToken: boolean;
  tokenMasked: string | null;
}

export interface CompanyMaxBotSettings {
  companyId: string;
  companyName: string;
  companySlug: string;
  connected: boolean;
  botId: string | null;
  botUsername: string | null;
  botName: string | null;
  connectedAt: string | null;
  hasToken: boolean;
  tokenMasked: string | null;
}

export interface CompanyGoogleCalendarSettings {
  configured: boolean;
  connected: boolean;
  googleEmail: string | null;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface DealManager {
  id: string;
  name: string;
  email: string;
}

export interface DealListItem {
  id: string;
  clientName: string;
  phone?: string | null;
  email?: string | null;
  vin: string;
  carBrand?: string | null;
  carModel?: string | null;
  carYear?: number | null;
  purchasePrice?: number | null;
  prepayment?: number | null;
  balance?: number | null;
  destinationCity: string;
  destinationCountry: string;
  customFields?: Record<string, string>;
  managerId: string | null;
  managerIds: string[];
  clientUserId?: string | null;
  clientUser?: {
    id: string;
    name: string;
    email: string;
  } | null;
  currentStage: DealStageType;
  stageEnteredAt: string;
  expectedArrival?: string | null;
  actualArrival?: string | null;
  priority: number;
  archivedAt?: string | null;
  importProcessEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  manager: DealManager | null;
  managers: DealManager[];
  _count?: {
    comments: number;
    tasks: number;
    documents: number;
    reminders: number;
  };
}

export interface MediaItem {
  id: string;
  type: MediaType;
  fileName: string;
  fileKey?: string;
  thumbnailKey?: string | null;
  fileUrl: string;
  thumbnailUrl?: string | null;
  size: number;
  dealId?: string | null;
  taskId?: string | null;
  uploadedById: string;
  uploadedAt: string;
  uploadedBy?: { id: string; name: string; email: string };
}

export interface SearchProcessLinks {
  inspectionLink: string | null;
  chinaAutotecaLink: string | null;
  exchangeRate: number | null;
}

export interface SearchProcessData {
  entries: SearchProcessEntry[];
  links: SearchProcessLinks;
}

export interface ImportProcessEntry {
  id: string;
  dealId: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  media: MediaItem[];
}

export interface CarCarrierTrackingPoint {
  id: string;
  dealId: string;
  latitude: number;
  longitude: number;
  title: string;
  description: string;
  recordedAt: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  media: MediaItem[];
}

export interface CarCarrierDestination {
  latitude: number;
  longitude: number;
  title: string;
}

export interface CarCarrierTrackingData {
  points: CarCarrierTrackingPoint[];
  destination: CarCarrierDestination | null;
}

export interface GeocodeResult {
  displayName: string;
  shortName: string;
  latitude: number;
  longitude: number;
}

export interface SearchProcessEntry {
  id: string;
  dealId: string;
  description: string;
  clientFeedback?: string | null;
  clientFeedbackAt?: string | null;
  publishedAt?: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  media: MediaItem[];
  estimate?: SearchProcessEntryEstimate | null;
}

export interface SearchProcessEntryEstimate {
  id: string;
  searchProcessEntryId: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  price: number;
  currency: "RUB" | "USD" | "CNY" | "KRW";
  powerHp: number;
  volumeCc: number;
  carYear: number;
  note?: string | null;
  input: import("@/lib/customs-calculator").CustomsCalculatorInput;
  result: import("@/lib/customs-calculator").CustomsCalculatorResult;
  totalWithCar: number;
}

export interface DealDetail extends DealListItem {
  clientUser?: {
    id: string;
    name: string;
    email: string;
    createdAt: string;
    telegramChatId?: string | null;
    maxUserId?: string | null;
  } | null;
  documents: DocumentItem[];
  shipment?: Shipment | null;
  comments: CommentItem[];
  stageHistory: StageHistoryItem[];
  media?: MediaItem[];
}

export interface DocumentItem {
  id: string;
  dealId: string;
  type: string;
  status: DocumentStatus;
  fileUrl?: string | null;
  uploadedAt?: string | null;
}

export interface Shipment {
  id: string;
  dealId: string;
  purchaseDate?: string | null;
  shippingDate?: string | null;
  expectedArrival?: string | null;
  actualArrival?: string | null;
  customsCompleted?: string | null;
}

export interface CommentItem {
  id: string;
  text: string;
  dealId: string;
  authorId: string;
  createdAt: string;
  author: { id: string; name: string; email: string; role?: { name: string } };
}

export interface StageHistoryItem {
  id: string;
  dealId: string;
  fromStage: DealStageType;
  toStage: DealStageType;
  changedById: string;
  createdAt: string;
  changedBy: { id: string; name: string; email: string };
}

export interface ColleagueRequestItem {
  id: string;
  dealId: string;
  authorId: string;
  assigneeId: string;
  kind: "CALCULATE" | "DOCUMENT" | "CUSTOM";
  message: string;
  status: "OPEN" | "DONE";
  createdAt: string;
  completedAt: string | null;
  author: { id: string; name: string };
  assignee: { id: string; name: string };
}

export interface ReminderItem {
  id: string;
  dealId: string;
  title: string;
  dueDate: string;
  completed: boolean;
  createdAt: string;
  deal?: {
    id: string;
    clientName: string;
    vin: string;
    managerId: string | null;
  };
}

export interface TodayDealItem {
  id: string;
  clientName: string;
  vin: string;
  carBrand: string | null;
  carModel: string | null;
  currentStage: DealStageType;
  stageEnteredAt: string;
  expectedArrival?: string | null;
}

export interface TodayCommentItem {
  id: string;
  text: string;
  createdAt: string;
  authorName: string;
  dealId: string;
  clientName: string;
  vin: string;
}

export interface TodayCustomsItem {
  dealId: string;
  clientName: string;
  carLabel: string;
  date: string;
}

export interface TodayBoard {
  generatedAt: string;
  reminders: ReminderItem[];
  staleDeals: TodayDealItem[];
  comments: TodayCommentItem[];
  arrivals: TodayDealItem[];
  customs?: TodayCustomsItem[];
}

export interface DealFinancialSummary {
  prepayment: number;
  balance: number;
  clientTotal: number;
  expensesTotal: number;
  estimatedMargin: number;
}

export interface EmailTemplateItem {
  key: string;
  name: string;
  subject: string;
  textBody: string;
  htmlTitle: string;
  description: string | null;
  updatedAt: string;
  updatedById?: string | null;
  placeholders?: string[];
}

export interface TelegramTemplateItem {
  key: string;
  name: string;
  textBody: string;
  description: string | null;
  updatedAt: string;
  updatedById?: string | null;
  placeholders?: string[];
}

export interface ClientStageMessageItem {
  stage: string;
  label: string;
  textBody: string;
  updatedAt: string;
  updatedById?: string | null;
}

export interface NotificationItem {
  id: string;
  dealId?: string | null;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
  deal?: {
    id: string;
    clientName: string;
    vin: string;
    currentStage: DealStageType;
  } | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface Role {
  id: string;
  name: string;
}

export interface DashboardStats {
  total: number;
  completed: number;
  eta: number;
}

export interface DashboardArrivalEvent {
  dealId: string;
  clientName: string;
  carLabel: string;
  vin: string;
  date: string;
  kind: "customs" | "arrival";
  currentStage: DealStageType;
}

export interface DashboardChartData {
  byStage: { stage: DealStageType; name: string; value: number }[];
  stageBar: { stage: DealStageType; name: string; count: number }[];
  statusPie: { name: string; value: number }[];
  /** Распределение сделок по стране экспорта (из карточек). */
  exportCountryPie: { name: string; value: number; percent: number }[];
  etaDeals: { dealId: string; name: string; clientName: string; days: number; date: string }[];
  etaTimeline: { week: string; label: string; count: number }[];
}

export interface DashboardRecentDeal {
  id: string;
  clientName: string;
  vin: string;
  carBrand: string | null;
  carModel: string | null;
  currentStage: DealStageType;
  expectedArrival: string | null;
  prepayment: number | null;
  updatedAt: string;
  manager: { id: string; name: string } | null;
}

export interface DashboardManagerStat {
  managerId: string;
  managerName: string;
  stats: DashboardStats;
}

export interface DashboardData {
  stats: DashboardStats;
  charts: DashboardChartData;
  arrivalEvents: DashboardArrivalEvent[];
  recentDeals: DashboardRecentDeal[];
  managerStats?: DashboardManagerStat[];
}

export interface ClientPortalDeal {
  id: string;
  clientName: string;
  vin: string;
  carBrand?: string | null;
  carModel?: string | null;
  carYear?: number | null;
  destinationCity: string;
  destinationCountry: string;
  customFields?: Record<string, string>;
  currentStage: DealStageType;
  stageLabel: string;
  stageMessage: string;
  expectedArrival?: string | null;
  actualArrival?: string | null;
  managerId: string | null;
  managerIds?: string[];
  manager: DealManager | null;
  managers?: DealManager[];
  documents: {
    id: string;
    dealId: string;
    type: string;
    label: string;
    status: DocumentStatus;
    fileUrl?: string | null;
    uploadedAt?: string | null;
  }[];
  shipment?: Shipment | null;
  stageHistory: {
    id: string;
    fromStage: DealStageType;
    toStage: DealStageType;
    fromLabel: string;
    toLabel: string;
    createdAt: string;
  }[];
  comments: {
    id: string;
    dealId: string;
    text: string;
    authorId: string;
    createdAt: string;
    author: { id: string; name: string; email: string; role?: { name: string } };
  }[];
  searchProcess: {
    id: string;
    description: string;
    sortOrder: number;
    variantNumber: number;
    clientFeedback?: string | null;
    clientFeedbackAt?: string | null;
    media: MediaItem[];
    estimate?: SearchProcessEntryEstimate | null;
  }[];
  searchProcessLinks: SearchProcessLinks;
  importProcessEnabled: boolean;
  importProcess: {
    id: string;
    description: string;
    sortOrder: number;
    stageNumber: number;
    media: MediaItem[];
  }[];
  carCarrierTracking: CarCarrierTrackingPoint[];
  carCarrierDestination: CarCarrierDestination | null;
  media: MediaItem[];
}
