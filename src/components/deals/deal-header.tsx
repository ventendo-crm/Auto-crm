"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ArchiveDealButton } from "@/components/deals/archive-deal-button";
import { DealManagerSelector } from "@/components/deals/deal-manager-selector";
import { DealStageSelector } from "@/components/deals/deal-stage-selector";
import { DeleteDealDialog } from "@/components/deals/delete-deal-dialog";
import { AccountMenu } from "@/components/layout/account-menu";
import { SidebarToggle } from "@/components/layout/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible-panel";
import { formatDealManagersLabel } from "@/lib/deal-manager-list";
import { STAGE_COLORS } from "@/lib/constants";
import { DealDetail } from "@/lib/types";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { cn, formatCurrency } from "@/lib/utils";

interface DealHeaderProps {
  deal: DealDetail;
  canDelete?: boolean;
  onChanged: () => void;
}

function formatCarLine(deal: DealDetail): string {
  const car = [deal.carBrand, deal.carModel].filter(Boolean).join(" ");
  const year = deal.carYear ? ` · ${deal.carYear}` : "";
  const city = deal.destinationCity ? ` · ${deal.destinationCity}` : "";
  return `${car}${year}${city}`.trim() || "—";
}

export function DealHeader({ deal, canDelete, onChanged }: DealHeaderProps) {
  const { stageLabel, settings } = useCompanyWorkspace();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const carLine = formatCarLine(deal);
  const managersLabel = formatDealManagersLabel(deal);

  return (
    <div className="sticky top-0 z-[60] border-b bg-card px-3 py-2 sm:px-6 sm:py-5">
      <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3 sm:gap-3">
        <div className="flex items-center gap-0.5 sm:gap-1">
          <SidebarToggle />
          <Button variant="ghost" size="sm" asChild className="h-8 px-2 text-muted-foreground sm:h-9 sm:px-3">
            <Link href="/kanban">
              <ArrowLeft className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">Клиенты</span>
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1">
          <AccountMenu compact className="md:hidden" />
          <ArchiveDealButton
            dealId={deal.id}
            clientName={deal.clientName}
            archived={Boolean(deal.archivedAt)}
            canArchive={canDelete}
            onChanged={onChanged}
          />
          <DeleteDealDialog
            dealId={deal.id}
            clientName={deal.clientName}
            canDelete={canDelete}
            redirectTo="/kanban"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <CollapsibleTrigger
            open={detailsOpen}
            onToggle={() => setDetailsOpen((open) => !open)}
            className="gap-1.5 sm:gap-3"
          >
            <h1 className="text-page-title min-w-0 flex-1 truncate leading-tight">
              {deal.clientName}
            </h1>
            {deal.archivedAt ? (
              <Badge variant="outline" className="shrink-0 px-2.5 py-0.5 text-xs font-medium">
                В архиве
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              className={cn(
                STAGE_COLORS[deal.currentStage],
                "hidden shrink-0 px-2.5 py-0.5 text-xs font-medium md:inline-flex",
              )}
            >
              {stageLabel(deal.currentStage)}
            </Badge>
          </CollapsibleTrigger>

          <p className="mt-1 text-sm text-muted-foreground md:hidden">{carLine}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
            <DealStageSelector
              dealId={deal.id}
              currentStage={deal.currentStage}
              managerIds={deal.managerIds}
              onChanged={onChanged}
              triggerClassName={cn(
                STAGE_COLORS[deal.currentStage],
                "h-8 w-auto max-w-full gap-1 rounded-full border-0 px-3 text-xs font-medium shadow-none",
              )}
            />
            <DealManagerSelector
              dealId={deal.id}
              managerIds={deal.managerIds}
              managers={deal.managers}
              onChanged={onChanged}
              triggerClassName="h-8 w-auto max-w-[11rem] gap-1 rounded-full border border-border/70 bg-background px-3 text-xs font-medium shadow-none"
            />
          </div>

          <CollapsiblePanel open={detailsOpen} className="pt-1">
            <p
              className={cn(
                "font-mono text-field-value text-muted-foreground",
                !settings.dealFields.vin.enabled && "hidden md:block",
              )}
            >
              {settings.dealFields.vin.enabled ? deal.vin || "—" : carLine}
            </p>
            {settings.dealFields.vin.enabled && (
              <p className="mt-1 hidden text-field-value text-muted-foreground md:block">{carLine}</p>
            )}

            <div className="mt-1 flex items-center justify-end gap-2 md:hidden">
              <p className="shrink-0 text-sm font-semibold leading-none">
                {formatCurrency(deal.prepayment)}
              </p>
            </div>

            <p className="mt-0.5 hidden text-field-value text-muted-foreground md:block">
              Менеджеры: {managersLabel}
            </p>
          </CollapsiblePanel>
        </div>

        <div className="hidden md:block">
          <CollapsiblePanel open={detailsOpen} className="text-right">
            <p className="text-2xl font-semibold">{formatCurrency(deal.prepayment)}</p>
            <p className="text-field-label">предоплата</p>
          </CollapsiblePanel>
        </div>
      </div>
    </div>
  );
}
