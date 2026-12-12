"use client";

import { FolderPlus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api-client";
import type { CustomsCalculatorInput } from "@/lib/customs-calculator";
import type { DealListItem } from "@/lib/types";

export type OfferToDealItem = {
  vehicleTitle?: string;
  mileageKm?: number | null;
  carYear?: number | null;
  description: string;
  equipmentKeys?: string[];
  sourceUrl: string;
  totalLabel?: string | null;
  photos: File[];
  estimate?: File | null;
  calc?: CustomsCalculatorInput | null;
};

interface AddOfferToDealButtonProps {
  disabled?: boolean;
  selectionTitle?: string;
  collectItems: () => Promise<OfferToDealItem[]>;
}

export function AddOfferToDealButton({
  disabled = false,
  selectionTitle,
  collectItems,
}: AddOfferToDealButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deals, setDeals] = useState<DealListItem[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dealId, setDealId] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingDeals(true);
    void api.deals
      .list({ search: search.trim() || undefined, limit: 50 })
      .then((page) => {
        if (!cancelled) setDeals(page.items);
      })
      .catch(() => {
        if (!cancelled) {
          setDeals([]);
          toast.error("Не удалось загрузить сделки");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDeals(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, search]);

  const handleSave = async () => {
    if (!dealId) {
      toast.error("Выберите сделку");
      return;
    }
    setSaving(true);
    try {
      const items = await collectItems();
      if (items.length === 0) {
        toast.error("Добавьте марку, комплектацию, описание, ссылку, фото или расчёт");
        return;
      }
      const result = await api.calculatorOffers.addToDeal({
        dealId,
        selectionTitle,
        items,
      });
      const dealPath = `/deals/${result.dealId}?tab=search-process`;
      const many = result.createdCount !== 1;
      toast.success(
        many ? `Добавлено вариантов: ${result.createdCount}` : "Вариант добавлен в поиск авто",
        {
          description: result.withEstimateCount
            ? many
              ? "Черновики — клиент увидит после «Отправить клиенту»."
              : "Черновик — клиент увидит после «Отправить клиенту»."
            : many
              ? "Черновики без живого расчёта. Можно добавить расчёт в карточке."
              : "Черновик без живого расчёта. Можно добавить расчёт в карточке.",
          duration: 8000,
          action: {
            label: "Открыть",
            onClick: () => router.push(dealPath),
          },
        },
      );
      setOpen(false);
      setDealId("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось добавить в сделку");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full shadow-lg"
        disabled={disabled || saving}
        onClick={() => setOpen(true)}
      >
        <FolderPlus className="mr-1.5 h-4 w-4" />
        Добавить в сделку
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Добавить подборку в поиск авто</DialogTitle>
            <DialogDescription>
              Каждое авто станет черновиком во вкладке «Поиск авто». Клиент увидит варианты после
              «Отправить клиенту».
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="offer-deal-search">Поиск сделки</Label>
              <Input
                id="offer-deal-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Имя клиента, VIN, авто…"
              />
            </div>

            <div className="space-y-2">
              <Label>Сделка</Label>
              <Select value={dealId} onValueChange={setDealId}>
                <SelectTrigger>
                  <SelectValue placeholder={loadingDeals ? "Загрузка…" : "Выберите сделку"} />
                </SelectTrigger>
                <SelectContent>
                  {deals.map((deal) => (
                    <SelectItem key={deal.id} value={deal.id}>
                      {deal.clientName}
                      {deal.carBrand || deal.carModel
                        ? ` · ${[deal.carBrand, deal.carModel].filter(Boolean).join(" ")}`
                        : ""}
                      {deal.vin ? ` · ${deal.vin}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="brand"
              className="w-full"
              disabled={saving || !dealId}
              onClick={() => void handleSave()}
            >
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Добавить варианты
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
