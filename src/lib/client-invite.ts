export const CLIENT_EMAIL_DOMAIN = "client.auto-crm.local";

function appOrigin(): string {
  const configured =
    process.env.APP_PUBLIC_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  return "http://localhost:3000";
}

export function syntheticClientEmail(dealId: string): string {
  return `${dealId.trim().toLowerCase()}@${CLIENT_EMAIL_DOMAIN}`;
}

export function isSyntheticClientEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${CLIENT_EMAIL_DOMAIN}`);
}

export function buildCabinetLoginUrl(linkToken: string, origin = appOrigin()): string {
  const base = origin.replace(/\/$/, "");
  return `${base}/login?cabinet=${encodeURIComponent(linkToken.trim())}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatClientBoundMessage(params: {
  name: string;
  already: boolean;
  cabinetUrl: string;
  messengerLabel: "MAX" | "Telegram";
  html?: boolean;
}): string {
  const name = params.html ? escapeHtml(params.name) : params.name;
  const who = params.html ? `<b>${name}</b>` : name;
  const prefix = params.html ? "✅ " : "";
  const bound = params.already
    ? `${prefix}Аккаунт ${who} уже привязан к этому ${params.messengerLabel}.`
    : `${prefix}Аккаунт ${who} привязан.`;
  return [
    bound,
    "Уведомления по вашей сделке включены.",
    "",
    "Личный кабинет:",
    params.cabinetUrl,
  ].join("\n");
}
