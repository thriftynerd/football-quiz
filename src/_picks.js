// Days hand-picked from a quiz's question pool with Michael's planner page (pool indices, in play order).
// { quiz: { "YYYY-MM-DD": { lq: [6 league], kq: [3 knockout], pens: [3 penalties] } } }
// Before adding or changing picks, run: node scripts/freeze.mjs <today, UK>  so played days can't change.
export const PICKS = {
  prem: {
    "2026-12-14": {"lq":[2,4,0,5,26,40],"kq":[10,8,7],"pens":[5,4,11]}, // launch day, built from the weekend's results
  },
};
