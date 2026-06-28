# PROJECT_AUDIT — 项目现状盘点（阶段0）

> 生成时间：2026-06-18。本文件记录盘点当时的真实现状，仅描述、不评判，作为后续阶段的基线。

## 技术栈（已确认，沿用）

| 项 | 值 |
| --- | --- |
| 框架 | Next.js **16.2.9**（App Router）⚠️ 与旧版有破坏性差异，写码前查 `node_modules/next/dist/docs/` |
| 语言 | TypeScript 5（strict） |
| UI | React 19.2.4 + Tailwind CSS 4（`@tailwindcss/postcss`） |
| 动画引擎 | PixiJS 8.19 |
| 状态 | Zustand 5 |
| 测试 | Vitest 4 |
| 构建 | `next build --webpack`（dev 默认 turbopack，`next.config.ts` 配了 turbopack root） |
| 部署方向 | Cloudflare Workers（OpenNext，`wrangler.jsonc` 已预留，未安装 adapter） |

路径别名：`@/*` → `./*`（项目根）。因此根目录与 `src/` 目录都能用 `@/` 引用，例如 `@/lib/...`、`@/src/engine/...`。

## 健康状况

| 检查 | 结果 |
| --- | --- |
| `npm run lint` | ✅ 通过 |
| `npx tsc --noEmit` | ✅ 0 错误（阶段0 修复 2 处后） |
| `npm test`（vitest） | ✅ 16/16 通过 |
| `npm run build` | 未在本阶段强制运行（建议下阶段确认） |

阶段0 修复的 2 个会阻断 `next build` 的类型错误：
- `src/components/pond/KoiPondCanvas.tsx`：hoisted `mountEngine` 内 `container` 收窄丢失 → 改为传 `host: HTMLElement` 参数。
- `tests/generated-result.test.ts`：`createMemoryStorage` 补全为完整 `Storage`（`length/clear/key` + `setItem/removeItem` 返回 void）。

## 目录结构（业务代码，已忽略 node_modules）

```
app/                        # App Router 路由层（很薄，只挂载组件）
  layout.tsx manifest.ts loading.tsx not-found.tsx globals.css favicon.ico
  page.tsx                  # 首页 → <HomePage/>
  generate/page.tsx         # 作文五步流程 → <GenerateFlow/>
  result/mock/page.tsx      # 结果页 → <ResultPage/>
  pond/page.tsx             # redirect → /koi-pond
  koi-pond/page.tsx         # 锦鲤池 → <KoiPondPage/>（PixiJS）
  write-wish/page.tsx       # 许愿 → <WriteWishPage/>
  wish-wall/page.tsx        # 愿望墙 → <WishWallPage/>
  repay/page.tsx            # 还愿 → <RepayPage/>
  feed/page.tsx             # 投喂/自愿支持 → <FeedPage/>
  admin/page.tsx            # 后台 → <AdminPage/>
  api/generate/route.ts     # 作文生成（edge runtime）
  api/admin/session/route.ts# 后台会话（HttpOnly cookie）

components/                 # 第一代组件（根目录）
  layout/MobileFrame.tsx    # 响应式外壳（顶部导航 md:flex + 底部 tab md:hidden）
  home/ generate/ result/ admin/ feed/ pond/(PondPage.tsx)
  ui/ Button Card Modal Tabs(无) Badge Toast FormField SectionTitle

src/                        # 第二代（PRD 对齐）
  engine/                   # PixiJS 锦鲤池引擎（见 REUSABLE_ASSETS / INTERACTION_SPEC）
    KoiPondEngine.ts Fish.ts WishLeaf.ts FlowField.ts FoodPellet.ts Ripple.ts fishBehavior.ts
  stores/ usePondStore.ts useWishStore.ts
  components/ pond/(KoiPondCanvas FishFoodPanel KoiPondPage) wish/(WishLeafModal WriteWishPage WishWallPage RepayPage)

lib/                        # deepseek.ts persistence.ts validate.ts format.ts utils.ts
                            # generated-result.ts generation-result-schema.ts admin-session.ts
data/mock.ts                # 全部 mock 数据 + navItems + heroAssets
types/index.ts              # 第一代类型（Wish/Repayment/GenerationResult/...）
docs/                       # 现有：phase-1 / phase-2 / deployment / CHANGELOG（本阶段新增多份）
public/assets/              # cat-koi/（场景插画+logo） koi-pond/（PixiJS 素材+参考图）
tests/                      # vitest（5 文件 16 用例）
```

## 路由清单（用户可见）

| 路由 | 用途 | 数据来源 | 代际 |
| --- | --- | --- | --- |
| `/` | 首页世界观 | `data/mock.ts` | 一代 |
| `/generate` | 四六级作文五步定制 | `/api/generate` | 一代 |
| `/result/mock` | 作文结果展示 | localStorage + mock | 一代 |
| `/koi-pond` | 锦鲤池实时互动（PixiJS） | `useWishStore`/`usePondStore` | 二代 |
| `/pond` | 重定向到 `/koi-pond` | — | 兼容 |
| `/write-wish` | 许愿 | `useWishStore` | 二代 |
| `/wish-wall` | 愿望墙 | `useWishStore` | 二代 |
| `/repay` | 还愿 | `useWishStore` | 二代 |
| `/feed` | 投喂/自愿支持 | `data/mock.ts` | 一代 |
| `/admin` | 后台（口令门） | `/api/admin/session` + mock | 一代 |

## 两代代码并存（重要）

项目有两轮迭代留下的并存结构，**本阶段只记录、不合并**：

- **第一代**（Phase1-2）：根目录 `components/ lib/ data/ types/`，作文与社区页，用 `types/index.ts` 的 `Wish`。
- **第二代**（PRD 对齐）：`src/` 下的引擎/store/组件，锦鲤池与许愿页，用 `src/stores/useWishStore.ts` 的 `PondWish`。

→ 两套愿望数据模型并存，详见 `DATA_MODEL.md`。后续阶段统一，不在阶段0 动。

## 与 PRD 的命名差异（保留现状 + 映射，不改名）

| PRD 设想 | 项目现状 |
| --- | --- |
| 产品名「喵喵庙」 | 代码 metadata「四六级作文喵庙妙~」（设计稿是「喵喵庙」，待统一） |
| `/essay-custom` | `/generate` |
| `/api/essay/customize` | `/api/generate` |
| `/food-shop`（鱼粮购买） | `/feed`（自愿支持/投喂说明） |
| `EssayCustomizationResult` | `GenerationResult`（结构等价，字段名不同） |
| `src/lib/deepseek/{client,prompts,schemas}` | `lib/deepseek.ts` + `lib/generation-result-schema.ts`（功能等价） |

## 已实现 vs PRD 阶段映射（详见 TASKS.md）

阶段1（设计系统/骨架）、阶段2（作文静态流程）、阶段3（DeepSeek 适配层）、阶段5-8（PixiJS 引擎/鱼群/投喂/愿叶漂流）**实质已完成**；阶段9-11（愿望墙/还愿/后台）大部分完成；阶段12（打磨）+ 双端分离为后续重点。
