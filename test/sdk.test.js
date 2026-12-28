// Test dependency-free (node --test). Memuat sdk.js di vm context dengan
// document/fetch palsu, lalu memeriksa kontrak window.Maingame.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'sdk.js'), 'utf8');

function loadSDK({ metas = {}, pathname = '/play/game-uji/', fetchImpl } = {}) {
  const calls = [];
  const location = { pathname, search: '', href: '' };
  const window = { location };
  const fetchStub = (url, opts) => {
    calls.push({ url, opts });
    return fetchImpl(url, opts);
  };
  const sandbox = {
    window,
    location,
    document: {
      querySelector(sel) {
        const m = /^meta\[name="([^"]+)"\]/.exec(sel);
        const name = m && m[1];
        return name && name in metas ? { content: metas[name] } : null;
      },
    },
    fetch: fetchStub,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    JSON,
    Array,
    Object,
  };
  vm.runInNewContext(source, sandbox, { filename: 'sdk.js' });
  return { Maingame: window.Maingame, calls, location };
}

const okJSON = (body) => () =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

test('me() returns player, null when signed out, and caches the request', async () => {
  const { Maingame, calls } = loadSDK({
    fetchImpl: okJSON({ player: { id: 'u1', name: 'Pemain Satu' } }),
  });
  assert.deepEqual(await Maingame.me(), { id: 'u1', name: 'Pemain Satu' });
  assert.deepEqual(await Maingame.me(), { id: 'u1', name: 'Pemain Satu' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/me');

  const anon = loadSDK({ fetchImpl: okJSON({ player: null }) });
  assert.equal(await anon.Maingame.me(), null);
});

test('state.get/set fail closed without a scoped token', async () => {
  const { Maingame, calls } = loadSDK({ fetchImpl: okJSON({ state: {} }) });
  assert.equal(await Maingame.state.get(), null);
  assert.equal(await Maingame.state.set('score', 10), false);
  assert.equal(calls.length, 0);
});

test('state.set sends field+value with the scoped token header', async () => {
  const { Maingame, calls } = loadSDK({
    metas: { 'maingame-state-token': 'tok123' },
    fetchImpl: okJSON({ field: 'score', value: 42 }),
  });
  assert.equal(await Maingame.state.set('score', 42), true);
  assert.equal(calls[0].url, '/api/me/state');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['X-Maingame-State-Token'], 'tok123');
  assert.deepEqual(JSON.parse(calls[0].opts.body), { field: 'score', value: 42 });
});

test('submitScore is state.set with score semantics', async () => {
  const { Maingame, calls } = loadSDK({
    metas: { 'maingame-state-token': 'tok123' },
    fetchImpl: () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }),
  });
  assert.equal(await Maingame.submitScore('score', 99), false);
  assert.equal(calls[0].url, '/api/me/state');
});

test('leaderboard() uses slug meta, supports limit, returns entries', async () => {
  const body = {
    slug: 'game-uji',
    field: 'score',
    entries: [
      { displayName: 'Pemain Dua', value: 90 },
      { displayName: 'Pemain Satu', value: 30 },
    ],
  };
  const { Maingame, calls } = loadSDK({
    metas: { 'maingame-game-slug': 'game-uji' },
    fetchImpl: okJSON(body),
  });
  assert.equal(Maingame.slug, 'game-uji');
  assert.deepEqual(await Maingame.leaderboard('score', 10), body.entries);
  assert.equal(calls[0].url, '/api/games/game-uji/leaderboard/score?limit=10');
});

test('leaderboard() falls back to slug from /play/<slug>/ path', async () => {
  const { Maingame, calls } = loadSDK({
    pathname: '/play/game-preview/preview/v1',
    fetchImpl: okJSON({ entries: [] }),
  });
  assert.equal(Maingame.slug, 'game-preview');
  assert.deepEqual(await Maingame.leaderboard('score'), []);
  assert.equal(calls[0].url, '/api/games/game-preview/leaderboard/score');
});

test('leaderboard() resolves null on HTTP error (non-leaderboard field)', async () => {
  const { Maingame } = loadSDK({
    metas: { 'maingame-game-slug': 'game-uji' },
    fetchImpl: () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }),
  });
  assert.equal(await Maingame.leaderboard('bukan-leaderboard'), null);
});

test('signIn() redirects to Google start with next=current path', () => {
  const { Maingame, location } = loadSDK({ fetchImpl: okJSON({}) });
  Maingame.signIn();
  assert.equal(
    location.href,
    '/api/auth/google/start?next=' + encodeURIComponent('/play/game-uji/')
  );
  Maingame.signIn('/play/game-uji/?dari=menu');
  assert.match(location.href, /next=%2Fplay%2Fgame-uji%2F%3Fdari%3Dmenu/);
});

test('signOut() POSTs logout and clears the me() cache', async () => {
  let meCalls = 0;
  const { Maingame, calls } = loadSDK({
    fetchImpl: (url) => {
      if (url === '/api/me') meCalls += 1;
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ player: { id: 'u1', name: 'A' } }),
      });
    },
  });
  await Maingame.me();
  assert.equal(await Maingame.signOut(), true);
  assert.equal(calls[1].url, '/api/auth/logout');
  assert.equal(calls[1].opts.method, 'POST');
  await Maingame.me();
  assert.equal(meCalls, 2, 'me() must refetch after signOut');
});
