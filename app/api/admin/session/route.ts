import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminCookieOptions,
  createAdminSessionValue,
  isAdminLoginCode,
  isAdminSessionValue,
  isSameOriginMutation,
  readCookieFromHeader,
  resolveAdminAuthConfig,
} from "@/lib/admin-session";
import { checkRateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request-json";

const noStoreHeaders = { "Cache-Control": "no-store" };

function jsonResponse(body: unknown, init?: ResponseInit) {
  return Response.json(body, {
    ...init,
    headers: { ...noStoreHeaders, ...init?.headers },
  });
}

export async function GET(request: Request) {
  const session = readCookieFromHeader(request.headers.get("cookie"));

  if (!(await isAdminSessionValue(session))) {
    return jsonResponse({ authenticated: false }, { status: 401 });
  }

  return jsonResponse({ authenticated: true });
}

export async function POST(request: Request) {
  if (!resolveAdminAuthConfig().ok) {
    return jsonResponse(
      { message: "管理员登录尚未安全配置。" },
      { status: 503 },
    );
  }

  if (!isSameOriginMutation(request)) {
    return jsonResponse({ message: "请求来源无效。" }, { status: 403 });
  }

  const allowed = await checkRateLimit(request, {
    bindingName: "ADMIN_RATE_LIMITER",
    fallbackLimit: 5,
    periodSeconds: 60,
    routeKey: "admin-session",
  });
  if (!allowed) {
    return jsonResponse(
      { message: "尝试次数过多，请稍后再试。" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const body = await readJsonBody(request, 1024);
  if (!body.ok) {
    return jsonResponse({ message: body.message }, { status: body.status });
  }

  const code =
    body.value && typeof body.value === "object" && "code" in body.value
      ? body.value.code
      : undefined;
  if (!(await isAdminLoginCode(code))) {
    return jsonResponse({ message: "管理员口令不正确。" }, { status: 401 });
  }

  const session = await createAdminSessionValue();
  if (!session) {
    return jsonResponse(
      { message: "管理员登录尚未安全配置。" },
      { status: 503 },
    );
  }

  return jsonResponse(
    { authenticated: true },
    {
      headers: {
        "Set-Cookie": `${ADMIN_COOKIE}=${session}; ${createAdminCookieOptions(ADMIN_SESSION_MAX_AGE_SECONDS)}`,
      },
    },
  );
}

export async function DELETE(request: Request) {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ message: "请求来源无效。" }, { status: 403 });
  }

  return jsonResponse(
    { authenticated: false },
    {
      headers: {
        "Set-Cookie": `${ADMIN_COOKIE}=; ${createAdminCookieOptions(0)}`,
      },
    },
  );
}
