export const ADMIN_COOKIE = "cat_koi_admin";
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

const DEVELOPMENT_LOGIN_CODE = "miaomiao-admin";
const DEVELOPMENT_SESSION_SECRET = "local-admin-session";
const encoder = new TextEncoder();

type AdminEnvironment = {
  ADMIN_LOGIN_CODE?: string;
  ADMIN_SESSION_SECRET?: string;
  NODE_ENV?: string;
};

export type AdminAuthConfig = {
  loginCode: string;
  sessionSecret: string;
};

export type AdminAuthConfigResult =
  | { ok: true; config: AdminAuthConfig }
  | { ok: false; message: string };

export function resolveAdminAuthConfig(
  env: AdminEnvironment = process.env,
): AdminAuthConfigResult {
  const isProduction = env.NODE_ENV === "production";
  const loginCode = env.ADMIN_LOGIN_CODE?.trim() ||
    (isProduction ? "" : DEVELOPMENT_LOGIN_CODE);
  const sessionSecret = env.ADMIN_SESSION_SECRET ||
    (isProduction ? "" : DEVELOPMENT_SESSION_SECRET);

  if (isProduction && loginCode.length < 12) {
    return {
      ok: false,
      message: "ADMIN_LOGIN_CODE must contain at least 12 characters in production.",
    };
  }

  if (isProduction && sessionSecret.trim().length < 32) {
    return {
      ok: false,
      message: "ADMIN_SESSION_SECRET must contain at least 32 characters in production.",
    };
  }

  return { ok: true, config: { loginCode, sessionSecret } };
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

function bytesToHex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function sha256(value: string) {
  return bytesToHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function signSession(timestamp: number, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return bytesToHex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(`cat-koi-admin:${timestamp}`),
    ),
  );
}

export async function isAdminLoginCode(value: unknown) {
  if (typeof value !== "string") {
    return false;
  }

  const resolved = resolveAdminAuthConfig();
  if (!resolved.ok) {
    return false;
  }

  const [providedHash, expectedHash] = await Promise.all([
    sha256(value.trim()),
    sha256(resolved.config.loginCode),
  ]);
  return constantTimeEqual(providedHash, expectedHash);
}

export async function createAdminSessionValue(now = Date.now()) {
  const resolved = resolveAdminAuthConfig();
  if (!resolved.ok) {
    return null;
  }

  const timestamp = Math.floor(now / 1000);
  const signature = await signSession(timestamp, resolved.config.sessionSecret);
  return `${timestamp}.${signature}`;
}

export async function isAdminSessionValue(
  value: string | null | undefined,
  now = Date.now(),
) {
  const resolved = resolveAdminAuthConfig();
  if (!resolved.ok || !value) {
    return false;
  }

  const [timestampPart, providedSignature, extra] = value.split(".");
  const timestamp = Number(timestampPart);
  const nowSeconds = Math.floor(now / 1000);
  if (
    extra !== undefined ||
    !Number.isSafeInteger(timestamp) ||
    timestamp > nowSeconds + 300 ||
    nowSeconds - timestamp > ADMIN_SESSION_MAX_AGE_SECONDS
  ) {
    return false;
  }

  const expectedSignature = await signSession(
    timestamp,
    resolved.config.sessionSecret,
  );
  return constantTimeEqual(providedSignature ?? "", expectedSignature);
}

export function isSameOriginMutation(request: Request) {
  if (process.env.NODE_ENV !== "production") {
    return true;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function createAdminCookieOptions(maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  return `HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}
