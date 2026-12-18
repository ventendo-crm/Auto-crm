/**
 * Чеклист интерфейса текущей версии.
 * Перед выкладкой `npm run check:ui` открывает приложение и сверяет
 * подписи и места кнопок с этим списком. Правка одного раздела
 * (например, калькулятора) не проходит, если в остальных разделах
 * кнопки пропали или сменили место.
 */

export type UiFlags = {
  platformAdmin: boolean;
  calculator: boolean;
  calendar: boolean;
  catalog: boolean;
};

export type UiRegion =
  | "sidebar"
  | "sidebar-footer"
  | "header"
  | "mobile-nav"
  | "pinned-tabs"
  | "scroll-tabs"
  | "main";

export type TabPlacement = "pinned" | "in-scroll";

export type RegionExpect = {
  names: string[];
  /** Совпадение всего списка по порядку. Иначе имена должны идти в этом порядке, лишние между ними допустимы. */
  exact?: boolean;
};

export type ScreenCheck = {
  id: string;
  title: string;
  route: string;
  viewport: "desktop" | "phone";
  heading?: string;
  regions: Partial<Record<UiRegion, RegionExpect>>;
  tabPlacement?: TabPlacement;
  /** Текст, которого не должно быть видно на этом экране. */
  hiddenText?: string[];
  /** Текст, который должен быть виден. */
  visibleText?: string[];
  /** Открыть первую сделку из списка клиентов. */
  openFirstDeal?: boolean;
  action?: {
    region: UiRegion;
    name: string;
    path: string;
    heading: string;
  };
};

export const CLIENT_CABINET = {
  route: "/my-deal",
  placement: "Вкладки закреплены под шапкой и не уезжают вместе со страницей.",
  tabs: ["Документы", "Расчёт", "Поиск авто", "Комментарии", "Медиа", "История"],
};

const DESKTOP = { width: 1280, height: 800 } as const;
const PHONE = { width: 390, height: 844 } as const;

export const UI_VIEWPORTS = { desktop: DESKTOP, phone: PHONE };

export function settingsTabNames(flags: UiFlags): string[] {
  const names = [
    "Профиль",
    "Уведомления",
    "Менеджеры",
    "Пользователи",
    "Компания",
    "Оформление",
    "Письма",
    "Мессенджеры",
  ];
  if (flags.calendar) names.push("Календарь");
  if (flags.calculator) names.push("Калькулятор");
  names.push("Резервная копия");
  if (flags.platformAdmin) names.push("Компании");
  return names;
}

export function sidebarNames(flags: UiFlags): string[] {
  const names = ["Дашборд", "Клиенты"];
  if (flags.calculator) names.push("Калькулятор");
  if (flags.catalog) names.push("Каталог");
  names.push("Настройки");
  return names;
}

export function mobileNavNames(flags: UiFlags): string[] {
  const names = ["Сегодня", "Клиенты"];
  if (flags.calculator) names.push("Кальк.");
  if (flags.catalog) names.push("Каталог");
  return names;
}

