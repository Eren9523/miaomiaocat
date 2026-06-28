export const ADMIN_COOKIE = "cat_koi_admin";

const ADMIN_LOGIN_CODE = process.env.ADMIN_LOGIN_CODE ?? "miaomiao-admin";
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ?? "local-admin-session";

const encoder = new TextEncoder();

export function getAdminLoginCode() {
  return ADMIN_LOGIN_CODE;
}

export function readCookieFromHeader(
  cookieHeader: string | null | undefined,
  name = ADMIN_COOKIE,
) {
  const cookies = (cookieHeader ?? "")
    .split(";")
    .map((cookie) => cookie.trim());
  const match = cookies.find((cookie) => cookie.startsWith(`${name}=`));

  return match?.slice(name.length + 1);
}

export async function createAdminSessionValue() {
  const input = encoder.encode(`cat-koi-admin:${ADMIN_SESSION_SECRET}`);
  const hash = await crypto.subtle.digest("SHA-256", input);

  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function isAdminSessionValue(value: string | null | undefined) {
  return value === (await createAdminSessionValue());
}

export function createAdminCookieOptions(maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  return `HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}
