/**
 * Сверяет открытое приложение с чеклистом текущей версии.
 *
 *   npm run check:ui
 *   UI_CHECK_URL=http://127.0.0.1:3000 UI_CHECK_EMAIL=... UI_CHECK_PASSWORD=... npm run check:ui
 */
import { existsSync } from "node:fs";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import {
  buildChecklist,
  compareNames,
  describeChecklist,
  type ScreenCheck,
  type UiFlags,
  type UiRegion,
} from "../src/lib/ui-checklist";

const baseUrl = (process.env.UI_CHECK_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const email = process.env.UI_CHECK_EMAIL ?? "admin@auto-crm.local";
const password = process.env.UI_CHECK_PASSWORD ?? "password123";

const chromeCandidates = [
  process.env.CHROME_PATH,
  "/opt/google/chrome/chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

function chromePath(): string {
  const found = chromeCandidates.find((path) => existsSync(path));
  if (!found) {
    throw new Error(
      "Chrome не найден. Укажите CHROME_PATH или установите google-chrome.",
    );
  }
  return found;
}

type Collected = Record<UiRegion, string[]> & {
  heading: string;
  pinnedTabList: boolean;
  scrollTabList: boolean;
};

const collectScript = new Function(`
  const shown = (el) => {
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  };
  const labelOf = (el) => {
    const text = (el.textContent || "").replace(/\\u00AD/g, "").replace(/\\s+/g, " ").trim().replace(/\\d+$/, "");
    const aria = (el.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
    return text || aria;
  };
  const names = (elements) =>
    elements.filter(shown).map(labelOf).filter((name) => name.length > 0 && name.length < 80);

  const header = document.querySelector("header");
  const mobile = document.querySelector('nav[aria-label="Основная навигация"]');
  const shell = document.querySelector("div.flex.h-\\\\[100dvh\\\\]");
  const column = shell ? shell.querySelector(":scope > .min-w-0") : null;

  const tabLists = Array.from(document.querySelectorAll('[role="tablist"]')).filter(shown);
  const pinnedLists = tabLists.filter((list) => !list.closest(".page-content") && !list.closest("header"));
  const scrollLists = tabLists.filter((list) => list.closest(".page-content"));
  const mainRoot = column || document.body;
  const mainControls = Array.from(mainRoot.querySelectorAll("button, a, [role='tab']")).filter(
    (el) => shown(el) && !el.closest("header") && !el.closest("aside") && !(mobile && mobile.contains(el)),
  );

  return {
    sidebar: names(Array.from(document.querySelectorAll("aside nav a"))),
    "sidebar-footer": names(Array.from(document.querySelectorAll("aside .mt-auto a"))),
    header: names(Array.from(header ? header.querySelectorAll("button, a") : [])),
    "mobile-nav": names(Array.from(mobile ? mobile.querySelectorAll("a") : [])),
    "pinned-tabs": names(pinnedLists.flatMap((list) => Array.from(list.querySelectorAll('[role="tab"]')))),
    "scroll-tabs": names(scrollLists.flatMap((list) => Array.from(list.querySelectorAll('[role="tab"]')))),
    main: names(mainControls),
    heading: ((document.querySelector("h1") || {}).textContent || "").replace(/\\s+/g, " ").trim(),
    pinnedTabList: pinnedLists.length > 0,
    scrollTabList: scrollLists.length > 0,
  };
`) as () => Collected;

async function collect(page: Page): Promise<Collected> {
  return page.evaluate(collectScript);
}

const textVisibilityScript = new Function(
  "expected",
  `
  const nodes = Array.from(document.querySelectorAll("body *"));
  return nodes.some((el) => {
    const own = Array.from(el.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent || "")
      .join("")
      .replace(/\\s+/g, " ")
      .trim();
    if (own !== expected) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
`,
) as (expected: string) => boolean;

async function textVisibility(page: Page, text: string): Promise<boolean> {
  return page.evaluate(textVisibilityScript, text);
}

const fillLoginScript = new Function(
  "email",
  "password",
  `
  const setValue = (selector, value) => {
    const input = document.querySelector(selector);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  setValue("#email", email);
  setValue("#password", password);
  document.querySelector("form").requestSubmit();
`,
) as (email: string, password: string) => void;

async function login(page: Page) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle2", timeout: 60000 });
  await page.waitForSelector("#email", { timeout: 20000 });
  await Promise.all([
    page.waitForFunction(
      new Function("return !location.pathname.startsWith('/login')") as () => boolean,
      { timeout: 30000 },
    ),
    page.evaluate(fillLoginScript, email, password),
  ]);
  await page.waitForFunction(
    new Function("return Boolean(document.querySelector('h1'))") as () => boolean,
    { timeout: 20000 },
  );
}

const readFlagsScript = new Function(`
  return (async () => {
    const read = async (path) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path + " → " + response.status);
      const body = await response.json();
      return body.data || {};
    };
    const me = await read("/api/auth/me");
    const workspace = await read("/api/company/workspace");
    const modules = workspace.modules || {};
    return {
      platformAdmin: Boolean(me.isPlatformAdmin),
      calculator: modules.calculator !== false,
      calendar: modules.googleCalendar !== false,
      catalog: modules.catalog !== false,
    };
  })();
`) as () => Promise<UiFlags>;

async function readFlags(page: Page): Promise<UiFlags> {
  return page.evaluate(readFlagsScript);
}

async function openScreen(page: Page, screen: ScreenCheck) {
  if (screen.openFirstDeal) {
    await page.goto(`${baseUrl}/kanban`, { waitUntil: "networkidle2", timeout: 60000 });
    await page.waitForSelector('a[href^="/deals/"]', { timeout: 20000 });
    const href = await page.evaluate(
      new Function(`
        const link = document.querySelector('a[href^="/deals/"]');
        return link ? link.getAttribute("href") : "";
      `) as () => string,
    );
    if (!href) throw new Error("нет ссылки на сделку");
    await page.goto(`${baseUrl}${href}`, { waitUntil: "networkidle2", timeout: 60000 });
    await page.waitForSelector('[role="tab"]', { timeout: 20000 });
    return;
  }

  await page.goto(`${baseUrl}${screen.route}`, { waitUntil: "networkidle2", timeout: 60000 });
  if (screen.heading) {
    await page.waitForFunction(
      new Function(
        "heading",
        "return ((document.querySelector('h1') || {}).textContent || '').includes(heading)",
      ) as (heading: string) => boolean,
      { timeout: 20000 },
      screen.heading,
    );
  }
}

async function runAction(page: Page, screen: ScreenCheck, found: Collected): Promise<string | null> {
  const action = screen.action;
  if (!action) return null;
  if (!found[action.region].includes(action.name)) {
    return `кнопка «${action.name}» не найдена в зоне ${action.region}`;
  }

  const clicked = await page.evaluate(
    new Function(
      "name",
      `
      const buttons = Array.from(document.querySelectorAll("header button, header a"));
      const target = buttons.find((el) => {
        const text = (el.textContent || "").replace(/\\s+/g, " ").trim();
        return text === name || el.getAttribute("aria-label") === name;
      });
      if (!target) return false;
      target.click();
      return true;
    `,
    ) as (name: string) => boolean,
    action.name,
  );
  if (!clicked) return `не удалось нажать «${action.name}»`;

  try {
    await page.waitForFunction(
      new Function("path", "return location.pathname === path") as (path: string) => boolean,
      { timeout: 15000 },
      action.path,
    );
  } catch {
    return `«${action.name}» открыл ${page.url()}, ожидался ${action.path}`;
  }

  try {
    await page.waitForFunction(
      new Function(
        "heading",
        "return ((document.querySelector('h1') || {}).textContent || '').includes(heading)",
      ) as (heading: string) => boolean,
      { timeout: 15000 },
      action.heading,
    );
  } catch {
    const heading = await page.evaluate(
      new Function(`
        return ((document.querySelector("h1") || {}).textContent || "").trim();
      `) as () => string,
    );
    return `после «${action.name}» открыт ${page.url()}, заголовок «${heading}», ожидался «${action.heading}»`;
  }
  return null;
}

async function checkScreen(page: Page, screen: ScreenCheck): Promise<string[]> {
  const problems: string[] = [];
  await openScreen(page, screen);
  const found = await collect(page);

  if (screen.heading && !found.heading.includes(screen.heading)) {
    problems.push(`заголовок «${found.heading || "пусто"}», ожидался «${screen.heading}»`);
  }
  if (screen.openFirstDeal && !found.heading) {
    problems.push("у сделки нет заголовка");
  }

  for (const [region, expect] of Object.entries(screen.regions) as Array<
    [UiRegion, { names: string[]; exact?: boolean }]
  >) {
    const mismatch = compareNames(expect.names, found[region], expect.exact);
    if (mismatch) problems.push(`${region}: ${mismatch}`);
  }

  if (screen.tabPlacement === "pinned" && !found.pinnedTabList) {
    problems.push("вкладки уехали из панели под шапкой");
  }
  if (screen.tabPlacement === "in-scroll" && !found.scrollTabList) {
    problems.push("вкладки больше не в прокручиваемой части страницы");
  }

  for (const text of screen.hiddenText ?? []) {
    if (await textVisibility(page, text)) {
      problems.push(`на экране видно «${text}», хотя его здесь быть не должно`);
    }
  }
  for (const text of screen.visibleText ?? []) {
    if (!(await textVisibility(page, text))) {
      problems.push(`не видно «${text}»`);
    }
  }

  const actionProblem = await runAction(page, screen, found);
  if (actionProblem) problems.push(actionProblem);
  return problems;
}

async function checkClientCabinet(browser: Browser, page: Page): Promise<string | null> {
  const dealId = await page.evaluate(
    new Function(`
      return (async () => {
        const response = await fetch("/api/deals?limit=50");
        if (!response.ok) return "";
        const body = await response.json();
        const payload = body.data || {};
        const items = Array.isArray(payload) ? payload : payload.items || [];
        const deal = items.find((item) => item.clientUserId || item.clientUser);
        return deal ? deal.id : "";
      })();
    `) as () => Promise<string>,
  );
  if (!dealId) return "нет сделки с личным кабинетом";

  await page.goto(`${baseUrl}/deals/${dealId}`, { waitUntil: "networkidle2", timeout: 60000 });
  try {
    await page.waitForFunction(
      new Function(`
        return Array.from(document.querySelectorAll("input")).some((el) =>
          (el.value || "").includes("cabinet="),
        );
      `) as () => boolean,
      { timeout: 20000 },
    );
  } catch {
    return "на карточке нет ссылки на кабинет";
  }

  const loginUrl = await page.evaluate(
    new Function(`
      const input = Array.from(document.querySelectorAll("input")).find((el) =>
        (el.value || "").includes("cabinet="),
      );
      return input ? input.value : "";
    `) as () => string,
  );
  if (!loginUrl.startsWith("http")) return "ссылка кабинета неполная";

  const context = await browser.createBrowserContext();
  try {
    const client = await context.newPage();
    await client.setViewport({ width: 390, height: 844 });
    await client.goto(loginUrl, { waitUntil: "networkidle2", timeout: 60000 });
    try {
      await client.waitForFunction(
        new Function(`
          return Array.from(document.querySelectorAll('[role="tab"]')).some((el) =>
            (el.textContent || "").replace(/\\u00AD/g, "").includes("Документы"),
          );
        `) as () => boolean,
        { timeout: 20000 },
      );
    } catch {
      const info = await client.evaluate(
        new Function(`
          return location.href + "\\n" + (document.body.innerText || "").replace(/\\s+/g, " ").slice(0, 300);
        `) as () => string,
      );
      return `кабинет не открылся: ${info}`;
    }
    const found = await collect(client);
    const order = compareNames(
      ["Документы", "Комментарии", "Медиа", "История"],
      found["pinned-tabs"],
    );
    if (order) return `pinned-tabs: ${order}`;
    if (!found.pinnedTabList) return "вкладки кабинета не закреплены под шапкой";
    return null;
  } finally {
    await context.close();
  }
}

async function main() {
  let browser: Browser | null = null;
  const failures: string[] = [];
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath(),
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await login(page);
    const flags = await readFlags(page);
    console.log("Чеклист текущей версии:");
    for (const line of describeChecklist(flags)) console.log("  • " + line);
    console.log("");

    let viewport: ScreenCheck["viewport"] | null = null;
    for (const screen of buildChecklist(flags)) {
      if (viewport !== screen.viewport) {
        const size = screen.viewport === "phone" ? { width: 390, height: 844 } : { width: 1280, height: 800 };
        await page.setViewport(size);
        viewport = screen.viewport;
      }
      process.stdout.write(`→ ${screen.title} ... `);
      try {
        const problems = await checkScreen(page, screen);
        if (problems.length === 0) {
          console.log("ок");
        } else {
          console.log("ошибка");
          for (const problem of problems) {
            console.log(`  ${problem}`);
            failures.push(`${screen.title}: ${problem}`);
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.log("ошибка");
        console.log(`  ${message}`);
        failures.push(`${screen.title}: ${message}`);
      }
    }

    process.stdout.write("→ Кабинет клиента ... ");
    try {
      const clientProblem = await checkClientCabinet(browser, page);
      if (clientProblem) {
        console.log("ошибка");
        console.log(`  ${clientProblem}`);
        failures.push(`Кабинет клиента: ${clientProblem}`);
      } else {
        console.log("ок");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log("ошибка");
      console.log(`  ${message}`);
      failures.push(`Кабинет клиента: ${message}`);
    }
  } finally {
    await browser?.close();
  }

  if (failures.length > 0) {
    console.error(`\nЧеклист не пройден: ${failures.length}`);
    process.exit(1);
  }
  console.log("\nЧеклист пройден.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
