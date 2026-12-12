import { describe, expect, it } from "vitest";

import {
  validateChineseIdea,
  validateFeedNote,
  validateNickname,
  validateRepayment,
  validateWish,
} from "@/lib/validate";

describe("public input validation", () => {
  it("accepts a valid Chinese idea within the writing range", () => {
    const result = validateChineseIdea(
      "我觉得大学生可以用AI帮助学习，但是不能完全依赖AI。它可以帮我们整理结构，也提醒我们自己思考。"
    );

    expect(result.ok).toBe(true);
  });

  it("rejects Chinese ideas that are too short", () => {
    const result = validateChineseIdea("我支持。");

    expect(result.ok).toBe(false);
    expect(result.message).toContain("至少 20 字");
  });

  it("rejects public wish content containing a phone number", () => {
    const result = validateWish("希望这次能稳定发挥，联系我 13812345678");

    expect(result.ok).toBe(false);
    expect(result.message).toContain("手机号");
  });

  it("rejects nicknames longer than twelve Chinese characters", () => {
    const result = validateNickname("一只正在努力备考的小猫猫呀");

    expect(result.ok).toBe(false);
    expect(result.message).toContain("12 字");
  });

  it("accepts valid repayment and feed note text", () => {
    expect(validateRepayment("查分后回来还愿，谢谢这段时间的陪伴。").ok).toBe(
      true
    );
    expect(validateFeedNote("给锦鲤加一点粮，继续维护这个小工具。").ok).toBe(
      true
    );
  });
});
