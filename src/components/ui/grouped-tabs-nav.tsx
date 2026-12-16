"use client";

import { Fragment } from "react";
import { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsMobile, useIsShortScreen } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";

export interface GroupedTabItem {
  value: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface GroupedTabGroup {
  label: string;
  items: GroupedTabItem[];
}

interface GroupedTabsNavProps {
  groups: GroupedTabGroup[];
  className?: string;
  /** Переносить кнопки на новую строку (удобно при большом числе вкладок). */
  wrap?: boolean;
}

const TAB_PILL_CLASS = cn(
  "relative inline-flex h-9 shrink-0 flex-row items-center gap-1.5 rounded-full border border-border/60 bg-card px-3 py-1.5",
  "shadow-none transition-colors",
  "hover:border-brand/20 hover:bg-muted/30",
  "data-[state=active]:border-brand/40 data-[state=active]:bg-brand-muted/50 data-[state=active]:text-foreground data-[state=active]:shadow-sm",
);

function TabBadge({ badge }: { badge?: number }) {
  if (badge == null || badge <= 0) return null;

  return (
    <Badge variant="secondary" className="static ml-0.5 h-5 min-w-5 px-1 text-[10px] font-normal">
      {badge}
    </Badge>
  );
}

function renderTabTrigger(item: GroupedTabItem) {
  const Icon = item.icon;

  return (
    <TabsTrigger
      key={item.value}
      value={item.value}
      title={item.label}
      className={TAB_PILL_CLASS}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="whitespace-nowrap text-xs font-medium leading-tight">{item.label}</span>
      {item.badge != null && item.badge > 0 && <TabBadge badge={item.badge} />}
    </TabsTrigger>
  );
}

const PHONE_LABELS: Record<string, string> = {
  Документы: "Доку\u00ADменты",
  Комментарии: "Коммен\u00ADтарии",
};

function phoneLabel(label: string) {
  return PHONE_LABELS[label] ?? label;
}

function phoneTabColumnStyle(index: number, count: number, columns: number) {
  const span = "span 2";
  if (index < columns || count <= columns) {
    return { gridColumn: span };
  }

  const row2Count = count - columns;
  const tracks = columns * 2;
  const offset = Math.floor((tracks - row2Count * 2) / 2);
  if (index === columns && offset > 0) {
    return { gridColumn: `${offset + 1} / span 2` };
  }

  return { gridColumn: span };
}

function evenWrapColumns(count: number): number {
  if (count <= 4) return Math.max(1, count);
  if (count <= 6) return 3;
  return 4;
}

function evenCellStyle(index: number, count: number, columns: number): { gridColumn: string } {
  const span = 2;
  const tracks = columns * span;
  const rowStart = Math.floor(index / columns) * columns;
  const rowCount = Math.min(columns, count - rowStart);
  const offset = Math.floor((tracks - rowCount * span) / 2);
  if (offset > 0 && index === rowStart) {
    return { gridColumn: `${offset + 1} / span ${span}` };
  }
  return { gridColumn: `span ${span}` };
}

function renderEvenTabTrigger(item: GroupedTabItem, columnStyle: { gridColumn: string }) {
  const Icon = item.icon;

  return (
    <TabsTrigger
      key={item.value}
      value={item.value}
      title={item.label}
      style={columnStyle}
      className={cn(
        "relative box-border flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-border/50 bg-card px-1 py-1",
        "whitespace-normal text-center shadow-none transition-colors",
        "hover:border-brand/20 hover:bg-muted/40",
        "focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
        "data-[state=active]:border-brand/40 data-[state=active]:bg-brand-muted/75 data-[state=active]:text-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="line-clamp-2 max-w-full hyphens-auto text-center text-[10px] font-medium leading-tight">
        {phoneLabel(item.label)}
      </span>
    </TabsTrigger>
  );
}

function renderPhoneTabTrigger(
  item: GroupedTabItem,
  columnStyle?: { gridColumn: string },
  compact = false,
) {
  const Icon = item.icon;
  const badge = item.badge != null && item.badge > 0 ? item.badge : null;

  return (
    <TabsTrigger
      key={item.value}
      value={item.value}
      title={item.label}
      style={columnStyle}
      className={cn(
        "relative box-border flex min-w-0 shrink-0 flex-col items-center justify-center gap-1 rounded-full border border-border/40 bg-card/60 backdrop-blur-sm",
        compact ? "h-11 w-auto flex-none px-3" : "h-[4.5rem] w-full px-1 py-1.5",
        "whitespace-normal text-center shadow-none transition-colors",
        "hover:border-brand/20 hover:bg-card/80",
        "focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
        "data-[state=active]:border-brand/40 data-[state=active]:bg-brand-muted/75 data-[state=active]:text-foreground data-[state=active]:shadow-none",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span
        className={cn(
          "max-w-full text-center text-[11px] font-medium leading-tight",
          compact ? "whitespace-nowrap" : "line-clamp-2 hyphens-auto",
        )}
      >
        {compact ? item.label : phoneLabel(item.label)}
      </span>
      {badge != null && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[9px] font-medium leading-none text-secondary-foreground">
          {badge}
        </span>
      )}
    </TabsTrigger>
  );
}

export function GroupedTabsNav({ groups, className, wrap = false }: GroupedTabsNavProps) {
  const isMobile = useIsMobile();
  const shortScreen = useIsShortScreen();
  const phoneRows = isMobile && !wrap && !shortScreen;
  const phoneStrip = isMobile && !wrap && shortScreen;
  const evenGrid = isMobile && wrap;
  const items = groups.flatMap((group) => group.items);
  const evenColumns = evenWrapColumns(items.length);
  const phoneColumns = items.length <= 2 ? Math.max(1, items.length) : Math.ceil(items.length / 2);

  return (
    <div
      className={cn(
        "sticky top-0 z-20 -mx-1 border-b bg-background/95 px-1 pb-2 pt-1 backdrop-blur md:static md:z-auto md:mx-0 md:border-b-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-none",
        className,
      )}
    >
      <TabsList
          className={cn(
            "h-auto w-full justify-start gap-1.5 rounded-none border-0 bg-transparent p-0 pb-1 shadow-none",
            phoneRows || evenGrid ? "grid w-full items-stretch overflow-x-visible" : phoneStrip
                ? "flex w-full flex-nowrap gap-1.5 overflow-x-auto scrollbar-thin"
                : wrap
                ? "inline-flex flex-wrap overflow-x-visible"
                : "inline-flex flex-nowrap overflow-x-auto scrollbar-thin md:flex-wrap md:overflow-x-visible",
          )}
          style={
            phoneRows
              ? { gridTemplateColumns: `repeat(${phoneColumns * 2}, minmax(0, 1fr))` }
              : evenGrid
                ? { gridTemplateColumns: `repeat(${evenColumns * 2}, minmax(0, 1fr))` }
                : undefined
          }
        >
          {phoneRows
            ? items.map((item, index) =>
                renderPhoneTabTrigger(item, phoneTabColumnStyle(index, items.length, phoneColumns)),
              )
            : evenGrid
              ? items.map((item, index) =>
                  renderEvenTabTrigger(item, evenCellStyle(index, items.length, evenColumns)),
                )
            : phoneStrip
              ? items.map((item) => renderPhoneTabTrigger(item, undefined, true))
            : groups.map((group, groupIndex) => (
                <Fragment key={group.label}>
                  {groupIndex > 0 && (
                    <span
                      className="mx-0.5 h-6 w-px shrink-0 self-center bg-border"
                      aria-hidden
                    />
                  )}
                  {group.items.map((item) => renderTabTrigger(item))}
                </Fragment>
              ))}
        </TabsList>
    </div>
  );
}
