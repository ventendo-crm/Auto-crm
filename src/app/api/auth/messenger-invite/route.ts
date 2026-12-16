import { withAuth } from "@/lib/api-handler";
import { forbidden, ok } from "@/lib/api-response";
import { isStaffRole } from "@/lib/permissions";
import { getStaffMessengerInvite } from "@/lib/services/client-account";
import { serialize } from "@/lib/serialize";

export const GET = withAuth(async (_request, { user }) => {
  if (!isStaffRole(user.role)) {
    return forbidden("Ссылка для сотрудников");
  }

  const invite = await getStaffMessengerInvite({
    userId: user.id,
    companyId: user.companyId,
  });
  return ok(serialize(invite));
});

export const POST = withAuth(async (_request, { user }) => {
  if (!isStaffRole(user.role)) {
    return forbidden("Ссылка для сотрудников");
  }

  const invite = await getStaffMessengerInvite({
    userId: user.id,
    companyId: user.companyId,
    refresh: true,
  });
  return ok(serialize(invite));
});
