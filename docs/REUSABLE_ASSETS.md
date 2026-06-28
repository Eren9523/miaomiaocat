# REUSABLE_ASSETS — 可复用资产清单

> 记录项目内素材（`public/assets/`）、外部参考素材（`Downloads/miaomiaocat/`）及可复用代码资产。标注用途、是否可用于 PixiJS、缺失项。

## 1. 项目内图片素材 `public/assets/`

### `cat-koi/`（场景插画 + 品牌，水彩，含白底/留白）
| 文件 | 用途 | 备注 |
| --- | --- | --- |
| `cat-avatar-logo.png` | Header logo（猫猫头像） | 圆形裁切使用 |
| `home-garden.png` | 首页庭院氛围 | |
| `writing-room.png` | 首页/作文页氛围 | `heroAssets.home/generate` |
| `result-scroll.png` | 结果页氛围 | `heroAssets.result` |
| `pond-hero.png` / `pond-courtyard.png` | 锦鲤池氛围 | `heroAssets.pond` |
| `koi-feeding-courtyard.png` | 投喂页氛围 | `heroAssets.feed` |
| `feed-koi.png` | 投喂相关 | |
| `admin-garden.png` | 后台氛围 | `heroAssets.admin` |
| `generate-start.png` | 作文流程起始 | |

> 用途映射见 `data/mock.ts` 的 `heroAssets`。这些是**静态氛围插画**，非透明精灵，不直接进 PixiJS。

### `koi-pond/`（PixiJS 锦鲤池运行时素材 + 参考图）
| 文件 | 用途 | PixiJS | 透明 |
| --- | --- | --- | --- |
| `pond-bg.png` | 池塘背景（铺满） | ✅ `KoiPondEngine` 加载 | 否 |
| `water-highlight.png` | 水面高光层（循环位移） | ✅ | 半透明 |
| `koi-red-white.png` | 红白锦鲤精灵 | ✅ `Fish` | ✅ |
| `koi-gold.png` | 金色锦鲤精灵 | ✅ `Fish` | ✅ |
| `koi-black-white.png` | 黑白锦鲤精灵 | ✅ `Fish` | ✅ |
| `wish-leaf.png` | 愿叶（漂流中） | ✅ `WishLeaf` | ✅ |
| `wish-leaf-fulfilled.png` | 愿叶（已还愿·金红） | ✅ `WishLeaf` | ✅ |
| `fish-food-pellets.png` | 鱼粮（参考；当前用 `Graphics` 画粒） | 参考 | ✅ |
| `wish-flow-reference.png` | 愿叶漂流流向参考图 | 参考 | — |
| `prayer-plaque-wall.png` | 祈福牌墙参考图 | 参考 | — |

**引擎实际加载的素材**（`src/engine/KoiPondEngine.ts` 的 `ASSETS`）：pond-bg、water-highlight、koi-red-white、koi-gold、koi-black-white、wish-leaf、wish-leaf-fulfilled。

## 2. 外部参考素材 `C:\Users\eren\Downloads\miaomiaocat\`（设计稿/原始素材，未入库）

| 子目录 | 内容 | 用途 |
| --- | --- | --- |
| `素材/` | 水彩元素图集（庭院石景/勺与鱼粮/水景/石头/枫叶等，多张） | 拆分精灵的原料；用户消息里附的 5 张即此类 |
| `电脑端网页设定/` | 10 张**桌面端**网页设计稿（顶部导航横向 Hero + 功能卡） | Desktop 端视觉目标 |
| `手机端网页设定/` | 10+ 张**手机端**网页设计稿（底部 tab、纵向 App 式、独立插画） | Mobile 端视觉目标 |
| `锦鲤池设定/` | 5 张锦鲤池设计稿（2026-06-18，不规则 brush 蒙版池 + 锦鲤/荷叶/愿叶/瀑布入口 + 左侧控制面板） | 锦鲤池视觉目标 |

> 用户口中的「网页素材文件夹」实际为 `miaomiaocat\素材`。导入入库时建议放到 `public/assets/references/`（PRD 推荐结构）并在此表登记。

