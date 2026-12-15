/** API без сессии: логин, публичные ссылки, входящие webhook мессенджеров. */
export const PUBLIC_API_PATHS = [
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/password-reset",
  "/api/auth/cabinet-login",
  "/api/telegram/webhook",
  "/api/max/webhook",
  "/api/google-calendar/callback",
  "/api/public",
] as const;

export function isPublicApiPath(pathname: string): boolean {
  return PUBLIC_API_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
