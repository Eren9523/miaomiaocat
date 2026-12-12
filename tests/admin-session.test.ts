import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DELETE, GET, POST } from "@/app/api/admin/session/route";
import {
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionValue,
  isAdminSessionValue,
  readCookieFromHeader,
  resolveAdminAuthConfig,
} from "@/lib/admin-session";
import { resetRateLimitFallbackForTests } from "@/lib/rate-limit";

function jsonRequest(body: unknown, origin = "http://localhost") {
  return new Request("http://localhost/api/admin/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  resetRateLimitFallbackForTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("admin session route", () => {
  it("rejects invalid admin codes", async () => {
    const response = await POST(jsonRequest({ code: "wrong" }));

    expect(response.status).toBe(401);
  });

  it("sets and verifies an admin session cookie", async () => {
    const login = await POST(jsonRequest({ code: "miaomiao-admin" }));
    const cookie = login.headers.get("set-cookie");

    expect(login.status).toBe(200);
    expect(cookie).toContain("cat_koi_admin=");
    expect(cookie).toContain("SameSite=Strict");

    const session = await GET(
      new Request("http://localhost/api/admin/session", {
        headers: { cookie: cookie ?? "" },
      }),
    );

    expect(session.status).toBe(200);
  });

  it("clears the admin session cookie on logout", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/admin/session", {
        method: "DELETE",
        headers: { Origin: "http://localhost" },
      }),
    );
    const cookie = response.headers.get("set-cookie");

    expect(response.status).toBe(200);
    expect(cookie).toContain("cat_koi_admin=;");
    expect(cookie).toContain("Max-Age=0");
  });

  it("fails closed when production secrets are missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_LOGIN_CODE", "");
    vi.stubEnv("ADMIN_SESSION_SECRET", "");

    const response = await POST(jsonRequest({ code: "miaomiao-admin" }));

    expect(response.status).toBe(503);
  });

  it("rejects cross-origin production mutations", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_LOGIN_CODE", "production-code-1234");
    vi.stubEnv("ADMIN_SESSION_SECRET", "a-production-session-secret-with-32-chars");

    const response = await POST(
      jsonRequest({ code: "production-code-1234" }, "https://evil.example"),
    );

    expect(response.status).toBe(403);
  });

  it("rate limits repeated login attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await POST(jsonRequest({ code: "wrong" }));
      expect(response.status).toBe(401);
    }

    const blocked = await POST(jsonRequest({ code: "wrong" }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
  });
});

describe("admin session helpers", () => {
  it("reads named cookies from a request cookie header", () => {
    expect(
      readCookieFromHeader("theme=warm; cat_koi_admin=session-value; x=1"),
    ).toBe("session-value");
  });

  it("validates a signed session and rejects it after eight hours", async () => {
    const now = Date.UTC(2026, 7, 6, 12, 0, 0);
    const session = await createAdminSessionValue(now);

    expect(session).not.toBeNull();
    await expect(isAdminSessionValue(session, now)).resolves.toBe(true);
    await expect(
      isAdminSessionValue(
        session,
        now + (ADMIN_SESSION_MAX_AGE_SECONDS + 1) * 1000,
      ),
    ).resolves.toBe(false);
    await expect(isAdminSessionValue("wrong-session", now)).resolves.toBe(false);
  });

  it("reports weak production configuration", () => {
    expect(
      resolveAdminAuthConfig({
        NODE_ENV: "production",
        ADMIN_LOGIN_CODE: "short",
        ADMIN_SESSION_SECRET: "also-short",
      }),
    ).toMatchObject({ ok: false });
  });
});
