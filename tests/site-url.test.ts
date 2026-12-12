import { describe, expect, it } from "vitest";

import {
  PublicSiteUrlConfigurationError,
  resolvePublicSiteUrl,
} from "@/lib/site-url";

describe("public site URL configuration", () => {
  it("stays optional for local zero-config builds", () => {
    expect(resolvePublicSiteUrl({})).toBeNull();
  });

  it("normalizes an HTTPS production origin", () => {
    expect(
      resolvePublicSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://miaomiao.test/" })?.toString(),
    ).toBe("https://miaomiao.test/");
  });

  it("allows explicit loopback HTTP for local metadata checks", () => {
    expect(
      resolvePublicSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000" })?.toString(),
    ).toBe("http://127.0.0.1:3000/");
  });

  it.each([
    "http://miaomiao.test",
    "https://user:password@miaomiao.test",
    "https://miaomiao.test/subpath",
    "https://miaomiao.test/?preview=1",
    "not-a-url",
  ])("rejects unsafe or non-origin value %s", (value) => {
    expect(() =>
      resolvePublicSiteUrl({ NEXT_PUBLIC_SITE_URL: value }),
    ).toThrow(PublicSiteUrlConfigurationError);
  });
});
