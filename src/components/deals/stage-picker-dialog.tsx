"use client";

import { DealStageType } from "@prisma/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { STAGE_ORDER } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface StagePickerDialogProps {
  open: boolean;
  currentStage: DealStageType;
  onOpenChange: (open: boolean) => void;
  onSelect: (stage: DealStageType) => void;
}

export function StagePickerDialog({
  open,
  currentStage,
  onOpenChange,
  onSelect,
}: StagePickerDialogProps) {
  const { stageLabel } = useCompanyWorkspace();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Этап сделки</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          {STAGE_ORDER.map((stage) => {
            const active = stage === currentStage;
            return (
              <button
                key={stage}
                type="button"
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-sm",
                  active ? "border-brand bg-brand-muted text-brand" : "hover:bg-muted",
                )}
                onClick={() => {
                  onOpenChange(false);
                  if (!active) onSelect(stage);
                }}
              >
                {stageLabel(stage)}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
