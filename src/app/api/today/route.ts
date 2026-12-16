import { withAuth, assertAllowed } from "@/lib/api-handler";
import { error, ok } from "@/lib/api-response";
import { ROLES } from "@/lib/permissions";
import { getTodayBoard } from "@/lib/services/today";
import { serialize } from "@/lib/serialize";

export const GET = withAuth(async (request, { user }) => {
  if (user.role === ROLES.CLIENT || user.role === ROLES.VIEWER) {
    assertAllowed(false);
  }

  const rawDays = new URL(request.url).searchParams.get("days");
  const parsedDays = rawDays == null ? 0 : Number(rawDays);
  const horizonDays = Number.isFinite(parsedDays)
    ? Math.min(30, Math.max(0, Math.trunc(parsedDays)))
    : 0;

  try {
    const board = await getTodayBoard(user, horizonDays);
    const response = ok(serialize(board));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return error("Недостаточно прав", 403);
    }
    throw err;
  }
});
