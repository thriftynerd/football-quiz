// Days hand-picked from a quiz's question pool with Michael's planner page (pool indices, in play order).
// { quiz: { "YYYY-MM-DD": { lq: [6 league], kq: [3 knockout], pens: [3 penalties] } } }
// Add picks with: node scripts/pick.mjs "prem 2026-12-16 L 3 7 12 20 25 31 K 2 5 9 P 1 4 6"  (it pins played days first).
export const PICKS = {
  prem: {
    "2026-12-14": {"lq":[23,40,1,4,34,45],"kq":[8,13,17],"pens":[0,2,4]},
    "2026-12-17": {"lq":[16,48,31,39,43,47],"kq":[5,10,14],"pens":[16,1,9]},
  },
};
