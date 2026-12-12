"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { MediaGallery } from "@/components/media/media-gallery";
import { DealActivityTimeline } from "@/components/deals/deal-activity-timeline";
import { DealClientAccount } from "@/components/deals/deal-client-account";
import { DealAdditionalOptions } from "@/components/deals/deal-additional-options";
import { DealComments } from "@/components/deals/deal-comments";
import { DealDocuments } from "@/components/deals/deal-documents";
import { DealExpenses } from "@/components/deals/deal-expenses";
import { DealFinancialSummaryCard } from "@/components/deals/deal-financial-summary";
import { DealTasksAndReminders } from "@/components/deals/deal-tasks-and-reminders";
import { DealHeader } from "@/components/deals/deal-header";
import { DealInfo } from "@/components/deals/deal-info";
import { DealImportProcess } from "@/components/deals/deal-import-process";
import { DealImportProcessToggle } from "@/components/deals/deal-import-process-toggle";
import { DealCustomsEstimatesPanel } from "@/components/deals/deal-customs-estimates-panel";
import { DealOverviewSummary } from "@/components/deals/deal-overview-summary";
import { DealSearchProcess } from "@/components/deals/deal-search-process";
import { DealLogistics } from "@/components/deals/deal-logistics";
import { DealManagerSelector } from "@/components/deals/deal-manager-selector";
import { DealPageTabsNav } from "@/components/deals/deal-page-tabs-nav";
import { DealStageSelector } from "@/components/deals/deal-stage-selector";

import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";

import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { useScrollToTabPanel } from "@/hooks/use-scroll-to-tab-panel";
import { api } from "@/lib/api-client";
import { canClearDealHistory, canManageDealClient, canManageDealExpenses, canManageDealReminders, canUploadDealDocuments, canViewDealFinances, getClientRoleName } from "@/lib/permissions";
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
  const appliedQueryTab = useRef(false);
  const requestedTab = searchParams.get("tab");

  useEffect(() => {
    if (appliedQueryTab.current || !requestedTab) return;
    if (DEAL_PAGE_TABS.has(requestedTab)) {
      setActiveTab(requestedTab);
      appliedQueryTab.current = true;
    }
  }, [requestedTab]);

  useScrollToTabPanel(activeTab);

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

  const refreshDeal = useCallback(async () => {
    if (!params.id) return;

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
      const [data, activityData] = await Promise.all([
        api.deals.get(params.id),
        api.deals.activity(params.id),
      ]);
      setDeal(data);
      setActivity(activityData);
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
      <DealHeader deal={deal} canDelete={canDeleteDeal} />

      <div className="page-content">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <span className="text-sm text-muted-foreground">Этап:</span>
            <DealStageSelector
              dealId={deal.id}
              currentStage={deal.currentStage}
              managerIds={deal.managerIds}
              onChanged={refreshDeal}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <span className="text-sm text-muted-foreground">Менеджеры:</span>
            <DealManagerSelector
              dealId={deal.id}
              managerIds={deal.managerIds}
              managers={deal.managers}
              onChanged={refreshDeal}
            />
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <DealPageTabsNav
            deal={deal}
            canViewExpenses={canViewExpenses}
            activeTab={activeTab}
          />

          <div id="tab-panel-content" className="scroll-mt-12" aria-hidden />

          <TabsContent value="overview" className="space-y-4">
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
            />

            <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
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

            <div className="space-y-4">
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
                />
              )}
            </div>
            </div>

            <DealTasksAndReminders
              dealId={deal.id}
              currentStage={deal.currentStage}
              canManageSettings={canManageDeal}
              canManageTasks={canManageReminders}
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
        </Tabs>
      </div>
    </div>
  );
}