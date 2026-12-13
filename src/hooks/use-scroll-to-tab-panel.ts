"use client";

import { useEffect, useRef } from "react";
import { useIsMobile } from "@/hooks/use-is-mobile";

export function useScrollToTabPanel(activeTab: string, panelId = "tab-panel-content") {
  const isMobile = useIsMobile();
  const skipFirst = useRef(true);

  useEffect(() => {
    if (!isMobile) return;
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }

    requestAnimationFrame(() => {
      document.getElementById(panelId)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [activeTab, isMobile, panelId]);
}
