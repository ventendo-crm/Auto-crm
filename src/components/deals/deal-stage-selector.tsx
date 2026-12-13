"use client";

import { DealStageType } from "@prisma/client";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STAGE_ORDER } from "@/lib/constants";
import { sendOrQueue } from "@/lib/mobile-offline";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { canManageDealClient } from "@/lib/permissions";

interface DealStageSelectorProps {
  dealId: string;
  currentStage: DealStageType;
  managerIds: string[];
  onChanged: () => void;
  triggerClassName?: string;
}

export function DealStageSelector({
  dealId,
  currentStage,
  managerIds,
  onChanged,
  triggerClassName,
}: DealStageSelectorProps) {
  const { user } = useAuth();
  const { stageLabel } = useCompanyWorkspace();
  const canChange = canManageDealClient(user, managerIds);

  if (!canChange) {
    return (
      <span className="text-sm text-muted-foreground">{stageLabel(currentStage)}</span>
    );
  }

  const handleChange = async (value: string) => {
    if (value === currentStage) return;

    try {
      const result = await sendOrQueue({
        label: "Смена этапа",
        path: `/api/deals/${dealId}/stage`,
        method: "PATCH",
        json: { toStage: value },
      });
      toast.success(result.status === "queued" ? "Этап сохранится при появлении сети" : "Этап обновлён");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Ошибка");
    }
  };

  return (
    <Select value={currentStage} onValueChange={handleChange}>
      <SelectTrigger className={triggerClassName ?? "w-48"}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STAGE_ORDER.map((stage) => (
          <SelectItem key={stage} value={stage}>
            {stageLabel(stage)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
