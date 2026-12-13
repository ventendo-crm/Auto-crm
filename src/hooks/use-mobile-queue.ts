"use client";

import { useCallback, useEffect, useState } from "react";
import { listQueue, MOBILE_QUEUE_EVENT, type MobileQueueItem } from "@/lib/mobile-offline";

export function useMobileQueue(dealId?: string) {
  const [items, setItems] = useState<MobileQueueItem[]>([]);

  const reload = useCallback(async () => {
    try {
      const all = await listQueue();
      setItems(
        dealId
          ? all.filter(
              (item) =>
                item.path.includes(dealId) || item.formFields?.dealId === dealId,
            )
          : all,
      );
    } catch {
      setItems([]);
    }
  }, [dealId]);

  useEffect(() => {
    void reload();
    const onChange = () => void reload();
    window.addEventListener(MOBILE_QUEUE_EVENT, onChange);
    window.addEventListener("online", onChange);
    return () => {
      window.removeEventListener(MOBILE_QUEUE_EVENT, onChange);
      window.removeEventListener("online", onChange);
    };
  }, [reload]);

  return items;
}
