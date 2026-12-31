# Maingame SDK

SDK untuk game yang berjalan di [maingame.ai.id](https://maingame.ai.id) —
akses identitas pemain (Google sign-in), simpan state per-pemain, dan
leaderboard, langsung dari kode game.

Server maingame.ai.id **meng-inject** SDK ini ke setiap game:

```html
<meta name="maingame-state-token" content="...">
<meta name="maingame-game-slug" content="<slug>">
<script src="/sdk.js"></script>
```

Jadi di game kamu tidak perlu memuat apa pun — cukup pakai global
`window.Maingame`:

```js
const player = await window.Maingame?.me(); // {id, name} | null

if (!player) {
  // tombol "Masuk" di game kamu:
  window.Maingame?.signIn(); // redirect Google sign-in, kembali ke game
}

const save = await Maingame.state.get();        // simpan pribadi pemain
await Maingame.state.set('level', 3);           // -> boolean

await Maingame.submitScore('score', 1200);      // game over -> skor ke leaderboard
const board = await Maingame.leaderboard('score', 10); // [{displayName, value}]
```

Semua API tidak pernah throw: signed-out/error selalu berujung
`null`/`false`, supaya game tetap bisa dimainkan tanpa login.

## API

| API | Hasil | Keterangan |
|---|---|---|
| `Maingame.me()` | `Promise<{id, name} \| null>` | Di-cache per page-load |
| `Maingame.signIn(next?)` | `void` (redirect) | Google sign-in; `next` default halaman sekarang |
| `Maingame.signOut()` | `Promise<boolean>` | Logout + bersihkan cache `me()` |
| `Maingame.state.get()` | `Promise<object \| null>` | `null` bila signed-out |
| `Maingame.state.set(field, value)` | `Promise<boolean>` | `false` bila signed-out/ditolak schema |
| `Maingame.submitScore(field, value)` | `Promise<boolean>` | Alias semantik `state.set` untuk skor |
| `Maingame.leaderboard(field, limit?)` | `Promise<LeaderEntry[] \| null>` | Publik; default 50, maks 100 |
| `Maingame.slug` | `string` | Slug game ini |

`field` harus terdaftar dulu di **state schema** game (dashboard admin →
panel skema state): tipe `integer|number|boolean|string|json`, bounds
per-tipe, dan flag `leaderboard` + `aggregation` (`latest`|`best`) +
`sort` (`desc`|`asc`) untuk papan peringkat. Field `json` hanya untuk
simpan pribadi dan tidak bisa menjadi leaderboard. Detail aturan ada di
[skill](#skill-untuk-ai-agent) dan `docs/deploy.md` repo maingame.ai.id.

## TypeScript

Salin `index.d.ts` ke project game untuk autocomplete & type-check
`window.Maingame` (tidak ada import/runtime):

```ts
/// <reference path="./maingame-sdk/index.d.ts" />
const player = await window.Maingame?.me();
```

## Deploy build baru (CLI)

Build game-mu lalu unggah versi baru dengan CLI resmi
([npm: `maingame`](https://www.npmjs.com/package/maingame)):

```bash
npx maingame auth                 # masuk sekali lewat browser (akun developer/admin)
npx maingame check dist           # periksa build lokal: sdk.js terbundle, field belum terdaftar, batas ukuran
npx maingame upload <slug> dist   # unggah versi baru — tidak menayangkan
```

Checker berjalan 100% lokal; upload memakai token sekali pakai yang
di-mint CLI sendiri langsung ke storage. Setelah `ready`, pratinjau dan
tayangkan dari dashboard seperti biasa. Panduan lengkap:
[maingame.ai.id/docs#cli](https://maingame.ai.id/docs#cli).

## Skill untuk AI agent

[`skills/maingame-sdk/SKILL.md`](skills/maingame-sdk/SKILL.md) berisi
instruksi integrasi end-to-end untuk AI agent (schema, auth, state,
leaderboard, checklist build & publish, guardrail). Install ke agent
favorit kamu, misalnya:

```bash
# salin folder skill ke direktori skills agent kamu, contoh OpenCode/Claude:
cp -R skills/maingame-sdk ~/.config/opencode/skills/maingame-sdk
```

Lalu minta agent: *"integrasikan game ini ke maingame.ai.id pakai skill
maingame-sdk"* — agent akan mengikuti alurnya.

## Struktur repo

```
sdk.js                  canonical SDK (vanilla JS, tanpa build step)
index.d.ts              types TypeScript
skills/maingame-sdk/    SKILL.md untuk AI agent
examples/               contoh game minimal
test/sdk.test.js        test (node --test)
scripts/                sinkronisasi ke embed backend maingame.ai.id
```

`sdk.js` di repo ini adalah sumber kebenaran. Ia disajikan server dari
embed `backend/internal/web/sdk.js` di repo maingame.ai.id — sinkronkan
setelah mengubah SDK:

```bash
./scripts/sync-to-backend.sh   # salin sdk.js ke backend
./scripts/check-sync.sh        # verifikasi tidak divergen (untuk CI)
npm test                       # node --test
```

## Lisensi

MIT — lihat [LICENSE](LICENSE). SDK ini sengaja publik: file yang
disajikan ke browser memang sudah bisa dilihat siapa saja; tidak ada
secret di client (session cookie HttpOnly, state token per page-load).
