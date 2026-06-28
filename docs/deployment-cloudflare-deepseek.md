# Cloudflare + DeepSeek 部署预留

本项目当前是可本地运行的 Next.js App Router MVP。页面和 API 已按后续部署到 Cloudflare Workers 的方向保留边界：页面继续走 `app/` 路由，生成能力集中在 `/api/generate`，管理员会话集中在 `/api/admin/session`。

## Cloudflare Workers 方向

`wrangler.jsonc` 已预留 OpenNext 输出目录：

- Worker 入口：`.open-next/worker.js`
- 静态资源：`.open-next/assets`
- 兼容能力：`nodejs_compat`

后续正式部署时再安装对应 adapter 和 CLI，避免当前静态 MVP 被额外依赖拖慢：

```powershell
npm.cmd install -D @opennextjs/cloudflare wrangler
```

建议后续脚本：

```json
{
  "preview:cloudflare": "opennextjs-cloudflare build && wrangler dev",
  "deploy:cloudflare": "opennextjs-cloudflare build && wrangler deploy"
}
```

如果后续 adapter 命令有变化，以 Cloudflare 官方 Next.js/OpenNext 文档为准更新脚本即可；现有 API 路由不需要重写成独立 Worker。

## DeepSeek 环境变量

本地和 Cloudflare 都使用同一组变量：

```text
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
```

`DEEPSEEK_API_KEY` 留空时，`/api/generate` 会返回 mock 结果，方便没有 key 时继续预览页面。

上线后把密钥写入 Cloudflare Secret，不要提交到 GitHub：

```powershell
wrangler secret put DEEPSEEK_API_KEY
```

## 管理员会话变量

```text
ADMIN_LOGIN_CODE=
ADMIN_SESSION_SECRET=
```

`ADMIN_LOGIN_CODE` 是后台登录口令，`ADMIN_SESSION_SECRET` 用于生成 HttpOnly 会话 cookie 的哈希值。正式上线前必须替换 `.env.example` 里的演示口令，并设置一个随机长 secret。

## 后续数据库接入点

当前后台和锦鲤池都用 `data/mock.ts`。接 Cloudflare D1 或其他数据库时，优先替换这些数据来源：

- 统一持久化端口：`lib/persistence.ts`
- 许愿和还愿：`components/pond/PondPage.tsx`
- 管理记录：`components/admin/AdminPage.tsx`
- 生成记录：`app/api/generate/route.ts`
- 投喂记录：`components/feed/FeedPage.tsx`

先保留现有类型定义：`types/index.ts`，这样前端组件不用大面积重写。正式接入 D1/KV/R2 时，优先在 `createCloudflarePersistence()` 里替换 mock/no-op 实现，再逐步让页面和 API 从该端口读取数据。
