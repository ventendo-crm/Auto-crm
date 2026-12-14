"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { MediaGallery } from "@/components/media/media-gallery";
import { DealActivityTimeline } from "@/components/deals/deal-activity-timeline";
import { DealClientAccount } from "@/components/deals/deal-client-account";
import { DealAdditionalOptions } from "@/components/deals/deal-additional-options";
import { DealComments } from "@/components/deals/deal-comments";
import { DealMobileActions } from "@/components/deals/deal-mobile-actions";
import { DealDocuments } from "@/components/deals/deal-documents";
import { DealExpenses } from "@/components/deals/deal-expenses";
import { DealFinancialSummaryCard } from "@/components/deals/deal-financial-summary";
import { DealWorkItems } from "@/components/deals/deal-work-items";
import { DealHeader } from "@/components/deals/deal-header";
import { DealInfo } from "@/components/deals/deal-info";
import { DealImportProcess } from "@/components/deals/deal-import-process";
import { DealImportProcessToggle } from "@/components/deals/deal-import-process-toggle";
import { DealCustomsEstimatesPanel } from "@/components/deals/deal-customs-estimates-panel";
import { DealOverviewSummary } from "@/components/deals/deal-overview-summary";
import { DealSearchProcess } from "@/components/deals/deal-search-process";
import { DealLogistics } from "@/components/deals/deal-logistics";
import { DealManagerSelector } from "@/components/deals/deal-manager-selector";
import { DealPageTabsNav, useDealPageTabGroups } from "@/components/deals/deal-page-tabs-nav";
import { DealStageSelector } from "@/components/deals/deal-stage-selector";

import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";

import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { useScrollToTabPanel } from "@/hooks/use-scroll-to-tab-panel";
import { api } from "@/lib/api-client";
import { notifyInboxChanged } from "@/lib/inbox-events";
import { loadWithPhoneCache, sendOrQueue } from "@/lib/mobile-offline";
import { getDealManagers } from "@/lib/deal-manager-list";
import { canClearDealHistory, canCommentOnDeal, canManageDealClient, canManageDealExpenses, canManageDealReminders, canUploadDealDocuments, canViewDealFinances, getClientRoleName, ROLES } from "@/lib/permissions";
import type { DealActivityItem } from "@/lib/services/deal-activity";
import { DealDetail } from "@/lib/types";

const DEAL_PAGE_TABS = new Set([
  "overview",
  "documents",
  "search-process",
  "additional-options",
  "expenses",
  "import-process",
  "history",
  "comments",
  "media",
]);

