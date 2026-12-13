import { withAuth } from "@/lib/api-handler";
import { error, ok } from "@/lib/api-response";
import { completeColleagueRequest } from "@/lib/services/colleague-requests";
import { serialize } from "@/lib/serialize";

export const PATCH = withAuth(async (_request, { user, params }) => {
  try {
    const updated = await completeColleagueRequest(user, params.id, params.requestId);
    return ok(serialize(updated));
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return error("Запрос не найден", 404);
      if (err.message === "FORBIDDEN") return error("Недостаточно прав", 403);
    }
    throw err;
  }
});
