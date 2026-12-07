// The Cloudflare Worker: /api/... goes to the quiz server, everything else is a file from public/.
import { api } from "./api.js";

// Makes the leaderboard tables if they're missing, so a fresh database works without setup.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, token_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS runs (player_id INTEGER NOT NULL REFERENCES players(id), quiz TEXT NOT NULL, day TEXT NOT NULL, state TEXT NOT NULL, score INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, PRIMARY KEY (player_id, quiz, day))`,
  `CREATE INDEX IF NOT EXISTS runs_board ON runs (quiz, day)`,
];
let ready = null;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      ready = ready || env.DB.batch(SCHEMA.map(q => env.DB.prepare(q)))
        .then(() => env.DB.prepare("ALTER TABLE runs ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0").run().catch(() => {})) // added later; fails harmlessly once it exists
        .catch(e => { ready = null; throw e; });
      try { await ready; } catch (e) { return new Response('{"error":"The leaderboard database isn\'t connected."}', { status: 500, headers: { "content-type": "application/json" } }); }
      return api(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
