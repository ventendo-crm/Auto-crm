import { withAuth, assertAllowed, assertFound } from "@/lib/api-handler";
import { error, ok } from "@/lib/api-response";
import { canManageClientAccount } from "@/lib/permissions";
import { getClientCabinetLogin } from "@/lib/services/client-account";
import { getDeal } from "@/lib/services/deals";
import { serialize } from "@/lib/serialize";

export const GET = withAuth(async (_request, { user, params }) => {
  const deal = assertFound(await getDeal(params.id, user.companyId));
  assertAllowed(canManageClientAccount(user.role, user.id, deal));

  try {
    const result = await getClientCabinetLogin({
      dealId: params.id,
      companyId: user.companyId,
    });
    return ok(serialize(result));
  } catch (err) {
    if (err instanceof Error && err.message === "CLIENT_NOT_LINKED") {
      return error("Личный кабинет клиента не привязан", 404);
    }
    throw err;
  }
});

export const POST = withAuth(async (_request, { user, params }) => {
  const deal = assertFound(await getDeal(params.id, user.companyId));
  assertAllowed(canManageClientAccount(user.role, user.id, deal));

  try {
    const result = await getClientCabinetLogin({
      dealId: params.id,
      companyId: user.companyId,
      refresh: true,
    });
    return ok(serialize(result));
  } catch (err) {
    if (err instanceof Error && err.message === "CLIENT_NOT_LINKED") {
      return error("Личный кабинет клиента не привязан", 404);
    }
    throw err;
  }
});
