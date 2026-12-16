import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCabinetLoginUrl,
  formatBoundMessengerMessage,
  formatClientBoundMessage,
  formatStaffBoundMessage,
  isSyntheticClientEmail,
  syntheticClientEmail,
} from "@/lib/client-invite";

describe("client invite", () => {
  it("builds a local email from the deal id", () => {
    assert.equal(syntheticClientEmail("clDeal1"), "cldeal1@client.auto-crm.local");
    assert.equal(isSyntheticClientEmail("cldeal1@client.auto-crm.local"), true);
    assert.equal(isSyntheticClientEmail("ilya@yandex.ru"), false);
  });

  it("puts the token on the login page", () => {
    assert.equal(
      buildCabinetLoginUrl("abc_123", "https://importcrm.ru"),
      "https://importcrm.ru/login?cabinet=abc_123",
    );
  });

  it("tells the client where the cabinet is", () => {
    const text = formatClientBoundMessage({
      name: "Илья",
      already: false,
      cabinetUrl: "https://importcrm.ru/login?cabinet=tok",
      messengerLabel: "MAX",
    });
    assert.match(text, /Аккаунт Илья привязан/);
    assert.match(text, /Личный кабинет/);
    assert.match(text, /login\?cabinet=tok/);
  });

  it("tells the manager that CRM alerts are on, without a cabinet link", () => {
    const text = formatStaffBoundMessage({
      name: "Мария",
      already: false,
      messengerLabel: "MAX",
    });
    assert.match(text, /Аккаунт Мария привязан/);
    assert.match(text, /Уведомления CRM в MAX включены/);
    assert.doesNotMatch(text, /Личный кабинет/);
  });

  it("uses the staff text when there is no cabinet url", () => {
    const staff = formatBoundMessengerMessage({
      name: "Мария",
      already: true,
      messengerLabel: "Telegram",
    });
    assert.match(staff, /уже привязан к этому Telegram/);
    assert.doesNotMatch(staff, /Личный кабинет/);

    const client = formatBoundMessengerMessage({
      name: "Илья",
      already: false,
      messengerLabel: "MAX",
      cabinetUrl: "https://importcrm.ru/login?cabinet=tok",
    });
    assert.match(client, /Личный кабинет/);
  });
});
