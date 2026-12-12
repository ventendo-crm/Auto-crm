import { withAuth } from "@/lib/api-handler";
import { error, ok } from "@/lib/api-response";
import { isOfferShareToken } from "@/lib/calculator/offer-share";
import {
  getOwnedCalculatorOffer,
  updateCalculatorOffer,
} from "@/lib/services/calculator-offers";
import { assertCompanyCalculatorAccess } from "@/lib/services/company-workspace";

export const runtime = "nodejs";

function offerAccessError(err: unknown) {
  if (!(err instanceof Error)) return null;
  if (err.message === "Подбор недоступен") return error("Подбор не найден", 404);
  if (err.message === "Ссылка истекла") return error("Ссылка истекла", 410);
  return null;
}

export const GET = withAuth(async (_request, { user, params }) => {
  await assertCompanyCalculatorAccess(user);
  if (!isOfferShareToken(params.token ?? "")) {
    return error("Некорректная ссылка подбора");
  }
  try {
    return ok(await getOwnedCalculatorOffer(user, params.token));
  } catch (err) {
    const mapped = offerAccessError(err);
    if (mapped) return mapped;
    throw err;
  }
});

export const PUT = withAuth(async (request, { user, params }) => {
  await assertCompanyCalculatorAccess(user);
  if (!isOfferShareToken(params.token ?? "")) {
    return error("Некорректная ссылка подбора");
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return error("Не удалось прочитать файлы");
  }

  try {
    return ok(await updateCalculatorOffer(user, params.token, formData));
  } catch (err) {
    const mapped = offerAccessError(err);
    if (mapped) return mapped;
    throw err;
  }
});
