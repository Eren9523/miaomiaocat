# INTERACTION_SPEC — 交互规格（以引擎现状为准）

> 来源：`src/engine/*`、`src/stores/*`、`src/components/pond/*`、`src/components/wish/WishLeafModal.tsx`。描述当前已实现的行为，作为打磨与对齐设计稿的基线。

## 锦鲤池（`/koi-pond`，PixiJS）

挂载：`KoiPondCanvas`（React 仅挂容器 `div`）→ `KoiPondEngine.create({container, onFeedRequest, onWishLeafClick})`。
- 高清屏：`resolution = min(devicePixelRatio, 2)`、`autoDensity`、`resizeTo: container`。
- 卸载：`engine.destroy()` 移除 ticker、销毁所有对象、`app.destroy({removeView})`、清空容器 → 防重复 canvas / 内存泄漏。
- 池边界：当前用**椭圆** `bounds{cx,cy,rx,ry}`（无 pond-mask.png 时的占位策略，符合 PRD）；`cx=0.5W, cy=0.53H, rx=0.39W, ry=0.37H`。

### 水面
- `pond-bg.png` 铺满 + `water-highlight.png` 高光层循环位移（`sin/cos` 位移 + alpha 呼吸）。
- 点击池面 → 生成 `Ripple`（扩散环，淡金+白双环，~1.15s）。

### 锦鲤（`Fish` ×8）
- 状态机：`wander`（随机巡游 + 摆尾 wobble）→ `seekFood`（朝最近鱼粮，提速 1.45×）→ `eating`（0.55~1.1s 后回 wander）。
- 避边：越界则 `nudgeTowardInside` 并 `clampToEllipse`，不出池。
- 朝向：按速度方向 `smoothAngle` 平滑旋转；尺寸/速度各异（8 组 scale/speed）。
- 感知半径：被动发现鱼粮 <220px；投喂广播 `seekFoodAt` <360px。

### 愿叶（`WishLeaf`）
- 数据来自 `useWishStore.wishes`，过滤掉 `private`，最多 20 片。
- 从入口上方生成 → 沿 `FlowField` 顺流漂流（轻微旋转/摆动/缩放呼吸）；漂到出口下方→回收到入口重新漂入（循环）。
- 点击愿叶 → `onWishLeafClick(wish)` → 打开 `WishLeafModal`。
- 还愿后 `status==="fulfilled"` → 换 `wish-leaf-fulfilled.png`（金红）。
- 命名固定 `WishLeaf`（非 MapleLeaf）。

### 活水口（`FlowField`）
- `inlet`（入口）= 池顶中部；`outlet`（出口）= 池底偏右。
- `getVelocity`：朝出口的方向分量 + 旋流 swirl + 时间扰动 → 表达"活水"。UI 可叠加极轻的白色流向线（设计稿有，代码可后续加）。

### 投喂（`FoodPellet` + `usePondStore`）
- 触发：点击池内 / 点「随手投喂」按钮 / 愿望卡「帮 Ta 喂一粒」。
- 每次生成 8~15 粒，扩散+下沉+淡出（6.5~9.5s 寿命），落点生成涟漪。
- 余额：`foodBalance` 初始 36；`consumeFood()` 每次 -1，≤0 时 `buyPromptOpen=true`（提示购买）。
- 连续投喂（长按，每 400ms 一次）：PRD 要求，store 已支持逐次 `requestFeedAt`，UI 长按逻辑可在打磨阶段确认。

### 愿望卡 `WishLeafModal`
展示：许愿者 ID、祈福内容、时间。操作：送一句祝福（`blessWish`）、帮 Ta 喂一粒（`requestFeedAt({reason:"blessing"})`）、放回水中（关闭，愿叶继续漂流）。

## 许愿（`/write-wish`）

textarea（限 200 字）+ 公开/仅自己可见 → `addWish(content, visibility)` 生成新愿叶（`status:"drifting"`）→ `entryNotice="愿叶已入池，正在漂流中。"` → 进入锦鲤池从入口漂入。

## 愿望墙（`/wish-wall`）+ 还愿（`/repay`）

- 愿望墙：tab（全部/最新/精选/已还愿）、卡片（ID/内容/祝福数/已还愿徽章）、写心愿入口。tab 为页面内自实现（无通用 Tabs 组件）。
- 还愿：选原愿 → 写还愿留言 →（可选添粮）→ `fulfillWish(id, content)` → `status:"fulfilled"`、愿叶变金红、归档到祈福牌墙。

## 作文定制（`/generate`）

五步流程：考试(CET4/6) → 难度(简单/复杂) → 风格(自然/高级) → 题型(观点/现象/建议/经历/应用文) → 中文想法输入(+常用表达) → 「交给猫猫分析」→ `POST /api/generate` → loading/error/retry → 结果页。详见 `API_SPEC.md`。

## 待打磨（对齐设计稿）

- 锦鲤池视觉换成新设计稿（不规则 brush 池 + 瀑布入口 + 荷叶），椭圆边界后续可接 `pond-mask.png`。
- 可视化的入口/出口流向线（极轻白色）。
- 长按连续投喂的 UI 手感确认。
