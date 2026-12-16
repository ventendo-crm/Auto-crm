import { withAuth, assertAllowed, assertFound } from "@/lib/api-handler";
import { error, forbidden, ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { canInviteStaffMessenger, isRoleName } from "@/lib/permissions";
import { getStaffMessengerInvite } from "@/lib/services/client-account";
import { serialize } from "@/lib/serialize";

async function inviteForTarget(
  actor: { id: string; role: Parameters<typeof canInviteStaffMessenger>[0]["role"]; companyId: string },
  targetId: string,
  refresh: boolean,
) {
  const target = assertFound(
    await prisma.user.findFirst({
      where: { id: targetId, companyId: actor.companyId },
      select: { id: true, role: { select: { name: true } } },
    }),
  );

  if (!isRoleName(target.role.name)) {
    return forbidden("Некорректная роль пользователя");
  }

  assertAllowed(
    canInviteStaffMessenger(
      { id: actor.id, role: actor.role },
      { id: target.id, role: target.role.name },
    ),
  );

  try {
    const invite = await getStaffMessengerInvite({
      userId: target.id,
      companyId: actor.companyId,
      refresh,
    });
    return ok(serialize(invite));
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return forbidden("Ссылка только для сотрудников");
    }
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return error("Пользователь не найден", 404);
    }
    throw err;
  }
}

export const GET = withAuth(async (_request, { user, params }) => {
  return inviteForTarget(user, params.id, false);
});

export const POST = withAuth(async (_request, { user, params }) => {
  return inviteForTarget(user, params.id, true);
});