export function buildChecklist(flags: UiFlags): ScreenCheck[] {
  const settingsTabs = settingsTabNames(flags);
  const screens: ScreenCheck[] = [
    {
      id: "sidebar",
      title: "Боковое меню",
      route: "/dashboard",
      viewport: "desktop",
      heading: "Дашборд",
      regions: {
        sidebar: { names: sidebarNames(flags), exact: true },
        "sidebar-footer": { names: ["Помощь"], exact: true },
        header: { names: ["Уведомления"] },
        main: { names: ["Все менеджеры", "Настроить"] },
      },
    },
    {
      id: "clients",
      title: "Клиенты",
      route: "/kanban",
      viewport: "desktop",
      heading: "Клиенты",
      regions: {
        main: { names: ["Новая сделка", "Архив"] },
      },
    },
    {
      id: "calculator",
      title: "Калькулятор",
      route: "/calculator",
      viewport: "desktop",
      heading: "Калькулятор",
      regions: {
        "scroll-tabs": { names: ["Калькулятор", "Подбор"], exact: true },
        main: { names: ["Рассчитать"] },
      },
      tabPlacement: "in-scroll",
      hiddenText: ["Подбор авто"],
    },
    {
      id: "offer",
      title: "Подбор",
      route: "/calculator?tab=offer",
      viewport: "desktop",
      heading: "Калькулятор",
      regions: {
        "scroll-tabs": { names: ["Калькулятор", "Подбор"], exact: true },
      },
      visibleText: ["Подбор авто"],
    },
    {
      id: "catalog",
      title: "Каталог",
      route: "/catalog",
      viewport: "desktop",
      heading: "Каталог",
      regions: {},
    },
    {
      id: "settings",
      title: "Настройки",
      route: "/settings",
      viewport: "desktop",
      heading: "Настройки",
      regions: {
        "pinned-tabs": { names: settingsTabs, exact: true },
      },
      tabPlacement: "pinned",
    },
    {
      id: "settings-phone",
      title: "Настройки на телефоне",
      route: "/settings",
      viewport: "phone",
      heading: "Настройки",
      regions: {
        "pinned-tabs": { names: settingsTabs, exact: true },
        "mobile-nav": { names: mobileNavNames(flags), exact: true },
      },
      tabPlacement: "pinned",
    },
    {
      id: "today-phone",
      title: "Сегодня на телефоне",
      route: "/today",
      viewport: "phone",
      heading: "Сегодня",
      regions: {
        "mobile-nav": { names: mobileNavNames(flags), exact: true },
        header: { names: ["Уведомления"] },
      },
    },
    {
      id: "bell",
      title: "Колокольчик",
      route: "/calculator",
      viewport: "desktop",
      heading: "Калькулятор",
      regions: {
        header: { names: ["Уведомления"] },
      },
      action: {
        region: "header",
        name: "Уведомления",
        path: "/inbox",
        heading: "Входящие",
      },
    },
    {
      id: "deal",
      title: "Карточка сделки",
      route: "/kanban",
      viewport: "desktop",
      openFirstDeal: true,
      regions: {
        "scroll-tabs": {
          names: ["Обзор", "Документы", "Комментарии", "История", "Медиа"],
        },
      },
      tabPlacement: "in-scroll",
    },
  ];

  return screens.filter((screen) => {
    if (!flags.catalog && screen.id === "catalog") return false;
    if (!flags.calculator && (screen.id === "calculator" || screen.id === "offer")) return false;
    return true;
  });
}

export function compareNames(expected: string[], found: string[], exact = false): string | null {
  if (exact) {
    const same =
      expected.length === found.length && expected.every((name, index) => name === found[index]);
    if (!same) {
      return `ожидалось [${expected.join(", ")}], на экране [${found.join(", ")}]`;
    }
    return null;
  }

  let from = 0;
  for (const name of expected) {
    const index = found.indexOf(name, from);
    if (index < 0) {
      return `нет «${name}». На экране: ${found.join(", ") || "пусто"}`;
    }
    from = index + 1;
  }
  return null;
}

export function describeChecklist(flags: UiFlags): string[] {
  const lines = [
    "Меню слева: " + sidebarNames(flags).join(" → "),
    "Внизу меню: Помощь",
    "Телефон снизу: " + mobileNavNames(flags).join(" → "),
    "Колокольчик в шапке открывает Входящие",
    "Дашборд: Все менеджеры, Настроить",
    "Клиенты: Новая сделка, Архив",
    "Калькулятор: вкладки Калькулятор и Подбор. «Подбор авто» только на вкладке Подбор",
    "Настройки закреплены под шапкой: " + settingsTabNames(flags).join(" → "),
    "Карточка сделки: вкладки Обзор, Документы, Комментарии, История, Медиа прокручиваются вместе со страницей",
    `Кабинет клиента ${CLIENT_CABINET.route}: ${CLIENT_CABINET.tabs.join(" → ")}. ${CLIENT_CABINET.placement}`,
  ];
  return lines;
}
