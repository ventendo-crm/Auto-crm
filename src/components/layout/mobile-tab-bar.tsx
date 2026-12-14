"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, CarFront, Kanban, SunMedium } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyWorkspace } from "@/hooks/use-company-workspace";
import { canAccessCalculator, canAccessCatalog, getClientRoleName } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export function MobileTabBar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { settings } = useCompanyWorkspace();
  const role = getClientRoleName(user);
  const showCalculator = role ? canAccessCalculator(role, settings.modules.calculator) : false;
  const showCatalog = role ? canAccessCatalog(role, settings.modules.catalog) : false;

  const items = [
    { href: "/today", label: "Сегодня", icon: SunMedium },
    { href: "/kanban", label: "Клиенты", icon: Kanban },
    ...(showCalculator ? [{ href: "/calculator", label: "Кальк.", icon: Calculator }] : []),
    ...(showCatalog ? [{ href: "/catalog", label: "Каталог", icon: CarFront }] : []),
  ];

  return (
    <nav
      aria-label="Основная навигация"
      className="fixed inset-x-0 bottom-0 z-50 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/90 md:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), var(--android-safe-bottom, 0px))" }}
    >
      <div className="mx-auto grid h-14 max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium leading-none",
                active ? "text-brand" : "text-muted-foreground",
              )}
            >
              <Icon className={cn("h-5 w-5 shrink-0", active && "stroke-[2.5]")} />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
