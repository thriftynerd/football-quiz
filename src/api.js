// The quiz server: /api/register, /api/ask, /api/answer, /api/timeout, /api/board.
// Called by src/worker.js for every /api/ request. Uses the D1 database bound as DB.
import { QUIZZES, firstDay, ANSWER_SECONDS, PENALTY_SECONDS, LIMITS, MISS, match, question, penQuestion, validSlot, popular, reveal, canPlay, score, finished } from "./_game.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (msg, status = 400) => json({ error: msg }, status);

async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function player(env, req) {
  const m = (req.headers.get("authorization") || "").match(/^Bearer ([a-f0-9]{64})$/);
  if (!m) return null;
  return await env.DB.prepare("SELECT id, name FROM players WHERE token_hash = ?").bind(await sha(m[1])).first();
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Everyone's day changes at midnight UK time (Wrexham time).
const ukToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const prevDay = k => { const [y, m, d] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10); };

async function register(env, body) {
  const name = String(body.name || "").trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{N} _.'-]{2,20}$/u.test(name)) return fail("Pick a name of 2 to 20 letters or numbers.");
  const taken = await env.DB.prepare("SELECT 1 FROM players WHERE name = ? COLLATE NOCASE").bind(name).first();
  if (taken) return fail("That name's taken. Try another.", 409);
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT INTO players (name, token_hash, created) VALUES (?, ?, ?)").bind(name, await sha(token), Date.now()).run();
  return json({ name, token });
}

// Practice seasons and replays of past days: graded by the server, never saved, no clock, no leaderboard.
// A replay asks for a real day's key and gets exactly that day's questions (pinned days included).
// Only days before today (UK) can be replayed, so nobody sees today's or a later day's questions early.
function practice(kind, body) {
  const { quiz, day: key, slot } = body;
  const replay = DAY.test(key || "") && key >= firstDay(quiz) && key < ukToday();
  if (!replay && !/^p[a-z0-9]{4,16}$/.test(key || "")) return fail(DAY.test(key || "") ? "That day isn't open for replays." : "Bad practice key.");
  const pq = body.pen ? penQuestion(quiz, key, slot) : null, own = pq ? { own: true } : {};
  const q = pq || question(quiz, key, slot);
  if (kind === "ask") return json({ p: q.p, left: body.pen ? PENALTY_SECONDS : ANSWER_SECONDS, ...own, ...reveal(q, [], false) });
  if (kind === "timeout") return json({ i: -1, ok: false, ...own, ...reveal(q, [], true) });
  const m = match(q, body.raw);
  if (m.err) return json({ err: m.err });
  if (body.pen && !pq && m.i === body.taken) return json({ err: "You already said that one." });
  return json({ i: m.i, ok: true, ...own, ...reveal(q, [m.i], true) });
}

async function play(kind, env, req, body) {
  const { quiz, day, slot, pen } = body;
  if (!QUIZZES[quiz] || !validSlot(quiz, slot || "", body.day)) return fail("Unknown quiz or question.");
  if (body.practice) return practice(kind, body);
  const now0 = ukToday();
  // Today, or any past day from the first one: a past day you haven't played becomes your run for that day
  // (it goes on that day's leaderboard). A day you've already played just hands back what stands.
  if (!DAY.test(day || "") || day < firstDay(quiz) || day > now0) return fail("That's not a quiz day. Reload the page.");
  const me = await player(env, req);
  if (!me) return fail("Pick a name to play today's quiz.", 401);

  const row = await env.DB.prepare("SELECT state FROM runs WHERE player_id = ? AND quiz = ? AND day = ?").bind(me.id, quiz, day).first();
  const st = row ? JSON.parse(row.state) : { s: {} };
  if (!canPlay(quiz, day, st, slot)) return fail("That question isn't open for you.", 409);
  const q = question(quiz, day, slot), now = Date.now();
  const s = st.s[slot] || (st.s[slot] = {});
  let out, dirty = false;
  const save = () => { dirty = true; };
  const ko = slot[0] === "K";
  const settled = () => !ko || !popular(q, s.i) || s.pw !== undefined;
  const over = (t, sec) => (now - t) / 1000 > sec + LIMITS.GRACE;

  if (!pen) {
    if (s.t === undefined) { s.t = now; save(); }
    if (s.i === undefined && over(s.t, ANSWER_SECONDS)) { s.i = -1; save(); }
    const left = Math.max(0, ANSWER_SECONDS - (now - s.t) / 1000);
    if (s.i !== undefined && kind !== "timeout") {
      // Already answered (a reload, or the clock ran out): hand back what stands.
      out = kind === "ask" ? { p: q.p, prev: s.i, w: !!s.w } : { late: s.i < 0, i: s.i, w: !!s.w };
      Object.assign(out, reveal(q, [s.i], s.i < 0 || settled()));
    } else if (kind === "ask") out = { p: q.p, left, ...reveal(q, [], false) };
    else if (kind === "timeout") {
      if (s.i === undefined) { s.i = -1; save(); }
      out = { i: s.i, ...reveal(q, [s.i], s.i < 0 || settled()) };
    } else {
      const m = match(q, body.raw);
      if (m.err) { if (m.err === MISS && !ko && !s.w) { s.w = 1; save(); } out = { err: m.err }; }
      else { s.i = m.i; save(); out = { i: m.i, w: !!s.w, ...reveal(q, [m.i], settled()) }; }
    }
  } else {
    if (!ko || s.i === undefined || s.i < 0 || !popular(q, s.i)) return fail("No penalties here.", 409);
    // The shootout's own question (pq), or the tie's question again on a quiz without a pens bank.
    const pq = penQuestion(quiz, day, slot), PQ = pq || q, own = pq ? { own: true } : {};
    const shown = extra => pq ? [...(s.pi !== undefined ? [s.pi] : []), ...extra] : [s.i, ...(s.pi !== undefined ? [s.pi] : []), ...extra];
    if (s.pt === undefined) { s.pt = now; save(); }
    if (s.pw === undefined && over(s.pt, PENALTY_SECONDS)) { s.pw = false; save(); }
    const left = Math.max(0, PENALTY_SECONDS - (now - s.pt) / 1000);
    if (s.pw !== undefined && kind !== "timeout") {
      out = kind === "ask" ? { p: PQ.p, prev: s.pw } : { late: !s.pw, ok: s.pw };
      Object.assign(out, own, reveal(PQ, shown([]), true));
    } else if (kind === "ask") out = { p: PQ.p, left, ...own, ...reveal(PQ, shown([]), false) };
    else if (kind === "timeout") {
      if (s.pw === undefined) { s.pw = false; save(); }
      out = { ok: s.pw, ...own, ...reveal(PQ, shown([]), true) };
    } else {
      const m = match(PQ, body.raw);
      if (m.err) out = { err: m.err };
      else if (!pq && m.i === s.i) out = { err: "You already said that one." };
      else { s.pw = true; s.pi = m.i; save(); out = { ok: true, ...own, ...reveal(PQ, shown([]), true) }; }
    }
  }
  if (dirty) {
    await env.DB.prepare(`INSERT INTO runs (player_id, quiz, day, state, score, finished, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (player_id, quiz, day) DO UPDATE SET state = excluded.state, score = excluded.score, finished = excluded.finished, updated = excluded.updated`)
      .bind(me.id, quiz, day, JSON.stringify(st), score(quiz, day, st), finished(quiz, day, st) ? 1 : 0, now).run();
  }
  return json(out);
}

