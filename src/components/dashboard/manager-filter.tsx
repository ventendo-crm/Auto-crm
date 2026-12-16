"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { User } from "@/lib/types";

export const ALL_MANAGERS = "all";

/** До этого числа имена остаются кнопками. Дальше список открывается отдельно. */
const CHIP_LIMIT = 6;

const managerChipClass =
  "h-8 rounded-full border border-border bg-card px-3 text-sm font-medium text-foreground shadow-none hover:bg-muted/40 data-[state=active]:border-brand/40 data-[state=active]:bg-brand-muted data-[state=active]:text-foreground data-[state=active]:shadow-none";

interface DashboardManagerFilterProps {
  managers: User[];
  value: string;
  onChange: (managerId: string) => void;
}

export function DashboardManagerFilter({ managers, value, onChange }: DashboardManagerFilterProps) {
  const ordered = useMemo(
    () => [...managers].sort((a, b) => a.name.localeCompare(b.name, "ru")),
    [managers],
  );

  if (ordered.length <= CHIP_LIMIT) {
    return (
      <Tabs value={value} onValueChange={onChange} className="min-w-0 w-full md:flex-1">
        <TabsList className="flex h-auto w-full max-w-full flex-wrap justify-start gap-2 bg-transparent p-0 text-foreground">
          <TabsTrigger value={ALL_MANAGERS} className={managerChipClass}>
            Все менеджеры
          </TabsTrigger>
          {ordered.map((manager) => (
            <TabsTrigger key={manager.id} value={manager.id} className={managerChipClass}>
              {manager.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    );
  }

  return <ManagerPicker managers={ordered} value={value} onChange={onChange} />;
}

function ManagerPicker({
  managers,
  value,
  onChange,
}: {
  managers: User[];
  value: string;
  onChange: (managerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedName =
    value === ALL_MANAGERS ? "Все менеджеры" : (managers.find((manager) => manager.id === value)?.name ?? "Все менеджеры");
  const normalized = query.trim().toLocaleLowerCase("ru");
  const visible = normalized
    ? managers.filter((manager) => manager.name.toLocaleLowerCase("ru").includes(normalized))
    : managers;
  const showAll = !normalized || "все менеджеры".includes(normalized);

  const choose = (managerId: string) => {
    onChange(managerId);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="min-w-0 w-full md:max-w-sm md:flex-1">
      <Button
        type="button"
        variant="outline"
        className="h-9 w-full justify-between gap-2 rounded-full px-3 font-medium"
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{selectedName}</span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <DialogContent className="left-4 right-4 top-[max(1rem,8dvh)] flex w-auto max-h-[min(32rem,calc(100dvh-8dvh-5.5rem))] translate-x-0 translate-y-0 flex-col gap-3 overflow-hidden p-4 sm:left-1/2 sm:right-auto sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-h-[min(32rem,85dvh)]">
          <DialogHeader className="pr-6">
            <DialogTitle>Менеджер</DialogTitle>
            <DialogDescription>Выберите, чью статистику показать на дашборде.</DialogDescription>
          </DialogHeader>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти по имени"
            aria-label="Найти менеджера по имени"
          />
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {showAll && (
              <PickerRow selected={value === ALL_MANAGERS} onClick={() => choose(ALL_MANAGERS)}>
                Все менеджеры
              </PickerRow>
            )}
            {visible.map((manager) => (
              <PickerRow
                key={manager.id}
                selected={value === manager.id}
                onClick={() => choose(manager.id)}
              >
                {manager.name}
              </PickerRow>
            ))}
            {!showAll && visible.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-muted-foreground">Никого не нашли</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PickerRow({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm",
        selected ? "bg-brand-muted font-medium text-foreground" : "hover:bg-muted/60",
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      {selected ? <Check className="h-4 w-4 shrink-0" /> : null}
    </button>
  );
}
