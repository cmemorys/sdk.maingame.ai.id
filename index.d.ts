// TypeScript declarations untuk Maingame SDK (window.Maingame).
// Game tidak memuat file ini saat runtime — cukup salin referensi type
// ini di project game untuk autocomplete, mis.:
//   /// <reference path="./maingame-sdk/index.d.ts" />
// Server maingame.ai.id meng-inject <script src="/sdk.js"> ke setiap
// game, jadi tidak ada import yang perlu dilakukan.

export interface MaingamePlayer {
  id: string;
  name: string;
}

export interface LeaderEntry {
  displayName: string;
  value: unknown;
}

export type StateValue = boolean | number | string | unknown[] | Record<string, unknown> | null;

export interface LeaderboardOptions {
  /** Default 50, maks 100 (dibatasi server). */
  limit?: number;
}

export interface MaingameState {
  /** State pemain ini untuk game ini, atau null bila signed-out. */
  get(): Promise<Record<string, StateValue> | null>;
  /**
   * Simpan satu field (harus terdaftar di state schema game).
   * Resolve false bila signed-out atau nilai ditolak schema. Tidak pernah throw.
   */
  set(field: string, value: StateValue): Promise<boolean>;
}

export interface MaingameAPI {
  readonly version: string;
  /** Slug game ini, dari meta injeksi server (fallback path /play/<slug>/). */
  readonly slug: string;
  /** Pemain yang login, atau null. Di-cache per page-load. */
  me(): Promise<MaingamePlayer | null>;
  /** Redirect ke Google sign-in; kembali ke `next` (default halaman ini). */
  signIn(next?: string): void;
  /** Logout sesi ini; membersihkan cache me(). */
  signOut(): Promise<boolean>;
  state: MaingameState;
  /**
   * Papan peringkat publik satu field leaderboard, terurut sesuai schema.
   * Null bila field bukan leaderboard field / error.
   */
  leaderboard(field: string, limit?: number | LeaderboardOptions): Promise<LeaderEntry[] | null>;
  /** Submit skor ke field leaderboard (alias semantik state.set). */
  submitScore(field: string, value: number | string | boolean): Promise<boolean>;
}

declare global {
  interface Window {
    Maingame?: MaingameAPI;
  }
}
