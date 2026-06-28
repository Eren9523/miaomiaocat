# Phase 1: Web Shell And API Boundary

## Goal

The project is a desktop-first website. Mobile browsers use a more app-like navigation and action layout, but the product is still a web app.

## Current User-Facing Routes

- `/` desktop-first home page with watercolor product atmosphere.
- `/generate` five-step writing template flow.
- `/result/mock` mock result page with copy actions.
- `/pond` wish and repayment pool.
- `/feed` voluntary feed explanation page.
- `/admin` admin area gated by a local demo login.

## Admin Gate

The current admin page uses a local demo passcode:

```text
miaomiao-admin
```

This is only for local MVP review. Before public production, replace it with a server-side Cloudflare session check.

## DeepSeek Boundary

The front end calls:

```text
POST /api/generate
```

The route validates the request, then:

- Uses DeepSeek when `DEEPSEEK_API_KEY` exists.
- Falls back to mock data when the key is absent.

Environment variables are documented in `.env.example`.

## Cloudflare Direction

Keep API keys on the server side. For Cloudflare deployment, use OpenNext for Cloudflare or Cloudflare Workers deployment flow, then bind these variables in Cloudflare:

- `DEEPSEEK_API_KEY`
- `DEEPSEEK_BASE_URL`
- `DEEPSEEK_MODEL`
- `ADMIN_SESSION_SECRET`

Future production work should move admin auth, generated result persistence, wish review, repayment review, and feed confirmation behind Cloudflare-backed server endpoints.
