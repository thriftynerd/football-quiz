# Football quizzes

Daily football quizzes with leaderboards, hosted on Cloudflare Pages.

- `public/`: the website.
  - `index.html`: Deep Run, the daily football quiz
  - `wrexham/`: The Climb (Wrexham AFC)
  - `mancity/`: Blue Moon (Manchester City)
  - `everton/`: Nil Satis (Everton FC)
  - `usmnt/`: Dos a Cero (US Men's National Team)
  - `bts/`: Purple Ocean, the BTS world tour quiz (no leaderboard), with a Suga edition at `bts/suga/`
  - `lb.js`: shared code for names, talking to the server, and the leaderboard table
- `functions/`: the server (Cloudflare Pages Functions). Never sent to browsers.
  - `_banks.js`: every football question and its answers, most common answer first
  - `_game.js`: rules and settings: seconds per answer, league positions, scoring
  - `api/[[route]].js`: the `/api/...` endpoints
- `db/schema.sql`: the leaderboard database tables (Cloudflare D1)

## How the leaderboard stays fair

The server picks each day's questions, checks every answer, and runs the clock, so the
answers aren't in the page and a score can't be typed in. Each name gets a secret key kept
in that browser, so nobody else can post under it. One season per player per quiz per day;
a season you abandon still counts with what you'd scored. Score = league points + 3 per
knockout tie won (Wrexham's automatic promotion counts as winning the play-offs).

## Changing things

- Questions: edit `functions/_banks.js`.
- Timer: `ANSWER_SECONDS` / `PENALTY_SECONDS` in `functions/_game.js`. Also change the
  number shown in each quiz page's rules (`ANSWER_SECONDS` near the top of its script).

## One-time Cloudflare setup

1. Create the database: Cloudflare dashboard → Storage & Databases → D1 → Create, name it `football-quiz`.
2. Open it → Console, paste the contents of `db/schema.sql`, Execute.
3. Workers & Pages → Create → Pages → Connect to Git → pick this repo.
   Framework preset: None. Build command: empty. Build output directory: `public`.
4. After the first deploy: the Pages project → Settings → Bindings → Add → D1 database,
   variable name `DB`, database `football-quiz`. Then redeploy (Deployments → Retry).
5. Optional: Custom domains → add your own domain.

## Running it locally

There's deliberately no `wrangler.toml`, so the database link set in the Cloudflare dashboard is the one used.

```
npx wrangler d1 execute football-quiz --local --file db/schema.sql --persist-to .wrangler/state
npx wrangler pages dev public --d1 DB=football-quiz --persist-to .wrangler/state
```
