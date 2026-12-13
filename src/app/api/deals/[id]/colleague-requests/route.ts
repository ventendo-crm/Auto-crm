import { withAuth, assertFound } from "@/lib/api-handler";
import { created, error, ok } from "@/lib/api-response";
import { createColleagueRequest, listColleagueRequests } from "@/lib/services/colleague-requests";
import { getDeal } from "@/lib/services/deals";
import { serialize } from "@/lib/serialize";
import { createColleagueRequestSchema } from "@/lib/validators/colleague-request";

export const GET = withAuth(async (_request, { user, params }) => {
  try {
    assertFound(await getDeal(params.id, user.companyId));
    const requests = await listColleagueRequests(user, params.id);
    return ok(serialize(requests));
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return error("Сделка не найдена", 404);
      if (err.message === "FORBIDDEN") return error("Недостаточно прав", 403);
    }
    throw err;
  }
});

export const POST = withAuth(async (request, { user, params }) => {
  const body = createColleagueRequestSchema.parse(await request.json());
  try {
    assertFound(await getDeal(params.id, user.companyId));
    const createdRequest = await createColleagueRequest(user, params.id, body);
    return created(serialize(createdRequest));
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return error("Сделка не найдена", 404);
      if (err.message === "FORBIDDEN") return error("Недостаточно прав", 403);
      if (err.message === "Выберите другого менеджера этой сделки") return error(err.message, 400);
    }
    throw err;
  }
});
