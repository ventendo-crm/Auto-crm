import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatMaxWelcomeMessage, sendMaxMessageWithToken } from "@/lib/max/bot";
import {
  collectUpdates,
  startFromUpdate,
  updateText,
  updateUserId,
  type MaxUpdate,
} from "@/lib/max/webhook-update";
import { formatBoundMessengerMessage } from "@/lib/client-invite";
import { linkClientByInviteToken } from "@/lib/services/client-account";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ companyId: string }> },
) {
  const { companyId } = await context.params;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      maxBotToken: true,
      maxWebhookSecret: true,
      maxBotName: true,
    },
  });

  if (!company?.maxBotToken) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  if (company.maxWebhookSecret) {
    const header = request.headers.get("x-max-bot-api-secret");
    if (header !== company.maxWebhookSecret) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }

  const token = company.maxBotToken;
  const payload = (await request.json().catch(() => null)) as unknown;
  const updates = collectUpdates(payload);

  for (const update of updates) {
    await handleUpdate(company, token, update);
  }

  return NextResponse.json({ ok: true });
}

async function handleUpdate(
  company: { id: string; maxBotName: string | null },
  token: string,
  update: MaxUpdate,
) {
  const userId = updateUserId(update);
  if (!userId) return;

  const send = (body: string) => sendMaxMessageWithToken(token, userId, body);
  const { isStart, payload: startPayload } = startFromUpdate(update);

  if (isStart) {
    if (startPayload.startsWith("link_")) {
      const result = await linkClientByInviteToken({
        companyId: company.id,
        linkToken: startPayload.slice("link_".length),
        messenger: "max",
        messengerUserId: userId,
      });
      if (!result.ok) {
        await send(
          result.reason === "expired"
            ? "Срок действия ссылки истёк. Скопируйте новую в Настройки → Профиль или попросите менеджера."
            : result.reason === "empty"
              ? "Ссылка приглашения неполная. Скопируйте её ещё раз."
              : "Ссылка приглашения недействительна. Скопируйте новую в Настройки → Профиль или попросите менеджера.",
        );
        return;
      }
      console.info(
        "[max-webhook] linked user",
        result.name,
        "userId=",
        userId,
        "companyId=",
        company.id,
        result.already ? "already" : "new",
      );
      await send(
        formatBoundMessengerMessage({
          name: result.name,
          already: result.already,
          cabinetUrl: result.cabinetUrl,
          messengerLabel: "MAX",
        }),
      );
      return;
    }
    await send(formatMaxWelcomeMessage(userId, company.maxBotName));
    return;
  }

  const text = updateText(update);
  if (!text) return;

  if (text === "/help" || text.startsWith("/help@")) {
    await send(
      [
        company.maxBotName || "Auto-CRM MAX",
        "",
        "/start — получить ID",
        "/link ваш@email.com — привязать MAX к аккаунту CRM",
        "/help — справка",
        "",
        "Клиенту удобнее открыть ссылку-приглашение от менеджера.",
      ].join("\n"),
    );
    return;
  }

  if (text === "/link" || text.startsWith("/link ") || text.startsWith("/link@")) {
    const email = text
      .replace(/^\/link(?:@[A-Za-z0-9_]+)?/i, "")
      .trim()
      .toLowerCase();

    if (!email) {
      await send("Отправьте: /link ваш@email.com\n\nEmail должен совпадать с аккаунтом в CRM.");
      return;
    }

    const user = await prisma.user.findUnique({
      where: { companyId_email: { companyId: company.id, email } },
    });

    if (!user) {
      await send("Пользователь с таким email не найден в вашей компании.");
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { maxUserId: userId },
    });

    await send(`Аккаунт ${user.name} привязан.\nУведомления CRM в MAX включены.`);
  }
}
