# 四六级作文喵庙妙~

一个 Next.js App Router 静态 MVP。项目目标是桌面端优先的网站，手机浏览器会切换成更便捷的 App-like H5 操作体验；不是原生 App，也不依赖 App Store/小程序容器。

## 当前范围

- 首页 `/`：桌面端水彩网页入口，手机端保留底部 App 式导航。
- 生成 `/generate`：五步生成流程，表单校验后调用 `/api/generate`。
- 结果 `/result/mock`：展示 mock 写作模板，支持复制全文和背诵版。
- 锦鲤池 `/pond`：许愿、还愿、筛选、弹窗、本地临时新增。
- 投喂 `/feed`：静态自愿投喂说明，不接真实支付。
- 后台 `/admin`：管理员登录后可见，会话由 `/api/admin/session` 设置 HttpOnly cookie。
- 接口 `/api/generate`：DeepSeek 预留生成接口，无 API key 时返回 mock 数据。

## 技术栈

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Vitest

## 本地打开

在项目目录运行：

```powershell
cd "C:\Users\eren\OneDrive\文档\New project\cet-cat-koi"
npm.cmd install
npm.cmd run dev
```

然后手动打开：

```text
http://localhost:3000
```

如果端口被占用，可以改用：

```powershell
npm.cmd run dev -- --port 3001
```

## 质量检查

```powershell
npm.cmd run test
npm.cmd run lint
npm.cmd run build
```

说明：`build` 脚本使用 `next build --webpack`，这是为了避开当前 Windows/OneDrive 中文路径下 Turbopack 构建偶发路径问题。部署到 Vercel/GitHub 连接后可先保持这个脚本。

## 部署建议

上传到 GitHub 后，可以先用普通 Next.js 平台预览，也可以按 `docs/deployment-cloudflare-deepseek.md` 里的方向接 Cloudflare/OpenNext 和 DeepSeek。

当前版本已经保留 DeepSeek 接口边界，但暂未接入真实支付、正式后台鉴权和持久数据库。后续接入这些能力时，建议保留现有目录分层：

- `app/`：路由页面。
- `components/`：按页面和 UI 基础组件拆分。
- `data/mock.ts`：静态演示数据，后续可替换为接口数据。
- `lib/`：格式化、校验、工具函数。
- `types/`：共享类型。
- `public/assets/cat-koi/`：水彩猫猫锦鲤素材。

## 重要接口边界

- `app/api/generate/route.ts`：后续 DeepSeek 定制作文的唯一入口。
- `app/api/admin/session/route.ts`：后台登录会话入口，当前使用 HttpOnly cookie。
- `wrangler.jsonc`：Cloudflare Workers/OpenNext 部署骨架，正式部署前再安装相关 devDependencies。
