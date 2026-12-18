"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { api } from "@/lib/api-client";

interface ArchiveDealButtonProps {
  dealId: string;
  clientName: string;
  archived?: boolean;
  canArchive?: boolean;
  onChanged?: () => void;
}

export function ArchiveDealButton({
  dealId,
  clientName,
  archived = false,
  canArchive = true,
  onChanged,
}: ArchiveDealButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!canArchive) {
    return null;
  }

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await api.deals.setArchived(dealId, !archived);
      if (archived) {
        toast.success(`Сделка «${clientName}» снова на дашборде`);
        setOpen(false);
        onChanged?.();
      } else {
        toast.success(`Сделка «${clientName}» в архиве`);
        setOpen(false);
        router.push("/kanban");
        router.refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Не удалось изменить архив");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2 sm:h-9 sm:px-3"
          aria-label={archived ? "Вернуть из архива" : "В архив"}
        >
          {archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          <span className="hidden sm:inline">{archived ? "Вернуть" : "В архив"}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{archived ? "Вернуть сделку?" : "Убрать в архив?"}</DialogTitle>
          <DialogDescription>
            {archived ? (
              <>
                Сделка <b>{clientName}</b> снова появится на дашборде и в списке клиентов.
              </>
            ) : (
              <>
                Сделка <b>{clientName}</b> пропадёт с дашборда, из «Сегодня» и из текущих клиентов.
                Документы, комментарии и кабинет останутся. Вернуть можно кнопкой <b>Архив</b> в
                разделе <b>Клиенты</b>.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={loading}>
            Отмена
          </Button>
          <Button variant="brand" onClick={handleConfirm} disabled={loading}>
            {loading && <Loader2 className="animate-spin" />}
            {archived ? "Вернуть" : "В архив"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
