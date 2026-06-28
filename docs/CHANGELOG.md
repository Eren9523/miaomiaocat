# Changelog

## 2026-06-18 — 锦鲤池：交互涟漪 + 投影 + 自然转向

- **交互式水波（高度场）**：新增 `src/engine/WaterRipples.ts`——CPU 高度场水波模拟（110×76 网格、双缓冲传播 + 阻尼），点击/投喂在落点注入扰动，水波会扩散、撞边、相互干涉；每帧把高度梯度写入位移贴图，作为第二道 `DisplacementFilter` 叠加到池面 → 触碰处水面真的被搅动。
- **锦鲤投影**：`Fish` 增加随动柔影（池底 shadowLayer），增强「泡在水里」的立体感。
- **修复转向僵硬（像木棍原地转）**：分析真鱼转向后，给身体加了「转向弯曲」——按"还需转的角度"把整条身体拱成 C 形、尾部朝外侧滞后，转角越大弯得越多，转直自动回正；锦鲤现在是"拐弯"而不是"旋转"。受惊（撞到同伴）时弯曲+摆尾更强。
- 验证：lint / typecheck / build 全绿；prod 预览 `/koi-pond` 正常初始化、ticker 持续运行多帧无报错（高度场每帧重传贴图稳定）。视觉效果请在本地实时查看，转向弯曲强度 / 涟漪位移强度可按需微调。

## 2026-06-18 — 锦鲤池水面 + 碰撞分离

- **水面折射 + 焦散**：新增 `src/engine/WaterSurface.ts`，程序生成可平铺的噪声位移图（`DisplacementFilter` 施加到池底背景，朝出口方向滚动 → 活水折射感）+ 焦散光纹（加色叠加、低透明度、随流向滚动 → 粼粼波光）。无需额外素材，卸载时清理。
- **锦鲤互相不再叠在一起**：`Fish` 增加 boids 分离力（按体长半径互斥），两条锦鲤靠太近会触发「惊扰」——加快转向 + 加大摆尾幅度/频率，扭头摆尾游开。
- **愿叶不再堆叠**：`WishLeaf` 增加轻微互斥，漂流时自动散开。
- 引擎在 update 中把锦鲤数组/愿叶数组传入各自的 update 做邻居判定。
- 验证：lint / typecheck / build 全绿；prod 预览 `/koi-pond` 正常初始化、无运行时报错。

## 2026-06-18 — 锦鲤池动画引擎升级（自然游动）

- **锦鲤身体真正会弯了**：`src/engine/Fish.ts` 渲染从「整张 Sprite + 拉伸/skew」改为 `MeshSimple` 形变网格（18 段脊柱）。每帧沿身体推一条正弦波（尾部摆幅最大、随速度变快变大），不再是「一张图在抖」。保留了既有的力导向转向（maxForce/drag/mass/flow），并在觅食/进食时加强摆动。
- **锦鲤朝向修正**：`koi-black-white` 素材是头朝上、`koi-gold` 是破损裁切。`KoiPondEngine` 在 init 时用 `RenderTexture` 烘焙：黑白锦鲤旋转成头朝右、用红白锦鲤 tint 烘出金色锦鲤，三种锦鲤都正确朝向游动方向（形变网格要求头朝右）。卸载时销毁烘焙纹理。
- 验证：lint / typecheck / build 全绿；本地 prod 预览 `/koi-pond` 正常初始化、无运行时报错（动画 canvas 导致截图工具超时，已改用 DOM/console 校验）。

## 2026-06-18 — 锦鲤池打磨（对齐设计稿）

- **修复锦鲤池从未渲染的核心 bug**：`src/engine/KoiPondEngine.ts` 误把 Pixi v8 `Assets.load([...])` 的返回当数组用（`textures[0]`/`textures.slice`），实际返回的是以 url 为键的 Record，导致 `init()` 抛错、`ready` 永不为真、页面卡在“锦鲤池正在铺水面…”。改为按 url 键取纹理后，锦鲤/愿叶/水面正常渲染。
- **重建 `/koi-pond` 页面视觉**（对齐设计稿）：去掉玻璃卡片网格与圆角卡壳，锦鲤池以不规则水彩笔触形态浮于纯白（`KoiPondCanvas` 改为 `aspect-[3/2]` 自由形态，去除卡片边框/阴影）。
- 新增锦鲤池专属极简头部（品牌「喵喵庙」+ logo + 锦鲤池/愿望墙导航 + 铃铛），不再复用通用 `MobileFrame`。
- `FishFoodPanel` 精简为设计稿样式的控制卡：鱼粮余额(克) + 投喂一次 + 消耗提示 + ⓘ长按可连续投喂；移除多余“选择祝福”块。
- `WishLeafModal` 重做为水彩愿叶卡（愿叶头像、祈福内容、时间、送一句祝福/帮Ta喂粮、善意提示）。
- 鱼粮默认余额改为 520；修复窄屏水平溢出（section 显式 `grid-cols-1`）。
- 验证：lint/typecheck 0 错误；`npm run build` 通过；本地 prod 预览实测 `/koi-pond` 正常渲染、无横向滚动。

## 2026-06-18 — 阶段0（项目盘点与保护）

- 全仓只读盘点；确认"电脑端/手机端完全不一样"在 Next 16（proxy + userAgent）+ Cloudflare/OpenNext 下可行，定为后续架构方向。
- 修复 2 个会阻断 `next build` 的类型错误：`src/components/pond/KoiPondCanvas.tsx`（mountEngine 传入 host 参数）、`tests/generated-result.test.ts`（createMemoryStorage 实现完整 Storage）。lint/typecheck 0 错误，test 16/16 通过。
- 新增文档：`PROJECT_AUDIT.md`、`PROJECT_MEMORY.md`、`REUSABLE_ASSETS.md`、`DESIGN_SYSTEM.md`、`INTERACTION_SPEC.md`、`API_SPEC.md`、`DATA_MODEL.md`、`TASKS.md`、`STAGE_REPORT_0.md`。未删除任何旧内容。

## 2026-06-18

- Removed full mobile App preview screenshots from desktop `/generate` and `/pond` interaction areas.
- Added pure watercolor courtyard assets: `pond-courtyard.png` and `koi-feeding-courtyard.png`.
- Added real clickable `WishLeafButton` overlays in the koi pond hero.
- Removed isolated single-character process icons from the home page.
- Updated shared card and form styles toward the desktop glass UI system.
- Added a desktop document workspace to the result page.
- Added compact table density mode to the admin page.
- Replaced the feed page payment placeholder with voluntary support registration copy.
- Added `lib/persistence.ts` as the Cloudflare persistence boundary.