## 3. 可复用代码资产（高价值，优先复用，勿重写）

### PixiJS 引擎 `src/engine/`
| 文件 | 角色 |
| --- | --- |
| `KoiPondEngine.ts` | 主引擎：init/destroy、资源加载、图层、ticker、点击涟漪+投喂、`setWishes`、`feedAt`、高清屏+resize |
| `Fish.ts` | 鱼：wander/seekFood/eating 状态机、避边、朝向旋转、摆尾 |
| `WishLeaf.ts` | 愿叶：沿 FlowField 漂流、出口回收到入口、点击回调、还愿换图 |
| `FlowField.ts` | 活水场：inlet/outlet + swirl 速度场 |
| `FoodPellet.ts` | 鱼粮：扩散/下沉/淡出/被吃（`Graphics` 绘制） |
| `Ripple.ts` | 涟漪：扩散环（`Graphics`） |
| `fishBehavior.ts` | 向量/几何工具：distance/lerp/randomRange/椭圆内判定/clamp/smoothAngle |

### 状态 `src/stores/`
- `usePondStore.ts`：`foodBalance`、`feedRequest`、`buyPromptOpen`、`consumeFood/addFood/requestFeedAt`。
- `useWishStore.ts`：`wishes`、`addWish/blessWish/fulfillWish`、`entryNotice`（含 20 条 mock 愿望）。

### 服务/库 `lib/`
- `deepseek.ts`（OpenAI 兼容封装）、`generation-result-schema.ts`（JSON 校验/修复）、`persistence.ts`（Cloudflare 持久化边界，mock+stub）、`validate.ts`/`format.ts`/`utils.ts`、`admin-session.ts`、`generated-result.ts`（localStorage 读写）。

### UI 组件 `components/ui/`
`Button` `Card` `Modal` `Badge` `Toast` `FormField` `SectionTitle`（无 Tabs，愿望墙的 tab 为页面内自实现）。

### 设计系统 `app/globals.css`
色板 CSS 变量、`.brush-frame`、`.glass-card`/`.liquid-glass`、`.wish-leaf`、`.prayer-plaque`、`.pond-surface`、动画（float-soft/swim-line/shimmer/page-rise）。详见 `DESIGN_SYSTEM.md`。

## 4. 缺失/待补

### 2026-06-25 Koi Pond Layered Plant Assets

The Pixi pond engine now has a `PlantLayer` / `PlantSprite` interface for transparent, independently animated pond plants.
Current implementation reuses the existing transparent decor files:

| Desired reusable asset | Current fallback |
| --- | --- |
| `lotus-leaf-01.png` | `public/assets/koi-pond/decor/lily-pad-a.png` |
| `lotus-leaf-02.png` | `public/assets/koi-pond/decor/lily-pad-b.png`, `lily-pad-c.png`, `lily-pad-small.png` |
| `lotus-flower-01.png` | `public/assets/koi-pond/decor/lotus-flower-a.png`, `lotus-flower-b.png` |
| `lotus-bud-01.png` | no dedicated fallback yet; use leaf/flower composition until a transparent bud asset is supplied |

Needed improvement: add clean transparent plant sprites with separated lotus leaves, flowers, and buds so `PlantLayer` can animate them without relying on the baked pond illustration.

- [ ] 无独立透明「猫猫立绘 PNG」精灵（仅头像 logo + 场景插画）；双端 Hero 若要单独放猫猫需从 `素材/` 拆图。
- [ ] 锦鲤池新设计稿（不规则 brush 池 + 瀑布入口）对应的 `pond-bg` 尚未替换为新视觉。
- [ ] 鱼粮目前为 `Graphics` 程序绘制，`fish-food-pellets.png` 未启用（可选升级）。
- [ ] 祈福牌墙为 CSS `.prayer-plaque`，`prayer-plaque-wall.png` 仅作参考未用。
- [ ] 外部 `miaomiaocat/` 素材尚未导入 `public/assets/references/`。
