# DATA_MODEL — 数据模型

> 来源：`types/index.ts`、`src/stores/useWishStore.ts`、`src/stores/usePondStore.ts`、`lib/persistence.ts`。

## ⚠️ 关键现状：两套愿望模型并存

| | `types/index.ts` 的 `Wish`（第一代） | `src/stores/useWishStore.ts` 的 `PondWish`（第二代） |
| --- | --- | --- |
| 用于 | `/wish-wall`(一代视角)、`/admin`、mock | 锦鲤池 `/koi-pond`、`/write-wish`、`/wish-wall`(二代)、`/repay` |
| 身份 | `nickname` + `examType` | `userId` |
| 状态 | `status: "wishing"|"repaid"` + `auditStatus` | `status: "drifting"|"fulfilled"` |
| 可见性 | 无 | `visibility: "public"|"private"` |
| 计数 | `likes` | `blessingCount` |
| 还愿 | 独立 `Repayment` 表 | 内嵌 `repaymentContent` |

PRD 设想的统一 `Wish`（`status: draft|drifting|picked|blessed|fulfilled|archived`、`leafColor`、`x/y`、`blessingCount`、`feedCount`）目前**两者都不完全匹配**。
→ **统一方案放到后续阶段**（建议以 `PondWish` 为基础向 PRD 字段扩展，`Wish` 作为愿望墙/后台视图映射）。阶段0 不动。

## 现有类型（`types/index.ts`）

`ExamType` `Difficulty` `ExpressionStyle` `QuestionType` `AuditStatus(pending|approved|hidden|deleted)` `WishStatus(wishing|repaid)` `FeedStatus(pending|confirmed|invalid)`；`GenerationResult` / `GenerationRequestPayload` / `GenerationApiResponse`（见 `API_SPEC.md`）；`Wish` `Repayment` `AdminGenerationRecord` `FeedRecord` `FeedOption` `ValidationResult`。

## 持久化边界（`lib/persistence.ts`）

`AppPersistence` 接口：`listWishes / listRepayments / listFeedRecords / recordGeneration`。
`createMockPersistence()`（读 `data/mock.ts`，写为 no-op）/ `createCloudflarePersistence(bindings?)`（当前回退到 mock）。`appPersistence` 为默认导出实例。
→ 接 D1/KV/R2 时优先替换 `createCloudflarePersistence` 实现，页面/接口不必大改。

## 建议 D1 表（PRD，尚未创建）

`wishes` `repayments` `feed_logs` `fish_food_balances` `fish_food_orders` `essay_template_records` `sentence_bank_items` `admin_actions`。

## 建议 KV / R2

- KV：`feature_flags` `daily_blessing_cache` `rate_limit_light_cache`。
- R2：`generated_images` `mascot_assets` `pond_assets` `user_export_files`。

> migrations 与真实 binding 在 Cloudflare 接入阶段创建；本阶段仅记录设计。
