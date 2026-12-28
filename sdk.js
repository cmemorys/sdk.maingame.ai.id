// Maingame SDK — window.Maingame
//
// Dicopy-embed verbatim ke backend maingame.ai.id
// (backend/internal/web/sdk.js, disajikan di GET /sdk.js). Server
// meng-inject script ini + meta bootstrap ke <head> setiap game di
// /play/<slug>/, jadi game TIDAK perlu memuat SDK sendiri:
//
//   const player = await window.Maingame?.me();        // {id, name} | null
//   await Maingame.state.set('best_score', 1200);       // -> boolean
//   const board = await Maingame.leaderboard('best_score', 10);
//
// Semua API tidak pernah throw: signed-out / error jaringan / ditolak
// server selalu berujung null atau false, supaya game tetap bisa dimainkan.
(function () {
  var pending = null;

  function metaContent(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el && el.content ? el.content : '';
  }

  function slugFromPath() {
    var m = /^\/play\/([^/]+)/.exec((window.location && window.location.pathname) || '');
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }

  var stateToken = metaContent('maingame-state-token');
  var gameSlug = metaContent('maingame-game-slug') || slugFromPath();

  function stateHeaders() {
    return {
      'Content-Type': 'application/json',
      'X-Maingame-State-Token': stateToken
    };
  }

  function fetchJSON(url, options) {
    return fetch(url, options)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  var Maingame = {
    version: '0.1.0',
    // Slug game ini (dari meta injeksi server, fallback path /play/<slug>/).
    slug: gameSlug,

    // Player yang sedang login: {id, name} atau null bila signed-out.
    // Hasil di-cache per page-load; panggil signOut() untuk membersihkan.
    me: function () {
      if (!pending) {
        pending = fetchJSON('/api/me', { credentials: 'include' })
          .then(function (d) { return d && d.player ? d.player : null; });
      }
      return pending;
    },

    // Redirect ke Google sign-in. Setelah login, pemain kembali ke `next`
    // (default: halaman game saat ini). Server hanya menerima path lokal.
    signIn: function (next) {
      var loc = window.location;
      var target = next || (loc.pathname + loc.search);
      loc.href = '/api/auth/google/start?next=' + encodeURIComponent(target);
    },

    // Logout sesi ini. Mengembalikan Promise<boolean>; cache me() dibersihkan.
    signOut: function () {
      pending = null;
      return fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
        .then(function (r) { return r.ok; })
        .catch(function () { return false; });
    },

    state: {
      // State tersimpan pemain ini untuk game ini (objek field->value),
      // atau null bila signed-out (tidak ada scoped token untuk page ini).
      get: function () {
        if (!stateToken) {
          return Promise.resolve(null);
        }
        return fetchJSON('/api/me/state', { credentials: 'include', headers: stateHeaders() })
          .then(function (d) { return d && d.state ? d.state : null; });
      },
      // Simpan satu field state (harus terdaftar di state schema game).
      // Resolve false (tidak pernah throw) bila signed-out atau server
      // menolak (field tidak dikenal / nilai di luar bounds schema).
      set: function (field, value) {
        if (!stateToken) {
          return Promise.resolve(false);
        }
        return fetch('/api/me/state', {
          method: 'POST',
          credentials: 'include',
          headers: stateHeaders(),
          body: JSON.stringify({ field: field, value: value })
        })
          .then(function (r) { return r.ok; })
          .catch(function () { return false; });
      }
    },

    // Papan peringkat publik untuk satu field leaderboard:
    // [{displayName, value}, ...] terurut sesuai sort schema
    // (default limit 50, maks 100). Null bila field bukan leaderboard
    // field, slug tidak diketahui, atau request gagal.
    // limit boleh angka atau {limit: n}.
    leaderboard: function (field, limit) {
      if (!gameSlug || !field) {
        return Promise.resolve(null);
      }
      var n = (limit && typeof limit === 'object') ? limit.limit : limit;
      var url = '/api/games/' + encodeURIComponent(gameSlug) +
        '/leaderboard/' + encodeURIComponent(field);
      if (n) {
        url += '?limit=' + encodeURIComponent(n);
      }
      return fetchJSON(url, { credentials: 'include' })
        .then(function (d) { return d && Array.isArray(d.entries) ? d.entries : null; });
    },

    // Submit skor ke field leaderboard. Alias semantik dari state.set:
    // agregasi (latest/best) dan bounds ditentukan schema game di server.
    submitScore: function (field, value) {
      return Maingame.state.set(field, value);
    }
  };

  window.Maingame = Maingame;
})();
