// Game rules shared by every quiz. The server is the referee: it picks the day's
// questions, checks answers, keeps time, and works out each score.
import * as BANKS from "./_banks.js";

// SETTINGS: seconds to answer. The quiz pages use whatever the server says.
export const ANSWER_SECONDS = 45;
export const PENALTY_SECONDS = 15; // a shootout asks its own short question, so a little longer to read it
const GRACE = 3; // extra seconds allowed for slow connections

// seed: the word each page used to pick the day's questions (kept so sets don't change).
// pos: points to league position. ko: positions that reach the knockouts.
// koCount: number of knockout ties. autoUp: positions that skip the knockouts but count as a full run.
// League questions per day: 10 before 7 Dec 2026, then 6 (practice seasons too).
const SHORT_FROM = { deeprun: "2026-12-07", climb: "2026-12-07", nilsatis: "2026-12-07", bluemoon: "2026-12-07", dosacero: "2026-12-07", prem: "2026-12-07" };
export const leagueN = (quiz, key) => SHORT_FROM[quiz] && (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key >= SHORT_FROM[quiz]) ? 6 : 10;
// League position for a points total; 6-question seasons scale points up to the 10-question table (x10/6), as the pages do.
export const position = (quiz, key, p) => QUIZZES[quiz].pos(leagueN(quiz, key) === 6 ? Math.round(p * 10 / 6) : p);
export const QUIZZES = {
  deeprun: { seed: "set", koCount: 4, pos: p => p>=27?1:p>=24?2:p>=22?3:p>=20?4:p>=17?6:p>=14?9:p>=11?12:p>=8?15:p>=5?18:20, ko: x => x <= 4 },
  climb: { seed: "climb", koCount: 3, pos: p => p>=27?1:p>=25?2:p>=24?3:p>=23?4:p>=22?5:p>=20?6:p>=19?7:p>=17?9:p>=15?12:p>=13?15:p>=11?18:p>=9?20:p>=6?22:24, ko: x => x >= 3 && x <= 6, autoUp: x => x <= 2 },
  nilsatis: { seed: "everton", koCount: 3, pos: p => p>=27?1:p>=25?2:p>=24?3:p>=23?4:p>=22?5:p>=21?6:p>=20?7:p>=19?8:p>=17?10:p>=15?12:p>=13?14:p>=11?16:p>=9?17:p>=6?18:20, ko: x => x <= 7 },
  bluemoon: { seed: "bluemoon", koCount: 3, pos: p => p>=27?1:p>=25?2:p>=22?3:p>=20?4:p>=18?5:p>=16?7:p>=14?9:p>=12?11:p>=10?14:p>=8?16:p>=5?18:20, ko: x => x <= 4 },
  dosacero: { seed: "dosacero", koCount: 4, pos: p => p>=25?1:p>=22?2:p>=19?3:p>=16?4:p>=11?5:6, ko: x => x <= 3 },
  prem: { seed: "prem", koCount: 3, pos: p => p>=27?1:p>=25?2:p>=22?3:p>=20?4:p>=18?5:p>=16?7:p>=14?9:p>=12?11:p>=10?14:p>=8?16:p>=5?18:20, ko: x => x <= 4 },
};
// A quiz's first day (UK date). Quizzes added later start later: no days, replays or leaderboards before it.
const START = { prem: "2026-12-14" };
export const firstDay = quiz => START[quiz] || "2026-12-07";

const norm = s => { s = String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); return s.replace(/^(the|fc|afc) /, ""); };
const prep = list => list.map(q => ({ p: q.p, items: q.a.split(",").map(e => { const parts = e.split("/"); const al = [...parts]; if (q.s) parts.forEach(x => x.includes(" ") && al.push(x.split(" ").pop())); return { d: parts[0], k: [...new Set(al.map(norm))] }; }) }));
const PREPPED = {};
for (const id in QUIZZES) PREPPED[id] = { league: prep(BANKS[id].league), ko: prep(BANKS[id].ko), pens: prep(BANKS[id].pens || []) };

