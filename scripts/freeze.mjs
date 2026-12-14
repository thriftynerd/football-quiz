// Pins every day from 2026-12-07 up to the given day (UK date) in src/_frozen.js, so that questions
// appended to the banks afterwards can't change them. Run before appending: node scripts/freeze.mjs 2026-12-09
import { writeFileSync } from "node:fs";
import { QUIZZES, questionSet, firstDay } from "../src/_game.js";
import { FROZEN } from "../src/_frozen.js";
const until = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(until || "")) { console.error("usage: node scripts/freeze.mjs YYYY-MM-DD"); process.exit(1); }
// Optional quiz ids after the day: pin only those and keep every other quiz's pins exactly as they are.
const only = process.argv.slice(3);
const out = only.length ? { ...FROZEN } : {};
for (const quiz in QUIZZES) { if (only.length && !only.includes(quiz)) continue; out[quiz] = {};
  for (let d = firstDay(quiz); d <= until; d = new Date(Date.parse(d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10)) out[quiz][d] = questionSet(quiz, d); }
writeFileSync(new URL("../src/_frozen.js", import.meta.url), "// Days already dealt, pinned so later additions to the banks never change them.\n// Regenerate with: node scripts/freeze.mjs <last-day-to-pin>   (before appending questions).\nexport const FROZEN = " + JSON.stringify(out).replace(/\},"/g, '},\n"') + ";\n");
console.log("frozen through", until);
