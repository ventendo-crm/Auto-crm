import { z } from "zod";
import { withAuth, assertAllowed, assertFound } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { canUpdateDeal } from "@/lib/permissions";
import { getDeal, setDealArchived } from "@/lib/services/deals";
import { serialize } from "@/lib/serialize";

const archiveSchema = z.object({
  archived: z.boolean(),
});

export const POST = withAuth(async (request, { user, params }) => {
  const existing = assertFound(await getDeal(params.id, user.companyId));
  assertAllowed(canUpdateDeal(user.role, user.id, existing));

  const body = archiveSchema.parse(await request.json());
  const deal = await setDealArchived(user, existing.id, body.archived);

  return ok(serialize(deal));
});
