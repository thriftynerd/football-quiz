# Football quizzes

Daily football quizzes with leaderboards, hosted on Cloudflare Workers (project `football-quiz`).

- `public/`: the website.
  - `index.html`: Deep Run, the daily football quiz
  - `wrexham/`: The Climb (Wrexham AFC)
  - `mancity/`: Blue Moon (Manchester City)
  - `everton/`: Nil Satis (Everton FC)
  - `usmnt/`: Dos a Cero (US Men's National Team)
  - `bts/`: Purple Ocean, the BTS world tour quiz (no leaderboard), with a Suga edition at `bts/suga/`
  - `lb.js`: shared code for names, talking to the server, and the leaderboard table
- `src/`: the server (a Cloudflare Worker). Never sent to browsers.
  - `worker.js`: sends `/api/...` to the server and everything else to `public/`
  - `_banks.js`: every football question and its answers, most common answer first
  - `_game.js`: rules and settings: seconds per answer, league positions, scoring
  - `api.js`: the `/api/...` endpoints
- `wrangler.toml`: Worker settings (files folder, database link)
- `db/schema.sql`: the leaderboard database tables (Cloudflare D1)

## How the leaderboard stays fair

The server picks each day's questions, checks every answer, and runs the clock, so the
answers aren't in the page and a score can't be typed in. Each name gets a secret key kept
in that browser, so nobody else can post under it. One season per player per quiz per day;
a season you abandon still counts with what you'd scored. Score = league points + 3 per
knockout tie won (Wrexham's automatic promotion counts as winning the play-offs).

## Changing things

- Questions: edit `src/_banks.js`.
- Timer: `ANSWER_SECONDS` / `PENALTY_SECONDS` in `src/_game.js`. Also change the
  number shown in each quiz page's rules (`ANSWER_SECONDS` near the top of its script).

## Cloudflare setup

The Worker project `football-quiz` is connected to this repo and runs `npx wrangler deploy`
on each push. The database tables are created automatically the first time the site is used
(`db/schema.sql` has the same tables for reference).

## Running it locally

```
npx wrangler dev
```
