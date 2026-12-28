# maingame.ai.id SDK — design (2026-12-29)

## Intent
Game yang di-host di `maingame.ai.id/play/<slug>/` butuh: identitas pemain
(auth), simpan state per-pemain (schema-bounded), papan peringkat, dan
submit skor. Server sudah meng-inject `<script src="/sdk.js">` + scoped
state token ke setiap game; SDK lama (`backend/internal/web/sdk.js`) baru
punya `me()` dan `state.get/set`. SDK ini melengkapi leaderboard +
signIn/signOut dan menjadi paket yang bisa dipakai developer & AI agent
eksternal.

## Keputusan
- **Repo standalone, publik (open-source).** `sdk.js` memang sudah publik
  di `/sdk.js` — tidak ada secret di dalamnya (session cookie HttpOnly,
  state token di-mint per page-load oleh server). Publik memudahkan
  developer/agent eksternal menemukan skill integrasi. Lisensi MIT.
- **Canonical di repo ini, disync ke embed backend.** `sdk.js` di sini
  adalah sumber kebenaran; `scripts/sync-to-backend.sh` menyalin ke
  `maingame.ai.id/backend/internal/web/sdk.js` (di-embed Go) dan
  `scripts/check-sync.sh` memverifikasi tidak divergen.
- **Vanilla JS, tanpa build step.** Game adalah static build apa adanya;
  server meng-inject SDK. Types TS disediakan sebagai `.d.ts` terpisah.
- **API tidak pernah throw** (konsisten dengan SDK lama): `me()` →
  `Player|null`, `state.set`/`submitScore` → `boolean`,
  `leaderboard()` → `LeaderEntry[]|null`.

## API
| API | Endpoint | Catatan |
|---|---|---|
| `Maingame.me()` | `GET /api/me` | di-cache per page-load; `null` bila belum login |
| `Maingame.signIn(next?)` | redirect `GET /api/auth/google/start?next=` | default: path sekarang |
| `Maingame.signOut()` | `POST /api/auth/logout` | membersihkan cache `me()` |
| `Maingame.state.get()` | `GET /api/me/state` | `null` bila signed-out/tanpa token |
| `Maingame.state.set(field, value)` | `POST /api/me/state` | `false` bila signed-out/ditolak schema |
| `Maingame.leaderboard(field, limit?)` | `GET /api/games/{slug}/leaderboard/{field}` | slug dari meta `maingame-game-slug`, fallback parse `/play/<slug>/`; `null` bila field bukan leaderboard field / error |
| `Maingame.submitScore(field, value)` | sama dengan `state.set` | nama semantik untuk leaderboard field |
| `Maingame.slug` | — | slug game dari meta/URL |

## Perubahan backend maingame.ai.id
- `play.go`: inject juga `<meta name="maingame-game-slug" content="...">`
  di samping state-token meta (leaderboard endpoint publik butuh slug;
  token hanya berisi game ID).
- `sdk.js` embed diganti salinan canonical repo ini.

## Skill untuk AI agent
`skills/maingame-sdk/SKILL.md`: frontmatter standar agent skills,
alur integrasi end-to-end (schema di dashboard → panggil SDK → upload
build pakai game key → publish manual), guardrail (jangan kirim email,
jangan log token, `json` tidak bisa leaderboard, bounds divalidasi
server-side).

## Non-goals
- npm build/bundler, framework wrapper (React/Vue), server-side SDK.
- API keys/endpoints selain yang sudah ada di backend.
- Mengubah skema DB atau aturan schema/leaderboard yang ada.
