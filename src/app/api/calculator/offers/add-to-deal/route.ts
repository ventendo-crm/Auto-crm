import { withAuth } from "@/lib/api-handler";
import { created, error } from "@/lib/api-response";
import { addCalculatorOfferToDeal } from "@/lib/services/offer-to-deal";
import { assertCompanyCalculatorAccess } from "@/lib/services/company-workspace";
import { serialize } from "@/lib/serialize";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = withAuth(async (request, { user }) => {
  await assertCompanyCalculatorAccess(user);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return error("Не удалось прочитать файлы");
  }

  try {
    const result = await addCalculatorOfferToDeal(user, formData);
    return created(serialize(result));
  } catch (err) {
    if (err instanceof Error && err.message === "Not found") {
      return error("Сделка не найдена", 404);
    }
    if (err instanceof Error && err.message === "Forbidden") {
      return error("Нет доступа к этой сделке", 403);
    }
    throw err;
  }
});
