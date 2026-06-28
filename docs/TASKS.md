# TASKS — 阶段计划与进度

> 把 PRD 的 12 阶段重映射到项目**真实进度**。状态：✅完成 / 🟡部分 / ⬜未开始。本项目远超 PRD 阶段规划假设，重点已从"搭建"转向"双端分离 + 视觉打磨 + 收口"。

## 进度总览

| PRD 阶段 | 内容 | 状态 | 说明 |
| --- | --- | --- | --- |
| 0 | 项目盘点与保护 | ✅ | 本阶段：文档生成 + 修 2 个类型错误 |
| 1 | 设计系统 + 页面骨架 | ✅ | `globals.css` 设计系统、`MobileFrame` 外壳、ui 组件、首页与全部路由占位齐全 |
| 2 | 作文定制静态流程 | ✅ | `/generate` 五步流程 + 结果页 + loading/error |
| 3 | DeepSeek API 适配层 | ✅ | `/api/generate` + `lib/deepseek.ts` + mock fallback + schema 校验 |
| 4 | 锦鲤池静态 UI | ✅ | 已被 PixiJS 版取代 |
| 5 | PixiJS 基础引擎 | ✅ | `KoiPondEngine`：水面/涟漪/自动销毁/高清屏 |
| 6 | 锦鲤自由游动 | ✅ | `Fish` ×8，wander/避边/旋转 |
| 7 | 投喂互动 | ✅ | `FoodPellet` + 余额 + 不足提示购买（长按手感待确认） |
| 8 | 愿叶漂流 | ✅ | `WishLeaf` + `FlowField` 入口/出口 + 点击弹窗 + 放回 |
| 9 | 愿望墙与还愿 | 🟡 | 页面与 store 已有；两套数据模型未统一、祈福牌墙待对齐设计稿 |
| 10 | 鱼粮购买与后端预留 | 🟡 | `/feed` 自愿支持 + `persistence.ts` 边界；D1/真实购买未接 |
| 11 | 后台管理 | ✅ | `/admin` + 会话边界 + mock 记录 |
| 12 | 视觉打磨与性能优化 | 🟡 | 进行中（双端分离、品牌统一、对齐新设计稿） |

## 当前阶段

**阶段0：项目盘点与保护**（本次）——见 `STAGE_REPORT_0.md`。

## 下一阶段（阶段1·建议：双端分离地基）

需另行批准后开始。目标：把响应式外壳改造为"彻底分离双端"。
1. 新建根级 `proxy.ts`：`userAgent()` 判设备 → cookie/header 标记 `viewport`（含手动切换覆盖）。
2. 新建 `lib/device.ts`：服务端读取标记，导出 `getDeviceType()`。
3. 每个路由 `page.tsx` 按设备渲染 `<DesktopXxx/>` / `<MobileXxx/>`；组件分目录（如 `components/desktop/*`、`components/mobile/*`），共用 `src/stores`、`src/engine`、`data`、设计系统。
4. 首页先行试点（对齐 `电脑端网页设定` / `手机端网页设定` 设计稿），跑通后再推广。
5. 顺带把品牌名统一为「喵喵庙」。
6. 验收：手机/桌面访问同一 URL 得到结构完全不同的页面；锦鲤池引擎在两端均正常；lint/typecheck/test/build 全绿。

## 后续阶段（排期建议）

- 统一两套愿望数据模型（以 `PondWish` 为基扩展，详见 `DATA_MODEL.md`）。
- 锦鲤池视觉换新设计稿（不规则 brush 池 + 瀑布入口），可接 `pond-mask.png`。
- Cloudflare：安装 OpenNext adapter、建 D1 migrations、`persistence.ts` 接真实 binding。
- 性能：帧率、素材加载、移动端适配收口。

## 通用验收标准（每阶段）

`npm run dev` 能跑；`npm run lint` / `npx tsc --noEmit` / `npm test` 全绿；尽量 `npm run build` 通过；无重复 canvas / 内存泄漏；page.tsx 不塞复杂逻辑；PixiJS 在 engine、API 在 route/lib；mock 可替换后端；DeepSeek key 不暴露；不删除已有内容；留下可查看/可回滚成果并更新 `CHANGELOG.md` + 阶段报告。
