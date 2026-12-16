import { NextResponse } from "next/server";
import { createSessionToken, getAuthCookieOptions } from "@/lib/auth";
import { loginClientByCabinetToken } from "@/lib/services/client-account";
import { isRoleName } from "@/lib/permissions";
import { serialize } from "@/lib/serialize";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
    const token = typeof body?.token === "string" ? body.token : "";

    const user = await loginClientByCabinetToken(token);

    if (!isRoleName(user.role.name)) {
      return NextResponse.json(
        { success: false, error: "Некорректная роль пользователя" },
        { status: 500 },
      );
    }

    const session = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role.name,
      companyId: user.companyId,
      isPlatformAdmin: user.isPlatformAdmin,
    });

    const responseUser = serialize({
      id: user.id,
      name: user.name,
      email: user.email,
      telegramChatId: user.telegramChatId,
      maxUserId: user.maxUserId,
      createdAt: user.createdAt,
      companyId: user.companyId,
      isPlatformAdmin: user.isPlatformAdmin,
      company: user.company,
      role: { id: user.role.id, name: user.role.name },
    });

    const response = NextResponse.json({
      success: true,
      data: { user: responseUser },
    });
    response.cookies.set("auth-token", session, getAuthCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === "EXPIRED_TOKEN") {
      return NextResponse.json(
        { success: false, error: "Срок ссылки истёк. Попросите менеджера прислать новую." },
        { status: 401 },
      );
    }
    if (error instanceof Error && (error.message === "INVALID_TOKEN" || error.message === "EMPTY_TOKEN")) {
      return NextResponse.json(
        { success: false, error: "Ссылка недействительна. Попросите менеджера прислать новую." },
        { status: 401 },
      );
    }
    console.error("CABINET LOGIN ERROR:", error);
    return NextResponse.json({ success: false, error: "Ошибка сервера" }, { status: 500 });
  }
}
