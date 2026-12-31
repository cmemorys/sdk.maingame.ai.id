---
name: maingame-sdk
description: Use when building, modifying, deploying, or debugging a browser game that runs at maingame.ai.id/play/<slug>, when adding login, saved state, or leaderboard features via the injected Maingame SDK, or when publishing a new game build with the maingame CLI (npx maingame auth/check/upload).
---

# Maingame SDK

Games on maingame.ai.id are static builds served at `/play/<slug>/`.
The server injects `<script src="/sdk.js"></script>` plus bootstrap meta
tags into the game's opening `<head>`. **Do not load, bundle, or copy
`sdk.js` into the game build** — reference it only through the global
`window.Maingame`. Always guard calls (`window.Maingame?.me()`): outside
the platform (local dev, preview of another origin) the global may be
absent, and every API resolves `null`/`false` instead of throwing when
signed out.

## 1. Before coding: define the state schema

State and leaderboard fields are **declared by the game owner in the
admin dashboard first** (game form → state schema panel on
`admin.maingame.ai.id`); `state.set` rejects undeclared fields and
out-of-bounds values. Schema rules (server-enforced):

- Types: `integer`, `number`, `boolean`, `string`, `json`.
- Numeric: `min`/`max`. String: `minLength`/`maxLength` (default cap 256).
  JSON: `maxBytes` (default 64 KiB). Trade-off example: `score` =
  `{type:"integer", min:0, leaderboard:true, aggregation:"best", sort:"desc"}`.
- `json` fields are personal-save only — they can **never** be
  leaderboard fields.
- Leaderboard fields: `aggregation` is `latest` (last write wins) or
  `best` (numeric only; keeps max for `sort:"desc"`, min for `sort:"asc"`).
  `sort` defaults to `desc`. Aggregation/sort on a non-leaderboard field
  is rejected.
- Tightening a schema later does not delete stored values (grandfathered:
  still readable/listed until overwritten).

If the field you need does not exist yet, tell the human to add it in the
dashboard — code alone cannot create it. Programmatically it takes a
**full account token** (dashboard → token akun panel; 90-day expiry,
revocable there) against `PUT /api/admin/games/{id}/state-schema` on the
admin host. The CLI's 30-day upload-scoped token from `maingame auth`
cannot do this — it only mints uploads.

## 2. Player identity & sign-in

```js
const player = await window.Maingame?.me(); // {id, name} | null
if (!player) {
  document.getElementById('login').onclick = () =>
    window.Maingame?.signIn(); // redirect ke Google sign-in, kembali ke halaman ini
}
```

Auth is Google sign-in only (server-side `/api/auth/google/start` →
callback; session cookie HttpOnly). `signIn(next?)` accepts a local path
only. `signOut()` → `Promise<boolean>` and clears the cached `me()`.
The SDK never exposes email or role — only `id` and display `name`.

## 3. Save per-player state

```js
const save = await Maingame.state.get();      // {field: value} | null (signed-out)
const ok = await Maingame.state.set('level', 3); // false = signed-out / schema menolak
```

Scope (game + player) comes from the per-page-load scoped token the
server injects — never send a slug or player id yourself. Preview
tokens can read but never write live state.

## 4. Leaderboard & submitting scores

Submit a score at game-over (only meaningful for signed-in players;
returns `false` otherwise — keep playing regardless):

```js
const saved = await Maingame.submitScore('score', finalScore); // === state.set('score', finalScore)
```

Read the public board (works signed-out; slug comes from the injected
`maingame-game-slug` meta):

```js
const entries = await Maingame.leaderboard('score', 10); // [{displayName, value}] | null
// null = field bukan leaderboard field / slug tak diketahui / request gagal
for (const [i, e] of (entries ?? []).entries())
  console.log(i + 1, e.displayName, e.value);
```

`limit` defaults to 50, max 100 (server caps). Only fields declared
`leaderboard:true` have a board; anything else is HTTP 404 → `null`.
Entries contain display names only, never emails.

## 5. Build & publish checklist

1. Build the game with asset base `/play/<slug>/` (all asset URLs must
   resolve under that prefix; the server rewrites/proxies them). Never
   bundle `sdk.js` — the server rejects builds that do, on every upload
   path.
2. Run the local checker before uploading anything:
   `npx maingame check <build-dir> --slug <slug>`. Fix every error it
   reports (bundled `sdk.js`; writes to fields not declared in the
   dashboard schema — declare them first, §1). Warnings are advisory.
   Without credentials or `--offline` the schema cross-check is skipped
   with an explicit warning; say so if you rely on it.
3. Upload with the CLI: `npx maingame auth` once (opens the browser;
   the human approves — this needs a developer/admin account, a player
   account cannot authorize), then `npx maingame upload <slug>
   <build-dir>`. The CLI checker-gates, mints a one-time upload token
   itself, uploads straight to storage, and polls until `ready` or
   `failed`. Never ask the human to paste a game key, account token, or
   CLI token into chat or commands — there is nothing for them to hand
   you. Uploading never publishes.
   Fallback for existing CI pipelines only: the per-game key flow
   (`X-Game-Key`, `scripts/import-game.sh` in the maingame.ai.id repo,
   or the async init → S3 POST → complete flow) still works.
4. A human previews then publishes the version from the admin dashboard.
5. Smoke test: sign in, play, `submitScore` a value, then check
   `GET https://maingame.ai.id/api/games/<slug>/leaderboard/<field>`
   reflects it.

## Guardrails

- Never log, store, or exfiltrate the `maingame-state-token` meta content
  or any cookie; the scoped token is per-page-load by design.
- Never assume signed-in: branch on `me()` / boolean results, and keep
  the game fully playable signed-out.
- Treat every write result as advisory: bounds/aggregation are enforced
  server-side; a `false` from `set`/`submitScore` means "not stored".
- Do not call `/api/me/state` or layout endpoints directly from game
  code — use `window.Maingame`; don't invent endpoints. The public
  leaderboard REST endpoint above is the only raw-HTTP exception, and
  the SDK already wraps it.
- Never solicit secrets: don't ask the human for a game key, account
  token, or CLI token in chat. `maingame auth` is a browser flow the
  human approves; the one-time upload token never leaves the CLI.
- If `maingame auth` cannot complete because the account is a player
  (not developer/admin), stop and tell the human an admin must upgrade
  their role — do not retry in a loop or fall back to handling keys for
  them.
- Full API reference & examples: this repo's `README.md` and
  `examples/`. Platform/ops details: `docs/deploy.md` in maingame.ai.id.
