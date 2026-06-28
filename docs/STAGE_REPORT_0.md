# 阶段0 报告 — 项目盘点与保护

日期：2026-06-18

## 完成了什么

1. **全仓只读盘点**：确认技术栈、目录结构、10 条路由、两代代码并存、PixiJS 引擎完整度、DeepSeek 接口、Cloudflare 预留、素材清单、健康状况。
2. **确认"双端完全不一样"可行性**：基于实装 Next 16.2.9 文档确认——`proxy.ts`（Next16 中 middleware 的新名）+ `userAgent()` 判设备 → 服务端渲染 Desktop/Mobile 两套组件树，共用 URL + 数据/引擎层；Cloudflare 经 OpenNext 支持。确定为后续架构方向。
3. **修复 2 个会阻断 `next build` 的类型错误**（属"必要启动修复"，未改业务逻辑）。
4. **生成盘点文档**（未删除任何旧内容）。

## 改了哪些文件

| 文件 | 改动 |
| --- | --- |
| `src/components/pond/KoiPondCanvas.tsx` | `mountEngine` 改为接收 `host: HTMLElement` 参数，修复 hoisted 函数内 `container` 收窄丢失导致的类型错误 |
| `tests/generated-result.test.ts` | `createMemoryStorage` 实现为完整 `Storage`（补 `length/clear/key`，`setItem/removeItem` 返回 void），去掉不安全 `as Storage` |
| `docs/PROJECT_AUDIT.md` | 新增 |
| `docs/PROJECT_MEMORY.md` | 新增 |
| `docs/REUSABLE_ASSETS.md` | 新增 |
| `docs/DESIGN_SYSTEM.md` | 新增 |
| `docs/INTERACTION_SPEC.md` | 新增 |
| `docs/API_SPEC.md` | 新增 |
| `docs/DATA_MODEL.md` | 新增 |
| `docs/TASKS.md` | 新增 |
| `docs/STAGE_REPORT_0.md` | 新增（本文件） |
| `docs/CHANGELOG.md` | 追加阶段0 记录 |

## 如何运行

```powershell
npm.cmd run dev        # 本地开发，访问 http://localhost:3000
npm.cmd run lint       # ESLint
npx.cmd tsc --noEmit   # 类型检查
npm.cmd test           # vitest
npm.cmd run build      # 生产构建（next build --webpack）
```

## 如何验收

- `npm run lint` → ✅ 0 错误
- `npx tsc --noEmit` → ✅ 0 错误（修复前为 2 个）
- `npm test` → ✅ 16/16 通过
- 打开 `/` 与 `/koi-pond`：首页与锦鲤池动画正常、纯白背景、无重复 canvas。
- 查看 `docs/` 下 9 份文档内容准确、可读，且未删除旧文档（phase-1 / phase-2 / deployment / CHANGELOG 仍在）。

## 关键发现

- 项目实质已完成 PRD 阶段 1-8 及 11 大部分；不应重写，应"补文档 + 双端分离 + 视觉打磨"。
- 两处技术债已记录、本阶段未动：①品牌名「四六级作文喵庙妙~」vs「喵喵庙」；②两套愿望数据模型 `Wish` / `PondWish`。

## 下一阶段做什么

**阶段1：双端分离地基**（见 `TASKS.md`，需你批准后开始）：`proxy.ts` 设备检测 + `lib/device.ts` + 首页试点 Desktop/Mobile 拆分（对齐两套设计稿）+ 统一品牌名为「喵喵庙」。

> 等待指示：是否按 `TASKS.md` 的阶段1 方向开工，或先调整优先级（如先统一数据模型 / 先换锦鲤池新视觉）。
