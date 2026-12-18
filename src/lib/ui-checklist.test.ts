import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildChecklist,
  compareNames,
  settingsTabNames,
  sidebarNames,
} from "@/lib/ui-checklist";

const flags = {
  platformAdmin: true,
  calculator: true,
  calendar: true,
  catalog: true,
};

describe("ui checklist", () => {
  it("keeps the settings tabs in the current order", () => {
    assert.deepEqual(settingsTabNames(flags), [
      "Профиль",
      "Уведомления",
      "Менеджеры",
      "Пользователи",
      "Компания",
      "Оформление",
      "Письма",
      "Мессенджеры",
      "Календарь",
      "Калькулятор",
      "Резервная копия",
      "Компании",
    ]);
  });

  it("drops the platform tab for a company admin", () => {
    assert.equal(settingsTabNames({ ...flags, platformAdmin: false }).includes("Компании"), false);
    assert.equal(settingsTabNames({ ...flags, calendar: false }).includes("Календарь"), false);
  });

  it("puts the calculator after clients in the sidebar", () => {
    assert.deepEqual(sidebarNames(flags), [
      "Дашборд",
      "Клиенты",
      "Калькулятор",
      "Каталог",
      "Настройки",
    ]);
  });

  it("rejects a moved or missing button", () => {
    assert.equal(compareNames(["Калькулятор", "Подбор"], ["Калькулятор", "Подбор"], true), null);
    assert.match(
      compareNames(["Калькулятор", "Подбор"], ["Подбор", "Калькулятор"], true) ?? "",
      /ожидалось/,
    );
    assert.match(compareNames(["Новая сделка"], ["Найти"]) ?? "", /Новая сделка/);
  });

  it("allows extra controls between required names", () => {
    assert.equal(
      compareNames(
        ["Обзор", "Документы", "Комментарии"],
        ["Обзор", "Документы", "Доп. опции", "Расходы", "Комментарии", "История"],
      ),
      null,
    );
  });

  it("checks the offer panel on its own screen", () => {
    const offer = buildChecklist(flags).find((screen) => screen.id === "offer");
    const calc = buildChecklist(flags).find((screen) => screen.id === "calculator");
    assert.equal(offer?.route, "/calculator?tab=offer");
    assert.deepEqual(calc?.hiddenText, ["Подбор авто"]);
    assert.equal(calc?.tabPlacement, "in-scroll");
    assert.equal(
      buildChecklist(flags).find((screen) => screen.id === "settings")?.tabPlacement,
      "pinned",
    );
  });
});
