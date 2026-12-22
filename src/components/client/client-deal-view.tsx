"use client";

import { MediaType } from "@prisma/client";
import { useCallback, useEffect, useState } from "react";
import {
  Download,
  MapPin,
  Play,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { DealActivityTimeline } from "@/components/deals/deal-activity-timeline";
import { ClientDealProgress } from "@/components/client/client-deal-progress";
import { ClientImportProcessView } from "@/components/client/client-import-process-view";
import { ClientPageTabsNav } from "@/components/client/client-page-tabs-nav";
import { DealAdditionalOptions } from "@/components/deals/deal-additional-options";
import { DealComments } from "@/components/deals/deal-comments";
import { DealCustomsEstimatesPanel } from "@/components/deals/deal-customs-estimates-panel";
import { DealDocuments } from "@/components/deals/deal-documents";
import { DealLogistics } from "@/components/deals/deal-logistics";
import { SearchProcessEntryEstimatePanel } from "@/components/deals/search-process-entry-estimate";
import { SearchProcessLinksPanel } from "@/components/deals/search-process-links";
import { SearchProcessVariantFeedback } from "@/components/client/search-process-variant-feedback";
import { MediaGallery } from "@/components/media/media-gallery";
import { MediaPreviewDialog } from "@/components/media/media-preview-dialog";
import { MediaThumb } from "@/components/media/media-thumb";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible-panel";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { useScrollToTabPanel } from "@/hooks/use-scroll-to-tab-panel";
import { api } from "@/lib/api-client";
import { STAGE_COLORS } from "@/lib/constants";
import { getMediaDownloadUrl } from "@/lib/media-urls";
import { ClientPortalDeal, MediaItem } from "@/lib/types";
import type { DealActivityItem } from "@/lib/services/deal-activity";
import { cn, formatDate, formatFileSize } from "@/lib/utils";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { enabledCustomDealFields, parseCustomFieldValues } from "@/lib/company-workspace/helpers";

interface PreviewState {
  items: MediaItem[];
  currentId: string;
}

export function ClientDealView() {
  const { user } = useAuth();
  const { settings } = useCompanyWorkspace();
  const [deal, setDeal] = useState<ClientPortalDeal | null>(null);
  const [activity, setActivity] = useState<DealActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [activeTab, setActiveTab] = useState("documents");
  const [detailsOpen, setDetailsOpen] = useState(false);

  useScrollToTabPanel(activeTab);

  const refreshDeal = useCallback(async () => {
    try {
      const data = await api.myDeal.get();
      const activityData = await api.deals.activity(data.id);
      setDeal(data);
      setActivity(activityData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось обновить данные");
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.myDeal.get();
      const activityData = await api.deals.activity(data.id);
      setDeal(data);
      setActivity(activityData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось загрузить карточку");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openPreview = (items: MediaItem[], item: MediaItem) => {
    setPreview({ items, currentId: item.id });
  };

  const previewMedia =
    preview?.items.find((item) => item.id === preview.currentId) ?? preview?.items[0] ?? null;

  if (loading) {
    return (
      <div className="page-content min-h-0">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!deal) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-muted-foreground">
        Карточка сделки не найдена
      </div>
    );
  }

  const lastTrackingPoint =
    deal.carCarrierTracking.length > 0
      ? deal.carCarrierTracking[deal.carCarrierTracking.length - 1]
      : null;
  const locationTitle =
    lastTrackingPoint?.title ||
    deal.carCarrierDestination?.title ||
    [deal.destinationCity, deal.destinationCountry].filter(Boolean).join(", ");
  const locationHint = lastTrackingPoint
    ? "Последняя точка маршрута"
    : deal.carCarrierDestination
      ? "Город назначения"
      : "Куда везём";
  const stageMessage = deal.stageMessage;
  const carLine = [deal.carBrand, deal.carModel, deal.carYear].filter(Boolean).join(" ");
  const customValues = parseCustomFieldValues(deal.customFields);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
    <Tabs
      value={activeTab}
      onValueChange={setActiveTab}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="relative z-20 shrink-0 border-b bg-card px-3 py-2 sm:px-6">
        <ClientPageTabsNav
          deal={deal}
          activeTab={activeTab}
          className="static top-auto z-auto mx-0 border-0 bg-transparent px-0 pb-0 pt-0 shadow-none backdrop-blur-none"
        />
      </div>

      <div className="page-content min-h-0">
      <section className="overflow-hidden rounded-xl border-0 bg-card shadow-card">
        <div className="border-b border-border/60 bg-gradient-to-br from-brand-muted/80 via-card to-card px-4 py-6 sm:px-6 sm:py-8">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Ваша сделка
          </p>
          <h1 className="mt-1 text-page-title">{deal.clientName}</h1>
          {carLine && (
            <p className="mt-1 text-sm text-muted-foreground sm:text-base">{carLine}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                "px-3 py-1 text-sm font-semibold sm:text-base",
                STAGE_COLORS[deal.currentStage],
              )}
            >
              {deal.stageLabel}
            </Badge>
            {deal.expectedArrival && (
              <span className="text-sm text-muted-foreground">
                Ожидаем к {formatDate(deal.expectedArrival)}
              </span>
            )}
          </div>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground/90 sm:text-lg">
            {stageMessage}
          </p>

          <div className="mt-5 flex items-start gap-3 rounded-lg border bg-background/70 px-3 py-3 sm:px-4">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-muted text-brand">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{locationHint}</p>
              <p className="text-base font-semibold leading-snug sm:text-lg">{locationTitle}</p>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 sm:px-6">
          <CollapsibleTrigger
            open={detailsOpen}
            onToggle={() => setDetailsOpen((open) => !open)}
            className="w-full"
          >
            <p className="text-sm font-medium text-muted-foreground">Подробности сделки</p>
          </CollapsibleTrigger>
          <CollapsiblePanel open={detailsOpen}>
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
              {settings.dealFields.vin.enabled && (
              <div>
                <p className="text-field-label">VIN</p>
                <p className="font-mono text-field-value">{deal.vin || "—"}</p>
              </div>
              )}
              <div>
                <p className="text-field-label">Автомобиль</p>
                <p className="text-field-value">{carLine || "—"}</p>
              </div>
              {(settings.dealFields.destinationCity.enabled || deal.destinationCountry) && (
              <div>
                <p className="text-field-label">Город / страна экспорта</p>
                <p className="text-field-value">
                  {[settings.dealFields.destinationCity.enabled ? deal.destinationCity : null, deal.destinationCountry]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              )}
              <div>
                <p className="text-field-label">Менеджер</p>
                <p className="text-field-value">{deal.manager?.name ?? "Не назначен"}</p>
                {deal.manager?.email && (
                  <p className="text-field-label">{deal.manager.email}</p>
                )}
              </div>
              {enabledCustomDealFields(settings.customDealFields).map((field) => (
                <div key={field.id}>
                  <p className="text-field-label">{field.label}</p>
                  <p className="text-field-value">{customValues[field.id] || "—"}</p>
                </div>
              ))}
            </div>
          </CollapsiblePanel>
        </div>
      </section>

      <ClientDealProgress currentStage={deal.currentStage} />

        <div id="tab-panel-content" className="scroll-mt-2" aria-hidden />

        <TabsContent value="documents" className="space-y-4">
          <DealDocuments
            dealId={deal.id}
            documents={deal.documents}
            managerId={deal.managerId}
            clientUserId={user?.id}
            onUpdated={refreshDeal}
          />
          <DealDocuments
            dealId={deal.id}
            documents={deal.documents}
            managerId={deal.managerId}
            clientUserId={user?.id}
            title="Полученные документы"
            group="received"
            onUpdated={refreshDeal}
          />
        </TabsContent>

        {settings.modules.calculator && (
        <TabsContent value="customs-estimate">
          <DealCustomsEstimatesPanel
            dealId={deal.id}
            active={activeTab === "customs-estimate"}
            title="Расчёт растаможки"
          />
        </TabsContent>
        )}

        {settings.dealTabs.searchProcess && (
        <TabsContent value="search-process">
          <Card className="border-0 shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="h-4 w-4" />
                Процесс поиска
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <SearchProcessLinksPanel
                dealId={deal.id}
                links={deal.searchProcessLinks}
              />

              {deal.searchProcess.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="Варианты поиска пока не добавлены"
                  description="Когда менеджер подберёт автомобили, они появятся здесь с фото и описанием."
                />
              ) : (
                <div className="flex flex-col gap-6">
                  <p className="text-sm text-muted-foreground">
                    Показано вариантов:{" "}
                    <span className="font-medium text-foreground">{deal.searchProcess.length}</span>
                  </p>
                  {deal.searchProcess.map((entry) => (
                    <article
                      key={entry.id}
                      className="relative isolate overflow-hidden rounded-xl border bg-muted/10 p-4 sm:p-5"
                    >
                      <h3 className="mb-2 text-lg font-semibold">
                        Вариант {entry.variantNumber}
                      </h3>
                      {entry.description ? (
                        <p className="mb-4 whitespace-pre-wrap text-base leading-relaxed text-foreground sm:text-lg">
                          {entry.description}
                        </p>
                      ) : (
                        <p className="mb-4 text-base text-muted-foreground">Без описания</p>
                      )}

                      {entry.media.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                          {entry.media.map((item) => (
                            <ClientMediaThumb
                              key={item.id}
                              item={item}
                              hideCaption
                              onPreview={() => openPreview(entry.media, item)}
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Фото и видео не загружены</p>
                      )}

                      <div className="mt-4">
                        <SearchProcessEntryEstimatePanel
                          dealId={deal.id}
                          entry={entry}
                          previousEntry={null}
                          destinationCountry={deal.destinationCountry}
                        />
                      </div>

                      <SearchProcessVariantFeedback
                        dealId={deal.id}
                        entryId={entry.id}
                        variantNumber={entry.variantNumber}
                        initialFeedback={entry.clientFeedback}
                        initialFeedbackAt={entry.clientFeedbackAt}
                        onSaved={refreshDeal}
                      />
                    </article>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        )}

        {settings.dealTabs.additionalOptions && (
        <TabsContent value="additional-options">
          <DealAdditionalOptions dealId={deal.id} onChanged={refreshDeal} />
        </TabsContent>
        )}

        {settings.dealTabs.importProcess && deal.importProcessEnabled && (
          <TabsContent value="import-process">
            <ClientImportProcessView
              dealId={deal.id}
              carCarrierTracking={deal.carCarrierTracking}
              carCarrierDestination={deal.carCarrierDestination}
            />
          </TabsContent>
        )}

        <TabsContent value="comments">
          <DealComments
            dealId={deal.id}
            managerId={deal.managerId}
            clientUserId={user?.id}
            initialComments={deal.comments}
            onUpdate={refreshDeal}
          />
        </TabsContent>

        <TabsContent value="media">
          <MediaGallery
            dealId={deal.id}
            initialMedia={deal.media}
            canUpload={false}
            canDownload
          />
        </TabsContent>

        <TabsContent value="history">
          <DealActivityTimeline activity={activity} />
        </TabsContent>

        {settings.dealTabs.logistics && (
        <TabsContent value="logistics">
          <DealLogistics dealId={deal.id} shipment={deal.shipment} />
        </TabsContent>
        )}
      </div>
      </Tabs>

      <MediaPreviewDialog
        media={previewMedia}
        items={preview?.items}
        currentId={preview?.currentId ?? null}
        open={!!preview}
        onOpenChange={(open) => !open && setPreview(null)}
        onCurrentChange={(id) =>
          setPreview((current) => (current ? { ...current, currentId: id } : current))
        }
      />
    </div>
  );
}

function ClientMediaThumb({
  item,
  hideCaption = false,
  onPreview,
}: {
  item: MediaItem;
  hideCaption?: boolean;
  onPreview: () => void;
}) {
  const isVideo = item.type === MediaType.VIDEO;
  const isPdf = item.type === MediaType.PDF;

  return (
    <div className="group relative overflow-hidden rounded-lg border bg-muted/30 text-left shadow-sm transition-all duration-normal hover:shadow-md">
      <button type="button" onClick={onPreview} className="block w-full">
        <div className="relative aspect-square w-full overflow-hidden">
          <MediaThumb
            item={item}
            className="transition-transform duration-slow group-hover:scale-[1.03]"
          />
          {isVideo && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
              <Play className="h-7 w-7 text-white/90 drop-shadow sm:h-8 sm:w-8" />
            </div>
          )}
          {isPdf && (
            <span className="absolute bottom-2 left-2 rounded bg-rose-700/90 px-1.5 py-0.5 text-[10px] text-white">
              PDF
            </span>
          )}
        </div>
        {!hideCaption && (
          <div className="border-t bg-card p-2">
            <p className="truncate text-xs font-medium">{item.fileName}</p>
            <p className="text-[10px] text-muted-foreground">{formatFileSize(item.size)}</p>
          </div>
        )}
      </button>
      <a
        href={getMediaDownloadUrl(item.id)}
        download={item.fileName}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-background/90 text-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100"
        onClick={(event) => event.stopPropagation()}
        title="Скачать"
      >
        <Download className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}
