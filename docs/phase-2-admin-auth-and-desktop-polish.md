# Phase 2: Admin Auth And Desktop Polish

## What Changed

- The app shell is still desktop-first, while mobile browsers keep the compact app-like bottom navigation.
- `/pond` and `/feed` now use desktop-friendly hero grids and content grids instead of simply stretching the mobile layout.
- `/admin` no longer stores the admin passcode or session in client-side code.
- `/generate` and `/pond` no longer use full mobile App preview screenshots as desktop UI. Pure watercolor assets are used as atmosphere only; all controls are code-native React UI.
- The home process cards no longer show isolated single-character icons. They now use numbered, meaningful step labels.
- The result page now has a desktop document-workspace layout with a sticky table of contents and copy actions.
- The admin page now has a density toggle: compact table mode for desktop review and card mode for mobile review.
- The feed page now presents a voluntary support registration flow instead of a fake payment placeholder.
- `lib/persistence.ts` defines the Cloudflare persistence boundary for wishes, repayments, feed records, and generated records. It currently falls back to mock/no-op behavior until D1/KV/R2 bindings are wired.

## Admin Session Boundary

The admin page now calls:

```text
GET /api/admin/session
POST /api/admin/session
DELETE /api/admin/session
```

The API route sets an HttpOnly cookie after a successful login. This is still an MVP gate, but the important boundary is now in place: future Cloudflare auth can replace the route implementation without rewriting the page UI.

Local demo defaults:

```text
ADMIN_LOGIN_CODE=miaomiao-admin
ADMIN_SESSION_SECRET=local-admin-session
```

For production, set both values in Cloudflare environment variables and replace the demo code with account-based auth.

## Next Polish Pass

- Wire `lib/persistence.ts` to real Cloudflare D1/KV/R2 bindings after the deployment adapter is installed.
- Add browser-level visual QA screenshots for desktop and mobile once the local preview environment is available.
- Replace the MVP support registration text with the final chosen support link or payment method before public launch.
