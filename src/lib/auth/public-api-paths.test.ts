import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPublicApiPath } from "@/lib/auth/public-api-paths";

describe("public API paths", () => {
  it("lets MAX and Telegram webhooks through without a session", () => {
    assert.equal(isPublicApiPath("/api/max/webhook/company-1"), true);
    assert.equal(isPublicApiPath("/api/telegram/webhook/company-1"), true);
  });

  it("lets the client cabinet link log in without a session", () => {
    assert.equal(isPublicApiPath("/api/auth/cabinet-login"), true);
  });

  it("keeps staff APIs behind login", () => {
    assert.equal(isPublicApiPath("/api/deals"), false);
    assert.equal(isPublicApiPath("/api/max/bot"), false);
  });
});
