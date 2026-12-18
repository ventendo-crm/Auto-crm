import { withAuth, assertAllowed, assertFound } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { canManageManagers, canManageUsers, ROLES } from "@/lib/permissions";
import { getStaffMessengerInvites } from "@/lib/services/client-account";
import { serialize } from "@/lib/serialize";

export const GET = withAuth(async (_request, { user, params }) => {
  assertAllowed(canManageUsers(user.role) || canManageManagers(user.role));

  const target = assertFound(
    await prisma.user.findFirst({
      where: { id: params.id, companyId: user.companyId },
      select: { id: true, role: { select: { name: true } } },
    }),
  );

  assertAllowed(target.role.name !== ROLES.CLIENT);
  if (!canManageUsers(user.role)) {
    assertAllowed(target.role.name === ROLES.MANAGER);
  }

  return ok(serialize(await getStaffMessengerInvites(target.id)));
});
