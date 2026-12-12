# API_SPEC — 接口规格

> 来源：`app/api/generate/route.ts`、`app/api/health/route.ts`、`app/api/admin/session/route.ts`、`lib/deepseek.ts`、`lib/generation-result-schema.ts`、`types/index.ts`。

## 设计原则

- 前端不直接请求 DeepSeek；能力集中在服务端 route handler。
- 密钥只在服务端（环境变量），前端不暴露。
- 无 `DEEPSEEK_API_KEY` → 返回 mock；有 key → 请求 DeepSeek。配置非法或上游失败时返回 502，不静默降级到 mock。
- 响应做结构校验（`generation-result-schema.ts`）。
- API route 使用 OpenNext 支持的 Node.js runtime。
- 每个 API 响应携带 `X-Request-Id`；错误体返回同一 `requestId`，便于排查且不记录密钥或完整用户输入。

## POST `/api/generate`（作文定制）

> PRD 命名为 `/api/essay/customize`；本项目用 `/api/generate`，功能等价（保留现状，记录映射）。

请求体 `GenerationRequestPayload`：
```ts
{
  examType: "CET-4" | "CET-6";
  difficulty: "simple" | "complex";
  expressionStyle: "natural" | "advanced";
  questionType: "opinion"|"phenomenon"|"chart"|"suggestion"|"experience"|"application";
  chineseIdea: string;
  userExpressions?: string; // 常用英文表达，最多 300 字符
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
  replacementSentences: Record<Exclude<QuestionType, "chart">, string[]> & { chart?: string[] };
  sampleEssay: { chineseOutline; englishEssay };                         // 范文
  memorizationVersion: { opening[]; body[]; ending[]; phrases[] };       // 背诵版
}
```
行为：`provider = hasKey ? "deepseek" : "mock"`；DeepSeek 配置非法、HTTP 失败、非完整终止或结构校验失败 → 502 `provider_unavailable`，不返回伪造结果；成功后 `appPersistence.recordGeneration(...)`（当前 no-op）。所有响应使用 `Cache-Control: no-store` 与 `X-Request-Id`。

错误响应统一为：

```ts
{ error: string; code: string; requestId: string }
```

稳定错误码包括 `rate_limited`、`body_too_large`、`invalid_json`、`invalid_payload`、`invalid_idea` 与 `provider_unavailable`。

DeepSeek 封装（`lib/deepseek.ts`）使用 OpenAI 兼容的 `POST {BASE_URL}/chat/completions`。默认模型为 `deepseek-v4-flash`，显式关闭 thinking 并请求 JSON object。服务端只接受 `finish_reason === "stop"` 的完整响应。生成流程先按题目完成范文，再提取首句替换、三段骨架、句库及背诵版。新提示词要求六类替换句，旧结果可以省略 `chart`。响应通过 `parseGenerationResultJson` 校验。

配置会 fail-closed：Base URL 只接受无凭据、无 query/hash 的 HTTP(S) 地址；官方 `api.deepseek.com` 必须使用 HTTPS，且模型仅允许当前官方 `deepseek-v4-flash` / `deepseek-v4-pro`，避免拼写错误延迟到首次付费请求才暴露。显式配置其他兼容端点时仍可使用符合安全字符规则的模型名，为未来网关或兼容 Provider 保留接口余量。超时限制为 5,000–120,000 ms，`max_tokens` 限制为 512–8,192。

DeepSeek V4 参数与型号依据：[创建聊天补全](https://api-docs.deepseek.com/api/create-chat-completion)、[模型与计价](https://api-docs.deepseek.com/quick_start/pricing/?article_id=article_1779470751466_8)、[思考模式](https://api-docs.deepseek.com/guides/thinking_mode) 与 [JSON 输出](https://api-docs.deepseek.com/guides/json_mode/)。

## GET `/api/health`（部署健康）

返回不含密钥和 Base URL 的运行时状态：

```ts
{
  schemaVersion: 1;
  status: "ok" | "degraded";
  requestId: string;
  generation: {
    configured: boolean;
    mode: "mock" | "deepseek" | "misconfigured";
    model: string;
    ready: boolean;
    timeoutMs: number;
    maxTokens: number;
  };
}
```

mock 或有效 DeepSeek 配置返回 200；已提供 key 但配置非法时返回 503。响应包含 `Cache-Control: no-store`、`X-Request-Id` 与 `X-Robots-Tag: noindex,nofollow`。

## `/api/admin/session`（后台会话）

- `GET`：查询当前会话；`POST`：口令登录成功后下发 **HttpOnly cookie**；`DELETE`：登出。
- 本地开发可使用演示口令；生产环境缺少至少 12 字符的 `ADMIN_LOGIN_CODE` 或至少 32 字符的独立 `ADMIN_SESSION_SECRET` 时 fail-closed，登录返回 503。
- 会话使用带签发时间的 HMAC-SHA256 HttpOnly cookie，服务端有效期 8 小时；登录与退出要求同源。

## 环境变量

```text
DEEPSEEK_API_KEY=            # 留空走 mock
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
# DEEPSEEK_TIMEOUT_MS=35000  # 可选
# DEEPSEEK_MAX_TOKENS=2600   # 可选
ADMIN_LOGIN_CODE=miaomiao-admin
ADMIN_SESSION_SECRET=
NEXT_PUBLIC_SITE_URL=        # 构建期正式 HTTPS origin；本地可留空
```
> 注：`NEXT_PUBLIC_APP_NAME` 已提供并默认使用“喵喵庙”。`NEXT_PUBLIC_SITE_URL` 是公开构建变量，不是 Secret；配置后用于 canonical、robots 与 sitemap，变更需要重新构建。PRD 还提到 `DEEPSEEK_PRO_MODEL`、`NEXT_PUBLIC_APP_ENV`，当前 `.env.example` 未含，可按需补。

## 待补接口（PRD 规划，尚未实现）

`/api/essay/polish`、`/api/essay/sentence-bank`、`/api/wishes`、`/api/feed`、`/api/repay`——当前许愿/还愿/投喂走前端 Zustand + mock，未落服务端；接 Cloudflare 时经 `lib/persistence.ts` 落地。
