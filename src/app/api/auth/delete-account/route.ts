import { z } from "zod";
import { withAuth } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { clearAuthCookie } from "@/lib/auth";
import { deleteOwnAccount } from "@/lib/services/users";

const bodySchema = z.object({
  password: z.string().min(1, "Введите пароль"),
});

export const POST = withAuth(async (request, { user }) => {
  const body = bodySchema.parse(await request.json());
  await deleteOwnAccount({ userId: user.id, password: body.password });
  const response = ok({ message: "Аккаунт удалён" });
  clearAuthCookie(response);
  return response;
});
