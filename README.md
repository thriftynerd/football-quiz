# Football quizzes

Daily football quizzes, served with GitHub Pages.

- `index.html`: Deep Run, the daily football quiz
- `wrexham/index.html`: The Climb, the daily Wrexham AFC quiz
- `mancity/index.html`: Blue Moon, the daily Manchester City quiz
- `everton/index.html`: Nil Satis, the daily Everton FC quiz
- `usmnt/index.html`: Dos a Cero, the daily US Men's National Team quiz
- `bts/`: Purple Ocean, the daily BTS world tour quiz, with a Suga edition at `bts/suga/`. `tour.js` is the shared engine and each edition is an `index.html` with its own question list, so a bias edition (say `bts/suga/`) is a copy of `bts/index.html` pointing at `../tour.js` and `../tour.css`

The football quizzes are each a single self-contained HTML file. Edit the question lists near the top of the script to change the questions.