export default function DealPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { settings } = useCompanyWorkspace();

  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [activity, setActivity] = useState<DealActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [financeTick, setFinanceTick] = useState(0);
  const [noteFocus, setNoteFocus] = useState(0);
  const appliedQueryTab = useRef(false);
  const requestedTab = searchParams.get("tab");
  const notificationId = searchParams.get("notification");

  useEffect(() => {
    if (appliedQueryTab.current || !requestedTab || requestedTab === "feed") return;
    if (DEAL_PAGE_TABS.has(requestedTab)) {
      setActiveTab(requestedTab);
      appliedQueryTab.current = true;
    }
  }, [requestedTab]);

  useEffect(() => {
    if (!notificationId) return;
    void sendOrQueue({
      label: "Прочитать уведомление",
      path: `/api/notifications/${notificationId}`,
      method: "PATCH",
    })
      .then(() => notifyInboxChanged())
      .catch(() => undefined);
  }, [notificationId]);

  useScrollToTabPanel(activeTab);

  useEffect(() => {
    if (!deal || activeTab !== "overview") return;
    if (window.location.hash !== "#deal-work") return;

    const align = () => {
      const block = document.getElementById("deal-work");
      const scroller = document.querySelector(".page-content");
      if (!block || !(scroller instanceof HTMLElement)) return;
      const delta = block.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      if (Math.abs(delta - 16) < 12) return;
      scroller.scrollTo({ top: scroller.scrollTop + delta - 16, behavior: "auto" });
    };

    align();
    const timers = [250, 700, 1500].map((delay) => window.setTimeout(align, delay));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [deal, activeTab]);

  const canManageDeal = deal ? canManageDealClient(user, deal) : false;

  const role = getClientRoleName(user);
  const canClearHistory =
    deal && role && user ? canClearDealHistory(role, user.id, deal) : false;
  const canViewExpenses =
    deal && role && user ? canManageDealExpenses(role, user.id, deal) : false;

  const canViewFinances =
    deal && role && user ? canViewDealFinances(role, user.id, deal) : false;

  const canManageReminders =
    deal && role && user ? canManageDealReminders(role, user.id, deal) : false;

  const canUploadDocuments =
    deal && role && user
      ? canUploadDealDocuments(role, user.id, deal)
      : false;

  const canDeleteDeal = canManageDeal;

  const canUploadMedia = canManageDeal;
  const deliveryTabVisible = Boolean(
    settings.dealTabs.importProcess && deal?.importProcessEnabled,
  );
  const tabGroups = useDealPageTabGroups({ deal, canViewExpenses, activeTab });
  const canComment =
    deal && role && user ? canCommentOnDeal(role, user.id, deal) : false;

  const refreshDeal = useCallback(async () => {
    if (!params.id) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    try {
      const [data, activityData] = await Promise.all([
        api.deals.get(params.id),
        api.deals.activity(params.id),
      ]);
      setDeal(data);
      setActivity(activityData);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Не удалось обновить данные сделки",
      );
    }
  }, [params.id]);

  const refreshActivity = useCallback(async () => {
    if (!params.id) return;

    try {
      const activityData = await api.deals.activity(params.id);
      setActivity(activityData);
    } catch {
      // история не критична для работы карточки
    }
  }, [params.id]);

  const clearActivity = useCallback(async () => {
    if (!params.id) return;

    await api.deals.clearActivity(params.id);
    setActivity([]);
  }, [params.id]);

  const load = useCallback(async () => {
    if (!params.id) return;

    setLoading(true);

    try {
      const [dataResult, activityResult] = await Promise.all([
        loadWithPhoneCache(`deal:${params.id}`, () => api.deals.get(params.id)),
        loadWithPhoneCache(`deal-activity:${params.id}`, () => api.deals.activity(params.id)),
      ]);
      setDeal(dataResult.data);
      setActivity(activityResult.data);
      if (dataResult.fromCache || activityResult.fromCache) {
        toast.message("Показана сохранённая карточка");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Сделка не найдена"
      );
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || authLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!deal) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Сделка не найдена
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <DealHeader deal={deal} canDelete={canDeleteDeal} onChanged={refreshDeal} />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="page-content min-h-0 max-md:pb-24">
        <DealPageTabsNav
          groups={tabGroups}
          className="static top-auto z-auto mb-4 border-0 bg-transparent shadow-none backdrop-blur-none md:hidden"
        />
        <div className="hidden flex-col gap-6 md:flex">
        <div className="flex flex-row flex-wrap items-center gap-4">
          <div className="flex flex-row items-center gap-3">
            <span className="text-sm text-muted-foreground">Этап:</span>
            <DealStageSelector
              dealId={deal.id}
              currentStage={deal.currentStage}
              managerIds={deal.managerIds}
              onChanged={refreshDeal}
            />
          </div>
          <div className="flex flex-row items-center gap-3">
            <span className="text-sm text-muted-foreground">Менеджеры:</span>
            <DealManagerSelector
              dealId={deal.id}
              managerIds={deal.managerIds}
              managers={deal.managers}
              onChanged={refreshDeal}
            />
          </div>
        </div>

          <DealPageTabsNav groups={tabGroups} />
        </div>

          <div id="tab-panel-content" className="max-md:scroll-mt-2 max-md:!mt-0 md:scroll-mt-12" aria-hidden />

          <TabsContent value="overview" className="space-y-8">
            <DealOverviewSummary
              dealId={deal.id}
              carBrand={deal.carBrand}
              carModel={deal.carModel}
              carYear={deal.carYear}
              active={activeTab === "overview"}
            />

            <DealCustomsEstimatesPanel
              dealId={deal.id}
              active={activeTab === "overview"}
              showCalculatorLink={canManageDeal && settings.modules.calculator}
              canDelete={canManageDeal}
              emphasized
            />

            <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-8">
              <DealInfo
                deal={deal}
                onUpdated={refreshDeal}
                canEdit={canManageDeal}
                canViewFinances={canViewFinances}
              />
              {settings.dealTabs.importProcess && (
                <DealImportProcessToggle
                  dealId={deal.id}
                  enabled={deal.importProcessEnabled}
                  canManage={canManageDeal}
                  onChanged={refreshDeal}
                />
              )}
            </div>

            <div className="space-y-8">
              <DealClientAccount
                deal={deal}
                canManage={canManageDeal}
                onUpdated={refreshDeal}
              />
              {settings.dealTabs.logistics && !deliveryTabVisible && (
                <DealLogistics
                  dealId={deal.id}
                  shipment={deal.shipment}
                  canEdit={canManageDeal}
                  onUpdated={refreshDeal}
                  plain
                />
              )}
            </div>
            </div>

            <DealWorkItems
              dealId={deal.id}
              currentStage={deal.currentStage}
              managers={getDealManagers(deal)}
              canManageSettings={canManageDeal}
              canManageTasks={canManageReminders}
              canSend={Boolean(user) && canManageDeal}
              currentUserId={user?.id ?? ""}
              isAdmin={role === ROLES.ADMIN}
              calculatorEnabled={settings.modules.calculator}
            />
          </TabsContent>

          <TabsContent value="documents" className="space-y-4">
            <DealDocuments
              dealId={deal.id}
              documents={deal.documents}
              managerId={deal.managerId}
              managerIds={deal.managerIds}
              clientUserId={deal.clientUserId}
              onUpdated={refreshDeal}
              canUpload={canUploadDocuments}
              canVerify={canManageDeal}
              canDelete={canManageDeal}
            />
            <DealDocuments
              dealId={deal.id}
              documents={deal.documents}
              managerId={deal.managerId}
              managerIds={deal.managerIds}
              clientUserId={deal.clientUserId}
            title="Полученные документы"
            group="received"
              onUpdated={refreshDeal}
              canUpload={canUploadDocuments}
              canVerify={canManageDeal}
              canDelete={canManageDeal}
            />
          </TabsContent>

          {settings.dealTabs.searchProcess && (
          <TabsContent value="search-process">
            <DealSearchProcess
              dealId={deal.id}
              canEdit={canManageDeal}
              onChanged={refreshActivity}
              destinationCountry={deal.destinationCountry}
            />
          </TabsContent>
          )}

          {settings.dealTabs.additionalOptions && (
          <TabsContent value="additional-options">
            <DealAdditionalOptions
              dealId={deal.id}
              managerId={deal.managerId}
              managerIds={deal.managerIds}
              onChanged={refreshActivity}
            />
          </TabsContent>
          )}

          {canViewExpenses && (
            <TabsContent value="expenses" className="space-y-4">
              {canViewFinances && (
                <DealFinancialSummaryCard deal={deal} reloadToken={financeTick} />
              )}
              <DealExpenses
                dealId={deal.id}
                canEdit={canViewExpenses}
                onChanged={() => {
                  void refreshDeal();
                  setFinanceTick((tick) => tick + 1);
                }}
              />
            </TabsContent>
          )}

          {settings.dealTabs.importProcess && deal.importProcessEnabled && (
            <TabsContent value="import-process" className="space-y-4">
              {settings.dealTabs.logistics && (
                <DealLogistics
                  dealId={deal.id}
                  shipment={deal.shipment}
                  canEdit={canManageDeal}
                  onUpdated={refreshDeal}
                />
              )}
              <DealImportProcess dealId={deal.id} canEdit={canManageDeal} />
            </TabsContent>
          )}

          <TabsContent value="history">
            <DealActivityTimeline
              activity={activity}
              canClear={canClearHistory}
              onClear={clearActivity}
            />
          </TabsContent>

          <TabsContent value="comments">
            <DealComments
              dealId={deal.id}
              managerId={deal.managerId}
              managerIds={deal.managerIds}
              clientUserId={deal.clientUserId}
              initialComments={deal.comments}
              onUpdate={refreshDeal}
              pollingEnabled={activeTab === "comments"}
              focusSignal={noteFocus}
            />
          </TabsContent>

          <TabsContent value="media">
            <MediaGallery
              dealId={deal.id}
              initialMedia={deal.media ?? []}
              canUpload={canUploadMedia}
              canDownload
              onUpdate={refreshDeal}
            />
          </TabsContent>
      </div>
      </Tabs>
      <DealMobileActions
        dealId={deal.id}
        phone={deal.phone}
        telegramChatId={deal.clientUser?.telegramChatId}
        maxUserId={deal.clientUser?.maxUserId}
        canManage={canManageDeal}
        canComment={canComment}
        canRemind={Boolean(canManageReminders)}
        onNote={() => {
          setActiveTab("comments");
          setNoteFocus((value) => value + 1);
        }}
      />
    </div>
  );
}