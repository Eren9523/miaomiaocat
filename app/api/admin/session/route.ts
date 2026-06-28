import {
  ADMIN_COOKIE,
  createAdminCookieOptions,
  createAdminSessionValue,
  getAdminLoginCode,
  isAdminSessionValue,
  readCookieFromHeader,
} from "@/lib/admin-session";

export const runtime = "edge";

export async function GET(request: Request) {
  const session = readCookieFromHeader(request.headers.get("cookie"));

  if (!(await isAdminSessionValue(session))) {
    return Response.json(
      { authenticated: false },
      {
        headers: { "Cache-Control": "no-store" },
        status: 401,
      },
    );
  }

  return Response.json(
    { authenticated: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    code?: string;
  } | null;

  if (body?.code?.trim() !== getAdminLoginCode()) {
    return Response.json(
      { message: "管理员口令不正确。" },
      { headers: { "Cache-Control": "no-store" }, status: 401 },
    );
  }

  return Response.json(
    { authenticated: true },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": `${ADMIN_COOKIE}=${await createAdminSessionValue()}; ${createAdminCookieOptions(60 * 60 * 8)}`,
      },
    },
  );
}

export async function DELETE() {
  return Response.json(
    { authenticated: false },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": `${ADMIN_COOKIE}=; ${createAdminCookieOptions(0)}`,
      },
    },
  );
}
