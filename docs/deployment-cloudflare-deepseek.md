# 喵喵庙作文服务上线手册

发布源为 [Eren9523/miaomiaocat](https://github.com/Eren9523/miaomiaocat) 的 `main` 分支。Cloudflare Worker `cet-cat-koi` 使用自定义域名 [miaomiao.eren9523.fun](https://miaomiao.eren9523.fun)。运行时密钥在 Cloudflare 单独配置。

## 已接入的部署边界

- `open-next.config.ts`：OpenNext 配置入口。
- `wrangler.jsonc`：`.open-next/worker.js`、`.open-next/assets`、`nodejs_compat`、兼容日期和两个 Rate Limiting binding。
- `next.config.ts`：本地 Next 开发环境可读取 Cloudflare bindings。
- `app/api/generate/route.ts` 是作文生成入口。运行模式和 GPT 接口由 `lib/gpt.ts` 管理。
- `app/api/health/route.ts`：只暴露非敏感 Provider 就绪状态，供预览 smoke 与监控使用。
- `app/api/admin/session/route.ts`：管理员会话入口，使用 Node.js runtime。
- `public/_headers`：`/_next/static/*` 使用一年 immutable 缓存。
- `public/.assetsignore` 排除创作源视频、旧场景和重复素材。部署校验覆盖导航图标、两种尺寸的水彩插画、桌面 PNG 和移动 WebP 锦鲤。

生成目录 `.next/`、`.open-next/`、`.wrangler/`、`output/`、`test-results/`、Playwright 本地会话和 `.dev.vars*` 已加入 `.gitignore`。本地 QA 截图与渲染产物保留在工作区，但不会被 `git add .` 带入 GitHub。

## 本地验证命令

```powershell
npm.cmd ci
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run test
npm.cmd run build
npm.cmd run verify:repo
npm.cmd run verify:assets
npm.cmd run build:cloudflare
npx.cmd wrangler deploy --dry-run --outdir output\cloudflare-dry-run
npm.cmd run smoke:deployment
npm.cmd run smoke:production
npm.cmd run verify:release
```

可用脚本：

- `npm.cmd run build:cloudflare`：只生成 `.open-next` 包。
- `npm.cmd run verify:repo`：拒绝跟踪构建/浏览器/QA 产物、检查本地目录忽略规则，并阻止达到 GitHub 100 MiB 硬限制的单文件进入提交。
- `npm.cmd run verify:release`：串行执行仓库边界、lint、TypeScript、测试、OpenNext 构建、自动生产 smoke 与 Wrangler dry-run；不部署，也不发送有效生成请求。
- `npm.cmd run verify:assets`：确认源码引用的 59 个运行时素材存在且会被上传，并拒绝未引用创作素材混入部署清单。
- `npm.cmd run verify:assets:output`：复核生成后的 `.open-next/assets`；由 `build:cloudflare` 自动调用，当前清单为 115 个文件、15.94 MiB。
- `npm.cmd run smoke:deployment` 默认检查 10 个页面、响应头、素材大小、图标、robots、sitemap、健康接口、非法生成请求和未登录后台边界，不会调用模型。用 `SMOKE_BASE_URL` 或 `--base-url` 指向预览 URL。
- `npm.cmd run smoke:deployment` 同时要求旧 `/pond` 返回 HTTP 308 且 Location 指向 `/koi-pond`；内部运行时链接应直接使用 `/koi-pond`，不通过兼容跳转。
- `npm.cmd run smoke:production`：在随机回环端口启动已构建的 Next 生产服务器，运行默认 `smoke:deployment`，无论通过或失败都停止服务并验证端口释放；用于本地和 GitHub Linux CI 的真实 HTTP 门禁。
- `npm.cmd run smoke:deployment -- --generation` 只在健康接口报告 mock 模式时追加一次有效生成检查。
- `npm.cmd run smoke:deployment -- --allow-paid-generation`：显式允许一次真实生成请求，可能产生费用，只在用户批准并已配置预算保护后使用。
- `npm.cmd run preview:cloudflare`：生成后在本地 workerd 预览。
- `npm.cmd run upload:cloudflare`：上传新版本但不直接发布。
- `npm.cmd run deploy:cloudflare`：生成并部署到 Cloudflare。

Windows 下 OpenNext 官方标注为非完整支持。本机 `preview:cloudflare` 的 workerd 能监听端口但请求挂起，因此不能把它记为运行时通过；上线前必须在 Cloudflare 预览 URL 或 Linux/WSL 环境复验。Next 生产服务器的页面与 API 已单独通过，但它不是 Workers runtime 的替代证据。

锦鲤池的页面壳可以由 Next 正常预取；PixiJS 与水物理引擎只在实际进入池塘后加载。预览 URL 验收时应同时检查两条路径：直接冷开 `/koi-pond`，以及从 `/wish-wall` 点击进入。不要为了更快迭代给同名、非哈希的池景 WebP 手工设置一年 immutable 缓存，否则替换素材后可能继续命中旧图；带哈希的 `/_next/static/*` 继续使用长期 immutable 缓存。

全站共享头部与移动底栏使用 `prefetch={false}`，避免每个页面首屏自动下载 3–6 个低意图路由；页面内容中的主 CTA 继续保留默认预取。这个设置只延后路由数据，不会把 Next `<Link>` 退化为整页刷新。预览验收必须真实点击共享导航，确认客户端跳转、loading 状态和目标页交互仍正常。

首页采用同一优先级：只预取最主要的 `/generate` CTA；锦鲤、示例、愿望墙和移动底栏在点击时加载。不要为了减少请求把主生成 CTA 也关闭，也不要重新给全部首页卡片启用默认预取。

Wrangler dry-run 的 `Read ... files` 日志在 `.assetsignore` 过滤前调用，且包含目录，因此不能当作实际上传文件数。以 `verify:assets:output` 的结果为准；当前真正进入静态部署清单的是 115 个文件、15.94 MiB。创作源仍保留在 `public`，只有上传边界被收紧。

## GitHub + Workers Builds

仓库内置 `.github/workflows/quality.yml`，在 push、pull request 和手动触发时使用 Node.js 24 执行 `verify:release`。工作流只授予 `contents: read`，并关闭 checkout 凭据持久化；它用于质量门禁，不承担部署。

手动发布时，在已完成 Wrangler 登录的环境中设置下方站点变量，执行 `npm ci` 和 `npm run verify:release`，通过后使用 `npx wrangler deploy` 发布该次构建。可选的 Workers Builds 配置如下。

| 配置项 | 值 |
| --- | --- |
| Root directory | `.` |
| Production branch | `main`（或实际发布分支） |
| Build command | `npm run build:cloudflare` |
| Deploy command | `npx wrangler deploy` |
| Non-production deploy command | `npx wrangler versions upload` |

不要在 Deploy command 再执行一次 OpenNext build；Workers Builds 已在前一步生成 `.open-next`。非生产分支先使用预览版本，通过后再合并到生产分支。

## 正式域名构建变量

在 Workers Builds 的 **Build Variables and secrets** 中配置以下公开构建变量：

```text
NEXT_PUBLIC_SITE_URL=https://miaomiao.eren9523.fun
```

该公开变量用于构建 canonical、`og:url`、robots Host/Sitemap 与 sitemap URL。更换域名时同步更新 Wrangler 路由、构建环境和质量检查工作流，重新构建后部署。

## GPT 运行时配置

正式站的 `wrangler.jsonc` 设置 `ESSAY_PROVIDER=workers-ai` 并绑定 `ESSAY_AI`，通过 Workers AI 调用 `@cf/openai/gpt-oss-120b`。本机开发默认不连接远程 AI。如需切到 OpenAI 官方服务，通过 Wrangler 的隐藏输入框或 Cloudflare 控制台设置 Worker 的 Secret。

```powershell
npx.cmd wrangler secret put OPENAI_API_KEY
```

服务端发现密钥后优先向 `https://api.openai.com/v1/responses` 发送请求，模型为 `gpt-5.4-mini`，设置 `store: false`。不要把密钥放进 Git、公开构建变量或网页表单。移除该 Secret 可切回 Workers AI。运行中的请求只调用选中的模型一次。缺少绑定、响应被截断或结构不完整时会报错。

在 `/api/health` 核对 `generation.mode` 和 `model`。用 `/generate` 输入练习素材，提交后核对 `/result` 顶部的模型名及正文。结果仅保存在当前标签页，复制链接无法分享成文。`/result/mock` 始终只展示固定范文。

## 可选的 DeepSeek 运行时变量

Cloudflare Worker 的 Settings > Variables & Secrets 中配置：

```text
DEEPSEEK_API_KEY=<Secret>
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
DEEPSEEK_TIMEOUT_MS=35000
DEEPSEEK_MAX_TOKENS=2600
```

如需使用 DeepSeek，取消 `ESSAY_PROVIDER=workers-ai`，不配置 `OPENAI_API_KEY`，以 Secret 设置 `DEEPSEEK_API_KEY`。本地在未指定服务且两种密钥均为空时才进入示例模式。

官方 `api.deepseek.com` 当前只接受 `deepseek-v4-flash` 与 `deepseek-v4-pro`；本 demo 默认使用成本更低的 Flash。代码会在任何上游请求之前拒绝未知官方型号和非 HTTPS 官方地址，使 `/api/health` 返回 `degraded` / 503。只有显式改用其他兼容 Base URL 时才允许自定义模型名，以保留未来网关适配余量。不要继续使用已退役的 `deepseek-chat` 或 `deepseek-reasoner`。

当前 V4 请求显式设置 `thinking: { type: "disabled" }`、JSON 输出与非流式响应，并要求 `finish_reason === "stop"`。这是短、定界 JSON 模板任务的成本/延迟门禁；不要仅为了“更聪明”打开默认思考模式。若以后确需推理，应另设可观测、可限额的能力入口。配置约定见 DeepSeek 官方的[创建聊天补全](https://api-docs.deepseek.com/api/create-chat-completion)、[模型与计价](https://api-docs.deepseek.com/quick_start/pricing/?article_id=article_1779470751466_8)、[更新日志](https://api-docs.deepseek.com/updates/)、[思考模式](https://api-docs.deepseek.com/guides/thinking_mode)与[JSON 输出](https://api-docs.deepseek.com/guides/json_mode/)文档。

若未来静态生成阶段也需要这些变量，再把对应值加入 Workers Builds 的 Build Variables and secrets；当前生成接口在请求时执行，重点是运行时 Secrets。

## 管理员会话变量

公开发布前必须在运行时配置：

```text
ADMIN_LOGIN_CODE=<至少 12 字符，不要使用仓库里的演示口令>
ADMIN_SESSION_SECRET=<至少 32 字符的独立随机 Secret>
```

生产环境缺少或不满足上述长度时，登录接口会返回 503，不会回退到公开演示值。会话使用带签发时间的 HMAC-SHA256 cookie，8 小时后由服务端判定失效；登录/退出要求同源请求，登录限制为每个 IP 每分钟 5 次。

## 接口保护与安全响应头

- `/api/generate`：JSON 请求体上限 16 KiB，核心字段和懒人问答均有数量/字符上限；每个 IP 每分钟最多 6 次。
- `/api/generate`：响应带稳定错误码和 `X-Request-Id`；上游失败只记录错误类型、简短信息与 request ID，不记录密钥或完整输入。
- `/api/health` 返回 openai、workers-ai、mock、deepseek 或 misconfigured 及运行参数，不返回密钥。
- `/api/admin/session`：JSON 请求体上限 1 KiB；每个 IP 每分钟最多 5 次。
- 全站响应：CSP、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、Referrer Policy、Permissions Policy。
- Rate Limiting binding 低延迟但按 Cloudflare 位置近似执行；IP 是匿名 demo 的临时键，共享网络可能共用额度，不能当作用户级精确计费或审计。

生产 CSP 不包含 `'unsafe-eval'`。锦鲤池已导入 PixiJS 官方无 eval 兼容实现；预览验收时如果看到 CSP 或 Pixi 初始化错误，必须停在预览版本排查，不能直接放宽该策略。

## 首次发布验收顺序

1. 在非生产分支触发 Workers Builds，确认 Linux 构建成功并得到预览 URL。
2. 在预览 URL 检查 `/`、`/generate`、`/koi-pond` 和 `/admin`，确认无横向溢出、无控制台错误、锦鲤池只有 1 个 canvas。
3. 先保留空 DeepSeek key，运行 `npm.cmd run smoke:deployment -- --base-url <预览URL>`；默认 smoke 不发送有效生成请求。
4. 如需复核 mock 完整结构，运行 `npm.cmd run smoke:deployment -- --base-url <预览URL> --generation`；它在检测到真实 Provider 时会拒绝。
5. 需要实际验收时，使用网站表单或带 `--allow-paid-generation` 的检查命令发送一条请求，核对模型、返回结构、request ID 和用量。
6. 未配置管理员 Secrets 时，验证登录 POST 返回 503；配置后再检查正式管理员口令、8 小时 cookie 与错误口令限流。
7. 合并生产分支，发布到 `workers.dev` 临时地址并复验。
8. 最后绑定已购买域名并设置 `NEXT_PUBLIC_SITE_URL`，重新构建后检查 HTTPS、缓存头、移动端首屏和回滚入口。
9. 请求 `/manifest.webmanifest`，确认包含 192×192 与 512×512 PNG；确认首页引用 Apple Touch 图标且图标请求为 200。
10. 检查首页 canonical/`og:url`、`/robots.txt` 和 `/sitemap.xml` 均使用正式域名；sitemap 应只有 7 个公开页面，不得包含 `/admin`、`/api/`、`/result/mock` 或 `/pond`。

任何一步失败都停在预览版本，不把失败版本提升到生产。回滚优先使用 Cloudflare 的版本/部署回滚，再回退 Git 提交。

## 后续数据接入点

当前愿望、还愿与管理数据仍以 mock/本地状态为主。接 D1、KV、R2 或其他数据库时，保留现有类型并从这些边界替换：

- `lib/persistence.ts`
- `components/pond/PondPage.tsx`
- `components/admin/AdminPage.tsx`
- `app/api/generate/route.ts`
- `components/feed/FeedPage.tsx`

这轮只完成可上线 demo 的部署余量，不加入后续专注助手功能。
