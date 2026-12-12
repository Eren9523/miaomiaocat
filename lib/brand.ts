const configuredAppName = process.env.NEXT_PUBLIC_APP_NAME?.trim();

export const APP_NAME = configuredAppName || "喵喵庙";
export const PRODUCT_NAME = `四六级作文 · ${APP_NAME}`;
export const APP_DESCRIPTION =
  "用中文想法生成更适合自己的四六级作文模板，在锦鲤池写下心愿。";
export const APP_LOGO_ALT = `${APP_NAME} logo`;
