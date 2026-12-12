# 喵喵庙

[打开喵喵庙](https://miaomiao.eren9523.fun) · [作文定制](https://miaomiao.eren9523.fun/generate) · [锦鲤池](https://miaomiao.eren9523.fun/koi-pond)

用中文梳理观点和例子，练习英语四六级作文。桌面和手机共用同一个网站。

## 当前范围

- 首页 `/`：桌面端水彩网页入口，手机端保留底部 App 式导航。
- 生成 `/generate`：五步生成流程，表单校验后调用 `/api/generate`。
- 结果 `/result/mock`：展示 mock 写作模板，支持复制全文和背诵版。
- 锦鲤池 `/koi-pond` 支持点水投喂、查看愿叶、许愿与还愿。`/pond` 自动跳转到新地址。
- 投喂 `/feed`：静态自愿投喂说明，不接真实支付。
- 后台 `/admin`：管理员登录后可见，会话由 `/api/admin/session` 设置 HttpOnly cookie。
- 接口 `/api/generate`：DeepSeek 预留生成接口，无 API key 时返回 mock 数据。
- 健康 `/api/health`：返回不含 Secret 的生成 Provider 就绪状态，供预览 smoke 使用。

## 技术栈

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Vitest

## 本地打开

在项目目录运行：

```powershell
npm.cmd ci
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
npm.cmd run verify:repo
npm.cmd run verify:assets
npm.cmd run build:cloudflare
npx.cmd wrangler deploy --dry-run
npm.cmd run smoke:deployment
npm.cmd run smoke:production
npm.cmd run verify:release
```

说明：`build` 脚本使用 `next build --webpack`，这是为了避开当前 Windows/OneDrive 中文路径下 Turbopack 构建偶发路径问题。`smoke:production` 会用随机本地端口启动构建后的 Next 生产服务器，执行默认零付费 smoke，再关闭服务并确认端口释放。`verify:release` 串行执行仓库边界、lint、TypeScript、测试、OpenNext 构建、生产 smoke 和 Wrangler dry-run；它不部署，也不发送有效生成请求。

## 部署建议

生产站点为 [喵喵庙](https://miaomiao.eren9523.fun)，使用 Cloudflare Workers 和 OpenNext。构建时设置 `NEXT_PUBLIC_SITE_URL=https://miaomiao.eren9523.fun`。部署步骤和运行时密钥见[部署手册](docs/deployment-cloudflare-deepseek.md)。

`.github/workflows/quality.yml` 会在 push、pull request 或手动触发时使用 Node.js 24 跑同一套 `verify:release`。工作流权限只有 `contents: read`，不会部署或读取生产 Secrets。

当前版本已经保留 DeepSeek 接口边界，但暂未接入真实支付、正式后台鉴权和持久数据库。后续接入这些能力时，建议保留现有目录分层：

- `app/`：路由页面。
- `components/`：按页面和 UI 基础组件拆分。
- `data/mock.ts`：静态演示数据，后续可替换为接口数据。
- `lib/`：格式化、校验、工具函数。
- `types/`：共享类型。
- `public/assets/cat-koi/`：水彩猫猫锦鲤素材。

## 重要接口边界

- `app/api/generate/route.ts`：后续 DeepSeek 定制作文的唯一入口。
- `app/api/health/route.ts`：非敏感运行时健康状态；mock 与有效 DeepSeek 配置均可就绪，非法配置返回 degraded/503。
- `app/api/admin/session/route.ts`：后台登录会话入口，当前使用 HttpOnly cookie。
- `open-next.config.ts`：OpenNext 适配器入口。
- `wrangler.jsonc`：Cloudflare Worker 入口、静态资源与 Node.js 兼容配置。
- `public/_headers`：长期缓存带内容哈希的 Next 静态资源。
- `public/.assetsignore`：本地保留创作源，只把当前 58 个运行时素材加入 Cloudflare 上传集。
- `scripts/verify-deploy-assets.mjs`：在 Cloudflare 构建前后校验运行时素材与最终静态部署清单。
- `scripts/smoke-deployment.mjs`：默认零付费预览门禁；只有显式 `--allow-paid-generation` 才允许向已配置 DeepSeek 的环境发送有效生成请求。