// Lets a page check that the finished day it remembers is still on the server, with the same questions.
async function status(env, req, body) {
  const { quiz, day } = body;
  if (!QUIZZES[quiz] || !DAY.test(day || "") || day < firstDay(quiz)) return fail("Bad status request.");
  const me = await player(env, req);
  const row = me && await env.DB.prepare("SELECT 1 FROM runs WHERE player_id = ? AND quiz = ? AND day = ?").bind(me.id, quiz, day).first();
  return json({ run: !!row, first: question(quiz, day, "L0").p });
}

function range(period, day) {
  if (period === "day") return [day, day];
  if (period === "all") return ["0000-00-00", "9999-99-99"];
  const d = new Date(day + "T00:00:00Z");
  if (period === "month") return [day.slice(0, 8) + "01", day.slice(0, 8) + "31"];
  const back = (d.getUTCDay() + 6) % 7; // weeks start on Monday
  const mon = new Date(d.getTime() - back * 864e5), sun = new Date(mon.getTime() + 6 * 864e5);
  return [mon.toISOString().slice(0, 10), sun.toISOString().slice(0, 10)];
}
async function board(env, url, req) {
  const quiz = url.searchParams.get("quiz"), period = url.searchParams.get("period"), day = url.searchParams.get("day");
  if (!QUIZZES[quiz] || !["day", "week", "month", "all"].includes(period) || !DAY.test(day || "")) return fail("Bad leaderboard request.");
  const [from, to] = range(period, day);
  const { results } = await env.DB.prepare(`SELECT p.name AS name, SUM(r.score) AS score, COUNT(*) AS played FROM runs r JOIN players p ON p.id = r.player_id
    WHERE r.quiz = ? AND r.day BETWEEN ? AND ? AND r.hidden = 0 GROUP BY r.player_id ORDER BY score DESC, played ASC, p.name LIMIT 50`).bind(quiz, from, to).all();
  // The asking player's own day, so the page can offer to hide or show it.
  const me = await player(env, req);
  const mine = me && await env.DB.prepare("SELECT hidden FROM runs WHERE player_id = ? AND quiz = ? AND day = ?").bind(me.id, quiz, day).first();
  return json({ period, from, to, rows: results, mine: mine ? { hidden: !!mine.hidden } : null });
}

// Takes a player's own day off the leaderboards, or puts it back. The day still counts as played.
async function hide(env, req, body) {
  const { quiz, day } = body;
  if (!QUIZZES[quiz] || !DAY.test(day || "")) return fail("Bad request.");
  const me = await player(env, req);
  if (!me) return fail("Pick a name first.", 401);
  const r = await env.DB.prepare("UPDATE runs SET hidden = ? WHERE player_id = ? AND quiz = ? AND day = ?").bind(body.hide ? 1 : 0, me.id, quiz, day).run();
  if (!r.meta.changes) return fail("You haven't played that day.", 404);
  return json({ hidden: !!body.hide });
}

export async function api(request, env) {
  const route = new URL(request.url).pathname.replace(/^\/api\//, "");
  try {
    if (request.method === "GET" && route === "board") return await board(env, new URL(request.url), request);
    if (request.method !== "POST") return fail("Not found.", 404);
    const body = await request.json().catch(() => ({}));
    if (route === "register") return await register(env, body);
    if (route === "hide") return await hide(env, request, body);
    if (route === "status") return await status(env, request, body);
    if (["ask", "answer", "timeout"].includes(route)) return await play(route, env, request, body);
    return fail("Not found.", 404);
  } catch (e) {
    return fail("Something went wrong on our side. Try again.", 500);
  }
}
