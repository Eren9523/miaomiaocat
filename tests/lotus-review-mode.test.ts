import { describe, expect, it } from "vitest";

import { isLocalLotusReview } from "@/src/engine/h-lotus/lotusReviewMode";

describe("local lotus review boundary", () => {
  it.each(["127.0.0.1", "localhost"])("enables explicit local review on %s", hostname => {
    expect(isLocalLotusReview({ hostname, search: "?lotusDebug=1" })).toBe(true);
  });

  it.each(["", "?lotus=original", "?lotus=original&lotusDebug=1", "?notlotusDebug=1"])("keeps normal and frozen pond business behavior for %s", search => {
    expect(isLocalLotusReview({ hostname: "127.0.0.1", search })).toBe(false);
  });

  it.each(["example.com", "localhost.example.com", "127.0.0.1.example.com"])("cannot enable review on %s", hostname => {
    expect(isLocalLotusReview({ hostname, search: "?lotusDebug=1" })).toBe(false);
  });
});
