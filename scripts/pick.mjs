// Loads days that Michael picked on the planner page into src/_picks.js.
// Usage: node scripts/pick.mjs "prem 2026-12-16 L 3 7 12 20 25 31 K 2 5 9 P 1 4 6" ["prem 2026-12-17 ..."]
// Each line: quiz, day, then L (league, in play order), K (knockout ties), P (one penalty per knockout tie).
// Pins played days first (scripts/freeze.mjs through today, UK) and refuses to change a day that has started.
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ukToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const open = process.argv.includes("--today-open"); // pin only up to yesterday, or today's pin would override today's picks
const yesterday = new Date(Date.parse(ukToday + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
const quizzes = [...new Set(process.argv.slice(2).filter(a => !a.startsWith("--")).map(l => l.trim().split(/\s+/)[0]))];
// Pins only the quizzes being picked, so other quizzes' pins never change.
execFileSync(process.execPath, [new URL("./freeze.mjs", import.meta.url).pathname, open ? yesterday : ukToday, ...quizzes], { stdio: "inherit" });
const { PICKS } = await import("../src/_picks.js");
const BANKS = await import("../src/_banks.js");
const { QUIZZES, leagueN } = await import("../src/_game.js");
for (const line of process.argv.slice(2).filter(a => !a.startsWith("--"))) {
  const w = line.trim().split(/[\s,]+/), [quiz, day] = w, out = { lq: [], kq: [], pens: [] };
  let cur = null;
  for (const x of w.slice(2)) { if (x === "L") cur = out.lq; else if (x === "K") cur = out.kq; else if (x === "P") cur = out.pens; else if (cur && /^\d+$/.test(x)) cur.push(+x); else throw new Error("Can't read " + x + " in: " + line); }
  if (!QUIZZES[quiz] || !/^\d{4}-\d{2}-\d{2}$/.test(day || "")) throw new Error("Bad quiz or day in: " + line);
  // --today-open: only before a quiz launches (nobody can have played today yet).
  if (day < ukToday || (day === ukToday && !process.argv.includes("--today-open"))) throw new Error(day + " has already started (UK); pick a later day.");
  const B = BANKS[quiz], need = [["lq", leagueN(quiz, day), B.league], ["kq", QUIZZES[quiz].koCount, B.ko], ["pens", QUIZZES[quiz].koCount, B.pens]];
  for (const [k, n, bank] of need) {
    if (out[k].length !== n) throw new Error(`${day}: ${k} needs ${n} questions, got ${out[k].length}`);
    if (new Set(out[k]).size !== n || out[k].some(i => !bank[i])) throw new Error(`${day}: ${k} has a repeat or an unknown question`);
  }
  (PICKS[quiz] = PICKS[quiz] || {})[day] = out;
  console.log("picked", quiz, day, JSON.stringify(out));
}
const body = Object.entries(PICKS).map(([q, days]) => `  ${q}: {\n` + Object.keys(days).sort().map(d => `    "${d}": ${JSON.stringify(days[d])},\n`).join("") + "  },\n").join("");
writeFileSync(new URL("../src/_picks.js", import.meta.url), `// Days hand-picked from a quiz's question pool with Michael's planner page (pool indices, in play order).
// { quiz: { "YYYY-MM-DD": { lq: [6 league], kq: [3 knockout], pens: [3 penalties] } } }
// Add picks with: node scripts/pick.mjs "prem 2026-12-16 L 3 7 12 20 25 31 K 2 5 9 P 1 4 6"  (it pins played days first).
export const PICKS = {
${body}};
`);
