import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectUpdates,
  startFromUpdate,
  updateUserId,
} from "@/lib/max/webhook-update";

describe("MAX webhook updates", () => {
  it("reads bot_started payload from a deep link", () => {
    const start = startFromUpdate({
      update_type: "bot_started",
      chat_id: 111,
      user: { user_id: 222, name: "Илья" },
      payload: "link_abc123",
    });
    assert.equal(start.isStart, true);
    assert.equal(start.payload, "link_abc123");
    assert.equal(updateUserId({ update_type: "bot_started", user: { user_id: 222 } }), "222");
  });

  it("reads /start payload from a message", () => {
    const start = startFromUpdate({
      update_type: "message_created",
      message: {
        sender: { user_id: 333 },
        body: { text: "/start link_from_text" },
      },
    });
    assert.equal(start.isStart, true);
    assert.equal(start.payload, "link_from_text");
  });

  it("unwraps a single update object from MAX", () => {
    const updates = collectUpdates({
      update_type: "bot_started",
      user: { user_id: 1 },
      payload: "link_token",
    });
    assert.equal(updates.length, 1);
    assert.equal(startFromUpdate(updates[0]!).payload, "link_token");
  });
});
