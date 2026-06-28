import type { ValidationResult } from "@/types";

const phonePattern = /1[3-9]\d{9}/;
const idCardPattern = /\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]/;
const contactPattern =
  /(微信|vx|wechat|qq|邮箱|email|@|电话|手机号|联系我|加我)/i;

const ok: ValidationResult = { ok: true, message: "" };

function charLength(value: string) {
  return Array.from(value.trim()).length;
}

function fail(message: string): ValidationResult {
  return { ok: false, message };
}

function validatePrivacy(value: string): ValidationResult {
  if (phonePattern.test(value)) {
    return fail("请删除手机号后再提交，公开内容不适合包含联系方式。");
  }

  if (idCardPattern.test(value)) {
    return fail("请删除身份证号后再提交，公开内容不适合包含身份信息。");
  }

  if (contactPattern.test(value)) {
    return fail("请删除明显联系方式后再提交，保护好自己的隐私。");
  }

  return ok;
}

function validatePublicText(
  value: string,
  maxLength: number,
  emptyMessage: string
): ValidationResult {
  const length = charLength(value);

  if (length === 0) {
    return fail(emptyMessage);
  }

  if (length > maxLength) {
    return fail(`内容最多 ${maxLength} 字，稍微收一收会更适合公开展示。`);
  }

  return validatePrivacy(value);
}

export function validateChineseIdea(value: string): ValidationResult {
  const length = charLength(value);

  if (length < 20) {
    return fail("中文想法至少 20 字，猫猫需要多一点线索来分析。");
  }

  if (length > 800) {
    return fail("中文想法最多 800 字，先保留最核心的观点就好。");
  }

  return ok;
}

export function validateNickname(value: string): ValidationResult {
  if (charLength(value) > 12) {
    return fail("昵称最多 12 字，可以用一个轻松的匿名称呼。");
  }

  return validatePrivacy(value);
}

export function validateWish(value: string): ValidationResult {
  return validatePublicText(value, 100, "愿望内容不能为空。");
}

export function validateRepayment(value: string): ValidationResult {
  return validatePublicText(value, 200, "还愿内容不能为空。");
}

export function validateFeedNote(value: string): ValidationResult {
  if (charLength(value) === 0) {
    return ok;
  }

  return validatePublicText(value, 120, "投喂留言可以不填。");
}