const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
const SAME = "That could be more than one answer. Be more specific.";
export const MISS = "Not on our list. Try another.";
export function match(q, raw) {
  const x = norm(raw); if (!x) return { err: "Type an answer first." };
  const ex = q.items.map((it, i) => it.k.includes(x) ? i : -1).filter(i => i >= 0);
  if (ex.length === 1) return { i: ex[0] }; if (ex.length > 1) return { err: SAME };
  let best = 9, hits = new Set();
  q.items.forEach((it, i) => it.k.forEach(k => { const d = lev(x, k); if (d < best) { best = d; hits = new Set([i]); } else if (d === best) hits.add(i); }));
  const ok = best <= (x.length >= 9 ? 2 : x.length >= 5 ? 1 : 0);
  if (ok && hits.size === 1) return { i: [...hits][0] }; if (ok) return { err: SAME };
  return { err: MISS };
}

const hash = s => { let h = 1779033703; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353), h = h << 13 | h >>> 19; return h >>> 0; };
const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const shuffle = (n, r) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Daily pick. From 2026-12-07 each day takes the next questions in bank order, so nothing repeats until
// the whole bank has been used; then each later cycle walks the bank in a fresh seeded order.
// New questions are appended to the banks, which never changes a day that has already been dealt.
// Days before the switch keep the old random pick over the original banks; practice keys pick at random.
const FIRST_DAY = "2026-12-07";
const LEGACY_N = { deeprun: [16, 9], climb: [12, 5], nilsatis: [12, 5], bluemoon: [12, 5], dosacero: [13, 7], prem: [0, 0] };
function legacySet(quiz, key, nl, nk) {
  const c = QUIZZES[quiz], r = rng(hash(c.seed + key));
  return { lq: shuffle(nl, r).slice(0, 10), kq: shuffle(nk, r).slice(0, c.koCount) };
}
// Schedule: every question added since the switch, in the order added, then the original questions
// (which players have already seen) in a seeded shuffle, so they only come back once the new ones run out.
const SCHED = {};
for (const id in QUIZZES) {
  const [nl, nk] = LEGACY_N[id], c = QUIZZES[id];
  const build = (n0, n, tag) => [...[...Array(n - n0).keys()].map(i => n0 + i), ...shuffle(n0, rng(hash(c.seed + ":old" + tag)))];
  SCHED[id] = { league: build(nl, PREPPED[id].league.length, "L"), ko: build(nk, PREPPED[id].ko.length, "K") };
}
const dayIndex = key => Math.round((Date.parse(key + "T00:00:00Z") - Date.parse(FIRST_DAY + "T00:00:00Z")) / 864e5);
export function dealt(sched, seed, g0, per) {
  const L = sched.length, out = [], perms = {};
  for (let g = g0; out.length < Math.min(per, L); g++) {
    const c = Math.floor(g / L), j = g % L;
    if (c > 0 && !perms[c]) perms[c] = shuffle(L, rng(hash(seed + ":cycle" + c)));
    const q = c === 0 ? sched[j] : sched[perms[c][j]];
    if (!out.includes(q)) out.push(q);
  }
  return out;
}
// From TYPED_FROM each day is dealt with at most one question of each type (q.t in the banks:
// S season scorer, P player from a season, E position + era, C current season, H history/records,
// O a player's other clubs, R clubs played in a season or cup run, T league table, M managers,
// F cup finals and famous games, X one-off specials; Deep Run also uses A awards, N nations, L leagues;
// USMNT uses A players abroad, W 2026 World Cup). Each day walks the schedule (new questions first, then
// the originals) and takes the first unused question of each type not yet used that day; only if that
// can't fill the day does it allow a second question of a type. When a bank runs out, a new cycle starts
// in a fresh seeded order. Days already dealt are pinned in _frozen.js (scripts/freeze.mjs), so
// appending questions to a bank never changes a day that has started.
import { FROZEN } from "./_frozen.js";
// PICKS: days hand-picked from a quiz's pool (Michael's planner). { quiz: { day: { lq: [...], kq: [...], pens: [...] } } }.
// Picked questions are kept out of the automatic deal, so they don't turn up early on an unpicked day.
// Run scripts/freeze.mjs through today BEFORE adding picks, so days already played can't change.
import { PICKS } from "./_picks.js";
const TYPED_FROM = FIRST_DAY;
const typeOf = (quiz, kind, i) => BANKS[quiz][kind][i].t || "?";
const prevDayKey = k => new Date(Date.parse(k + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
const nextDay = k => new Date(Date.parse(k + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
function pickDay(quiz, kind, st, n, types, skip) {
  const out = [];
  const pass = strict => { for (const q of st.order) { if (out.length >= n) return; if (st.used.has(q) || out.includes(q) || skip.has(q)) continue;
    const t = typeOf(quiz, kind, q); if (strict && types.has(t)) continue; out.push(q); types.add(t); } };
  pass(true); pass(false);
  if (out.length < n) { // bank used up: new cycle in a fresh order, keeping today's picks out
    st.cycle++; st.used = new Set(out); st.order = shuffle(st.order.length, rng(hash(QUIZZES[quiz].seed + ":" + kind + ":cycle" + st.cycle)));
    pass(true); pass(false);
  }
  out.forEach(q => st.used.add(q)); return out;
}
const MEMO = {};
// Questions hand-picked for a later day, kept out of the automatic deal on day d.
function reserved(quiz, d) {
  const L = new Set(), K = new Set(), P = PICKS[quiz] || {};
  for (const k in P) if (k > d) { (P[k].lq || []).forEach(q => L.add(q)); (P[k].kq || []).forEach(q => K.add(q)); }
  return { L, K };
}
function typedSet(quiz, key) {
  const c = QUIZZES[quiz];
  let m = MEMO[quiz];
  if (!m) m = MEMO[quiz] = { day: prevDayKey(quiz in START ? START[quiz] : TYPED_FROM), days: {},
    L: { order: SCHED[quiz].league, used: new Set(), cycle: 0 }, K: { order: SCHED[quiz].ko, used: new Set(), cycle: 0 } };
  while (m.day < key) {
    const d = nextDay(m.day), fz = (FROZEN[quiz] && FROZEN[quiz][d]) || (PICKS[quiz] && PICKS[quiz][d]);
    let set;
    if (fz) { set = fz; fz.lq.forEach(q => m.L.used.add(q)); fz.kq.forEach(q => m.K.used.add(q)); }
    else { const types = new Set(), sk = reserved(quiz, d); const lq = pickDay(quiz, "league", m.L, leagueN(quiz, d), types, sk.L); set = { lq, kq: pickDay(quiz, "ko", m.K, c.koCount, types, sk.K) }; }
    m.days[d] = set; m.day = d;
  }
  return m.days[key];
}
export function questionSet(quiz, key) {
  const c = QUIZZES[quiz], b = PREPPED[quiz];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) { const r = rng(hash(c.seed + key)); return { lq: shuffle(b.league.length, r).slice(0, leagueN(quiz, key)), kq: shuffle(b.ko.length, r).slice(0, c.koCount) }; }
  if (key < FIRST_DAY) return legacySet(quiz, key, ...LEGACY_N[quiz]);
  return typedSet(quiz, key);
}
export function question(quiz, key, slot) {
  const set = questionSet(quiz, key), n = +slot.slice(1);
  return slot[0] === "L" ? PREPPED[quiz].league[set.lq[n]] : PREPPED[quiz].ko[set.kq[n]];
}
// Penalty shootouts ask their own short question (from the quiz's pens bank, a handful of answers each):
// any right answer scores. Each knockout tie of each day gets the next one in bank order, no repeats until
// the bank is used up. A quiz with no pens bank keeps the old penalty: name a different answer to the tie's question.
// PEN_DAYS hand-picks a day's penalties (pens bank indices, one per knockout tie), e.g. for a themed matchday.
// PEN_ROTATION is how much of the pens bank the daily rotation walks: questions appended after it only show on
// hand-picked days, so adding them never changes a day already played. Raise it only from a day not yet dealt.
const PEN_DAYS = { climb: { "2026-12-11": [7, 8, 9] } }; // Bolton away: Cannon, Brunt, Wyn Davies
const PEN_ROTATION = { climb: 7, prem: 24 }; // prem: the first 24 pool penalties; later ones only on picked days
// PEN_SWITCH: from this day on, the quiz's rotation walks pens[first..] (no repeats until used up, then seeded
// cycles). Days before it keep the old PEN_ROTATION deal. Appending to pens changes the cycle order once the
// first pass is used up, so to add pens later, add a fresh switch day (not yet dealt) instead.
const PEN_SWITCH = { climb: { day: "2026-12-12", first: 10 } };
export function penQuestion(quiz, key, slot) {
  const P = PREPPED[quiz].pens, c = QUIZZES[quiz]; if (!P.length || slot[0] !== "K") return null;
  const n = +slot.slice(1), pick = (PEN_DAYS[quiz] && PEN_DAYS[quiz][key]) || (PICKS[quiz] && PICKS[quiz][key] && PICKS[quiz][key].pens);
  if (pick) return P[pick[n]];
  const sw = PEN_SWITCH[quiz];
  if (sw && /^\d{4}-\d{2}-\d{2}$/.test(key) && key >= sw.day) {
    const order = [...Array(P.length - sw.first).keys()].map(i => i + sw.first);
    return P[dealt(order, c.seed + ":P2", (dayIndex(key) - dayIndex(sw.day)) * c.koCount + n, 1)[0]];
  }
  const order = [...Array(Math.min(PEN_ROTATION[quiz] || P.length, P.length)).keys()];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < FIRST_DAY) return P[Math.floor(rng(hash(c.seed + ":pen" + key + slot))() * order.length)];
  return P[dealt(order, c.seed + ":P", dayIndex(key) * c.koCount + n, 1)[0]];
}
export const validSlot = (quiz, slot, key) => (/^L[0-9]$/.test(slot) && +slot.slice(1) < leagueN(quiz, String(key))) || (new RegExp(`^K[0-${QUIZZES[quiz].koCount - 1}]$`)).test(slot);

const share = (q, i) => q.items.length > 1 ? i / (q.items.length - 1) : 1;
export const popular = (q, i) => share(q, i) < .34;
// What a player may see about a question: their own answer, and the deepest cuts once the tie is over.
export function reveal(q, idx, finished) {
  const names = {};
  for (const i of idx) if (i >= 0) names[i] = q.items[i].d;
  if (finished) { const n = q.items.length; names[n - 1] = q.items[n - 1].d; if (n > 1) names[n - 2] = q.items[n - 2].d; }
  return { n: q.items.length, names };
}

// state.s[slot] = {t: served at (ms), i: answer index or -1, w: a wrong guess came first (league), pt: penalty started, pw: won penalty (true/false)}
export function leaguePoints(quiz, key, st) {
  let pts = 0, done = 0;
  for (let n = 0, N = leagueN(quiz, key); n < N; n++) {
    const s = st.s["L" + n]; if (!s || s.i === undefined) continue; done++;
    // A popular answer is only a draw after a wrong guess (s.w); right first time is always a win.
    if (s.i < 0) continue; pts += popular(question(quiz, key, "L" + n), s.i) && s.w ? 1 : 3;
  }
  return { pts, done };
}
// Result of a knockout slot: "W", "L", "P" (penalties pending) or null (not played)
export function koResult(quiz, key, st, n) {
  const s = st.s["K" + n]; if (!s || s.i === undefined) return null;
  if (s.i < 0) return "L";
  if (!popular(question(quiz, key, "K" + n), s.i)) return "W";
  return s.pw === undefined ? "P" : s.pw ? "W" : "L";
}
// May this slot be played now? League in order, then knockouts while unbeaten.
export function canPlay(quiz, key, st, slot) {
  const n = +slot.slice(1);
  if (slot[0] === "L") return n === 0 || (st.s["L" + (n - 1)] && st.s["L" + (n - 1)].i !== undefined);
  const lp = leaguePoints(quiz, key, st); if (lp.done < leagueN(quiz, key)) return false;
  if (!QUIZZES[quiz].ko(position(quiz, key, lp.pts))) return false;
  for (let k = 0; k < n; k++) if (koResult(quiz, key, st, k) !== "W") return false;
  return true;
}
// Leaderboard score: league points plus 3 for each knockout tie won.
export function score(quiz, key, st) {
  const c = QUIZZES[quiz], lp = leaguePoints(quiz, key, st);
  let s = lp.pts;
  if (lp.done === leagueN(quiz, key) && c.autoUp && c.autoUp(position(quiz, key, lp.pts))) return s + 3 * c.koCount;
  for (let k = 0; k < c.koCount; k++) if (koResult(quiz, key, st, k) === "W") s += 3; else break;
  return s;
}
export function finished(quiz, key, st) {
  const c = QUIZZES[quiz], lp = leaguePoints(quiz, key, st);
  if (lp.done < leagueN(quiz, key)) return false;
  if (!c.ko(position(quiz, key, lp.pts))) return true;
  for (let k = 0; k < c.koCount; k++) { const r = koResult(quiz, key, st, k); if (r !== "W") return r === "L"; }
  return true;
}
export const LIMITS = { GRACE };
