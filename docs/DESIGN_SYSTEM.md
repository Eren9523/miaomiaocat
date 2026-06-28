# DESIGN_SYSTEM — 设计系统

> 来源：`app/globals.css`（Tailwind 4 + 自定义 CSS）。新页面/组件复用这些变量与类，保持视觉统一。

## 背景与基调

页面背景始终纯白 `--background: #ffffff`。`.app-shell` 也是纯白。主视觉只在不规则 brush 区域内出现。

## 色板（CSS 变量，`:root`）

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--background` | `#ffffff` | 页面背景（恒白） |
| `--foreground` | `#2d2a26` | 主文字 |
| `--card` / `--paper` | `#fffdf8` / `#fffaf2` | 卡片/纸面 |
| `--line` | `#eadbc5` | 描边/分隔 |
| `--amber` / `--amber-soft` | `#f59e0b` / `#f8d99b` | 主强调（淡金/琥珀） |
| `--red` | `#ef4444` | 还愿/警示点缀 |
| `--teal` | `#86c5b5` | 水色/青绿 |
| `--brown` / `--brown-deep` | `#6f4b32` / `#3f2b1f` | 文字/墨棕 |
| `--mint` / `--peach` | `#dff3ee` / `#ffe2cf` | 浅绿/柔橙底 |
| `--shadow-soft` | `0 18px 45px rgba(111,75,50,.12)` | 柔和阴影 |

低饱和、米/棕/金/绿/青灰/橙红——符合国风治愈基调。

## 字体

`body`：`"Microsoft YaHei","PingFang SC","Hiragino Sans GB","KaiTi",sans-serif`；`min-width:320px`；`html` 平滑滚动。选中态 `::selection` 淡金底。

## 关键类

| 类 | 作用 |
| --- | --- |
| `.brush-frame` | **不规则几何画笔蒙版**：`border-radius` 不规则 + `clip-path` 多边形 + drop-shadow。主视觉窗口用它 |
| `.paper-texture` | 宣纸肌理（多层 radial/linear/repeating 渐变） |
| `.ink-title` | 墨色标题（字距 + 白色高光描边） |
| `.glass-card` / `.liquid-glass` | 玻璃拟态卡片/容器（毛玻璃 + 内外高光） |
| `.liquid-nav-item` / `.liquid-choice` | 导航项/选择项（含 `.is-active` 态） |
| `.field-glass` | 表单输入玻璃底 |
| `.pond-surface` | 池面渐变底（水色 radial+linear） |
| `.wish-leaf` | 愿叶形状（不规则 radius + 橙金渐变） |
| `.prayer-plaque` | 中式木牌（木纹渐变 + 内框 + 顶部挂绳；`::before/::after`） |
| `.admin-table` | 后台表格密度样式 |
| `.phone-glass` | 手机预览外框阴影 |
| `.surface-card` / `.tap-surface` | 悬停/点按微交互（位移+阴影过渡） |

## 动画

| 名称 | 用途 |
| --- | --- |
| `page-rise`（`.motion-page`） | 进场上浮 |
| `float-soft`（+`-delayed`） | 元素轻微漂浮 |
| `swim-line` | 流向线轻摆 |
| `shimmer`（`.shimmer::after`） | 扫光 |
| `.bottom-safe` | 移动端底部安全区 padding（`md` 以上还原） |

`@media (prefers-reduced-motion: reduce)` 已全局降级动画/过渡——新动画也应受其约束。

## 响应式现状与双端方向

- 现状：`components/layout/MobileFrame.tsx` 是**响应式外壳**——`md:flex` 顶部导航 + `md:hidden` 底部 tab，本质一套页面自适应。
- 目标（阶段1）：改为**彻底分离双端**（Desktop/Mobile 两套组件树，按设备渲染），视觉分别对齐 `电脑端网页设定` / `手机端网页设定` 设计稿。设计系统变量与 brush/glass 类两端共用。
