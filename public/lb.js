// Talks to the quiz server: player names, questions, answers, and leaderboards.
// Every quiz page loads this with <script src="/lb.js" data-quiz="..."></script>.
window.LB = (() => {
  const QUIZ = document.currentScript.dataset.quiz;
  const ME = "fq:me", PROG = "fq:prog:" + QUIZ;
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);
  const me = () => get(ME);
  let cur = { done: true };

  async function call(path, body) {
    const m = me(), headers = { "content-type": "application/json" };
    if (m && !body.practice) headers.authorization = "Bearer " + m.token;
    let r, j;
    try { r = await fetch("/api/" + path, { method: "POST", headers, body: JSON.stringify(body) }); j = await r.json(); }
    catch (e) { throw new Error("Couldn't reach the server. Check your connection."); }
    if (!r.ok || j.error) throw new Error(j.error || "Something went wrong.");
    return j;
  }
  const ctx = (S, slot, pen) => ({ quiz: QUIZ, day: S.key, slot, pen: !!pen, practice: !!S.practice });
  // Questions arrive without their answer lists; names fill in as they're revealed.
  function merge(S, slot, res) {
    S.qs = S.qs || {};
    let q = S.qs[slot];
    if (!q || (res.p && q.p !== res.p)) q = S.qs[slot] = { p: res.p, items: Array.from({ length: res.n }, () => ({ d: "?" })) };
    for (const i in res.names || {}) q.items[i] = { d: res.names[i] };
    return res;
  }
  // Only one of "answered", "server says too late" and "our clock ran out" may count.
  const claim = () => { if (cur.done) return false; cur.done = true; return true; };

  function ask(S, slot, pen, retry) {
    $("panel").innerHTML = '<p class="lbl">Loading the question…</p>';
    return new Promise(ok => call("ask", ctx(S, slot, pen)).then(res => { merge(S, slot + (res.own ? "P" : ""), res); cur = { done: false }; ok(res); }).catch(e => {
      $("panel").innerHTML = `<p class="fb bad">${esc(e.message)}</p><div class="row"><button id="lbretry">Try again</button></div>`;
      $("lbretry").onclick = () => retry();
    }));
  }
  async function answer(S, slot, raw, taken) {
    try { const res = await call("answer", { ...ctx(S, slot, taken != null), raw, taken }); return merge(S, slot + (res.own ? "P" : ""), res); }
    catch (e) { return { err: e.message }; }
  }
  async function timeout(S, slot, pen) {
    if (!claim()) return new Promise(() => {});
    for (let k = 0; k < 3; k++) {
      try { const res = await call("timeout", ctx(S, slot, pen)); return merge(S, slot + (res.own ? "P" : ""), res); }
      catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    }
    return { i: -1, ok: false };
  }

  // Saves the day's progress so a reload picks up where you were.
  const save = S => { if (!S.practice) put(PROG, S); };
  const resume = () => get(PROG);

  function who() {
    const el = $("who"); if (!el) return;
    const m = me();
    el.innerHTML = m ? `<p class="lbl">Playing as <b>${esc(m.name)}</b>. Your scores go on the leaderboard.</p>`
      : `<p class="lbl" style="margin-bottom:6px">Pick a name for the leaderboard. Your mates will see it.</p><div class="row" style="margin-bottom:12px"><input type="text" id="lbname" maxlength="20" placeholder="Your name" aria-label="Your name" autocomplete="nickname" spellcheck="false"></div><div class="fb bad" id="lbmsg"></div>`;
  }
  async function ready(go) {
    if (me()) return go();
    const inp = $("lbname"), msg = $("lbmsg");
    try { const r = await call("register", { name: inp.value }); put(ME, r); go(); }
    catch (e) { msg.textContent = e.message; inp.focus(); }
  }

  const TABS = [["day", "Today"], ["week", "This week"], ["month", "This month"], ["all", "All time"]];
  let period = "day";
  async function board(day) {
    const el = $("lbx"); if (!el) return;
    const m = me();
    const tabs = TABS.map(([k, t]) => `<button class="ghost" data-p="${k}" aria-pressed="${k === period}" style="min-height:38px;padding:0 12px;font-size:16px${k === period ? ";border-color:currentColor;text-decoration:underline" : ";opacity:.75"}">${t}</button>`).join("");
    el.innerHTML = `<h2 style="font-size:28px;margin-top:22px">Leaderboard</h2><div class="row" style="gap:6px;margin:8px 0">${tabs}</div><div id="lbt"><p class="lbl">Loading…</p></div>`;
    el.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { period = b.dataset.p; board(day); });
    try {
      const r = await fetch(`/api/board?quiz=${QUIZ}&period=${period}&day=${day}`, { headers: m ? { authorization: "Bearer " + m.token } : {} }).then(x => x.json());
      if (r.error) throw new Error(r.error);
      const rows = r.rows.map((x, k) => `<tr${m && x.name.toLowerCase() === m.name.toLowerCase() ? ' style="font-weight:700"' : ""}><td>${k + 1}</td><td>${esc(x.name)}</td>${period === "day" ? "" : `<td class="n">${x.played}</td>`}<td class="n">${x.score}</td></tr>`).join("");
      $("lbt").innerHTML = rows ? `<table><thead><tr><th>#</th><th>Name</th>${period === "day" ? "" : '<th style="text-align:right">Days</th>'}<th style="text-align:right">Points</th></tr></thead><tbody>${rows}</tbody></table><p class="note">Points are league points plus 3 for each knockout tie won. Only your first season each day counts.</p>`
        : `<p class="lbl">Nobody's on the board yet${period === "day" ? " today" : ""}. Be the first.</p>`;
      if (r.mine) {
        $("lbt").insertAdjacentHTML("beforeend", `<p class="note">${r.mine.hidden ? "Today's score is hidden from the leaderboard." : "Rather keep today's score to yourself?"} <button class="ghost" id="lbhide" style="min-height:34px;padding:0 10px;font-size:15px">${r.mine.hidden ? "Show it again" : "Take it off the leaderboard"}</button></p>`);
        $("lbhide").onclick = async () => { try { await call("hide", { quiz: QUIZ, day, hide: !r.mine.hidden }); } catch (e) {} board(day); };
      }
    } catch (e) { $("lbt").innerHTML = `<p class="lbl">Couldn't load the leaderboard.</p>`; }
  }

  // If the server has no record of a day this browser thinks is finished (scores wiped, or the
  // questions changed), forget the local copy so the day can be played.
  async function verify(S, saved, storeKey) {
    try {
      const r = await call("status", { quiz: QUIZ, day: S.key });
      const p0 = saved.qs && saved.qs.L0 && saved.qs.L0.p;
      if (r.run && (!p0 || p0 === r.first)) return;
      localStorage.removeItem(storeKey); localStorage.removeItem(PROG);
      location.reload();
    } catch (e) {}
  }

  return { verify, ask, answer, timeout, claim, save, resume, who, ready, board, me };
})();
