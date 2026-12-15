export interface MaxUser {
  user_id?: number | string;
  userId?: number | string;
  first_name?: string;
  name?: string;
  username?: string;
}

export interface MaxUpdate {
  update_type?: string;
  chat_id?: number | string;
  user?: MaxUser;
  payload?: string | null;
  message?: {
    sender?: MaxUser;
    body?: { text?: string; payload?: string | null };
    text?: string;
  };
}

export function parseStartCommand(text: string): { isStart: boolean; payload: string } {
  const match = text.match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]+))?$/i);
  if (!match) {
    return { isStart: false, payload: "" };
  }
  return { isStart: true, payload: (match[1] ?? "").trim() };
}

export function collectUpdates(payload: unknown): MaxUpdate[] {
  if (Array.isArray(payload)) {
    return payload as MaxUpdate[];
  }
  if (payload && typeof payload === "object") {
    const record = payload as { updates?: unknown; update?: unknown };
    if (Array.isArray(record.updates)) {
      return record.updates as MaxUpdate[];
    }
    if (record.update && typeof record.update === "object") {
      return [record.update as MaxUpdate];
    }
    return [payload as MaxUpdate];
  }
  return [];
}

function idFromUser(user: MaxUser | undefined): string | null {
  const id = user?.user_id ?? user?.userId;
  return id != null && String(id).trim() ? String(id) : null;
}

export function updateUserId(update: MaxUpdate): string | null {
  return idFromUser(update.user) ?? idFromUser(update.message?.sender) ?? (update.chat_id != null ? String(update.chat_id) : null);
}

export function updateText(update: MaxUpdate): string {
  return (update.message?.body?.text ?? update.message?.text ?? "").trim();
}

export function startFromUpdate(update: MaxUpdate): { isStart: boolean; payload: string } {
  const type = update.update_type ?? "";
  const text = updateText(update);
  const parsed = parseStartCommand(text);
  if (type === "bot_started") {
    const payload = typeof update.payload === "string" ? update.payload.trim() : parsed.payload;
    return { isStart: true, payload };
  }
  return parsed;
}
