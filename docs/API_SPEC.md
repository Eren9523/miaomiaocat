# API_SPEC — 接口规格

> 来源：`app/api/generate/route.ts`、`app/api/admin/session/route.ts`、`lib/deepseek.ts`、`lib/generation-result-schema.ts`、`types/index.ts`。

## 设计原则

- 前端不直接请求 DeepSeek；能力集中在服务端 route handler。
- 密钥只在服务端（环境变量），前端不暴露。
- 无 `DEEPSEEK_API_KEY` → 返回 mock；有 key → 请求 DeepSeek，失败可读错误 + fallback。
- 响应做结构校验（`generation-result-schema.ts`）。
- 为 Cloudflare 兼容：`/api/generate` 用 `export const runtime = "edge"`。

## POST `/api/generate`（作文定制）

> PRD 命名为 `/api/essay/customize`；本项目用 `/api/generate`，功能等价（保留现状，记录映射）。

请求体 `GenerationRequestPayload`：
```ts
{
  examType: "CET-4" | "CET-6";
  difficulty: "simple" | "complex";
  expressionStyle: "natural" | "advanced";
  questionType: "opinion"|"phenomenon"|"suggestion"|"experience"|"application";
  chineseIdea: string;
  lazyAnswers?: string[];
}
```
校验：字段类型校验 + `validateChineseIdea`（无中文想法且无 lazyAnswer → 400）。

响应 `GenerationApiResponse`：
```ts
{ id: string; provider: "deepseek" | "mock"; result: GenerationResult; createdAt: string }
```
`GenerationResult`（与 PRD 的 `EssayCustomizationResult` 字段名不同但等价）：
```ts
{
  diagnosis: { logicStyle; languageStyle; risk; recommendedTemplate };   // ≈ styleDiagnosis
  template: { opening[]; body[]; ending[] };                              // ≈ structureTemplate
  sentenceBank: { chinese; english; usage }[];                           // 个人句库
  replacementSentences: Record<QuestionType, string[]>;                  // ≈ openingOptions/按题型
  sampleEssay: { chineseOutline; englishEssay };                         // 范文
  memorizationVersion: { opening[]; body[]; ending[]; phrases[] };       // 背诵版
}
```
行为：`provider = hasKey ? "deepseek" : "mock"`；DeepSeek 失败 → `console.error` + `null` → 502 可读错误；成功后 `appPersistence.recordGeneration(...)`（当前 no-op）。`Cache-Control: no-store`。

DeepSeek 封装（`lib/deepseek.ts`）：OpenAI 兼容 `POST {BASE_URL}/chat/completions`，`response_format:{type:"json_object"}`，`max_tokens 2600`，`temperature 0.7`，`AbortSignal.timeout(35s)`。system prompt 要求**只输出 JSON**、字段匹配 `GenerationResult`、replacementSentences 含五类、**禁止结果保证/玄学/夸大承诺**。返回经 `parseGenerationResultJson` 校验/修复。

## `/api/admin/session`（后台会话）

- `GET`：查询当前会话；`POST`：口令登录成功后下发 **HttpOnly cookie**；`DELETE`：登出。
- 本地演示口令 `ADMIN_LOGIN_CODE=miaomiao-admin`，会话哈希用 `ADMIN_SESSION_SECRET`。
- 边界已就位：上线时把 route 实现换成 Cloudflare 账号鉴权即可，页面 UI 不必重写。

## 环境变量

```text
DEEPSEEK_API_KEY=            # 留空走 mock
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
# DEEPSEEK_TIMEOUT_MS=35000  # 可选
ADMIN_LOGIN_CODE=miaomiao-admin
ADMIN_SESSION_SECRET=
```
> 注：PRD 还提到 `DEEPSEEK_PRO_MODEL`、`NEXT_PUBLIC_APP_NAME`、`NEXT_PUBLIC_APP_ENV`，当前 `.env.example` 未含，可按需补。

## 待补接口（PRD 规划，尚未实现）

`/api/essay/polish`、`/api/essay/sentence-bank`、`/api/wishes`、`/api/feed`、`/api/repay`——当前许愿/还愿/投喂走前端 Zustand + mock，未落服务端；接 Cloudflare 时经 `lib/persistence.ts` 落地。
