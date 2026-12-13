import { withAuth, assertAllowed, assertFound } from "@/lib/api-handler";
import { created, error } from "@/lib/api-response";
import { getDealManagerIds } from "@/lib/deal-managers";
import { canCommentOnDeal } from "@/lib/permissions";
import { createComment } from "@/lib/services/comments";
import { getDeal } from "@/lib/services/deals";
import { createNotification } from "@/lib/services/notifications";
import { serialize } from "@/lib/serialize";
import {
  getCompanyTelegramConfig,
  isCompanyTelegramConfigured,
  sendTelegramMessageWithToken,
} from "@/lib/telegram/bot";
import { createCommentSchema } from "@/lib/validators/comment";

export const POST = withAuth(async (request, { user, params }) => {
  const deal = assertFound(await getDeal(params.id, user.companyId));
  assertAllowed(canCommentOnDeal(user.role, user.id, deal));

  const body = createCommentSchema.parse(await request.json());
  const chatId = deal.clientUser?.telegramChatId?.trim();
  if (!chatId) {
    return error("Клиент не привязал Telegram", 400);
  }

  const config = await getCompanyTelegramConfig(deal.companyId);
  if (!isCompanyTelegramConfigured(config) || !config.token) {
    return error("Бот Telegram компании не подключён", 400);
  }

  const sent = await sendTelegramMessageWithToken(config.token, chatId, body.text);
  if (!sent) {
    return error("Не удалось отправить сообщение в Telegram", 502);
  }

  const comment = await createComment({
    dealId: deal.id,
    authorId: user.id,
    text: `Telegram клиенту: ${body.text}`,
  });

  const recipients = getDealManagerIds(deal).filter((id) => id !== user.id);
  for (const userId of recipients) {
    await createNotification({
      userId,
      dealId: deal.id,
      title: "Сообщение клиенту в Telegram",
      message: `${deal.clientName}\n${body.text}`,
    });
  }

  return created(serialize(comment));
});
