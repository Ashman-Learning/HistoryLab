// Revolutions Lab — app logic (Lab Learning Architecture)
(function () {
  const KEY = "revlab-progress";
  const INTERVALS = [1, 3, 7, 14, 30, 60]; // days, by review box
  const REVIEW_CAP = 20, MASTERY_N = 6, MASTERY_PASS = 5;
  const $ = (s) => document.querySelector(s);
  const app = () => $("#app");

  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function today() { return ymd(new Date()); }
  function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  let S = Object.assign({ mastered: {}, items: {}, lastLessonDay: null }, load());
  function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

  const allItems = [];
  LESSONS.forEach((l) => l.items.forEach((it) => { it.lesson = l; allItems.push(it); }));
  const byKey = Object.fromEntries(allItems.map((i) => [i.key, i]));

  function rec(key) { return S.items[key] || (S.items[key] = { box: 0, due: addDays(1), wrong: 0, seen: 0 }); }
  Object.keys(S.mastered).forEach((id) => { const l = LESSONS.find((x) => x.id === id); if (l) l.items.forEach((it) => rec(it.key)); });
  Object.keys(S.items).forEach((k) => { if (!byKey[k]) delete S.items[k]; });
  save();

  function schedule(key, ok) {
    const r = rec(key); r.seen++;
    if (ok) r.box = Math.min(r.box + 1, INTERVALS.length - 1); else { r.box = 0; r.wrong++; }
    r.due = addDays(INTERVALS[r.box]);
  }
  function nextLesson() { return LESSONS.find((l) => !S.mastered[l.id]); }
  function dueItems() {
    const t = today();
    return Object.keys(S.items).filter((k) => byKey[k] && S.mastered[byKey[k].lesson.id] && S.items[k].due <= t)
      .sort((a, b) => S.items[a].due.localeCompare(S.items[b].due)).slice(0, REVIEW_CAP).map((k) => byKey[k]);
  }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------- formats ----------
  // Every item can be shown as "choose" (multiple choice) and/or "type" (typed recall).
  function formsOf(it) {
    const f = [];
    if (it.t === "mcq" || it.opts) f.push("choose");
    if (it.t === "word" || it.typed) f.push("type");
    return f;
  }
  // Policy (Lab Learning Architecture):
  //  recog  – first exposure after a card: recognition (choose) where possible
  //  vary   – practice: switch away from the format last seen for this item
  //  recall – mastery check: typed recall where possible
  //  srs    – reviews: vary while the item is new to memory; typed recall once it is established
  const lastForm = {}; // within this app session
  function pickForm(it, mode) {
    const f = formsOf(it); if (f.length === 1) return f[0];
    const r = S.items[it.key] || {};
    const prev = lastForm[it.key] || r.f;
    if (mode === "recog") return "choose";
    if (mode === "recall") return "type";
    if (mode === "srs" && (r.box || 0) >= 2) return "type";
    if (prev) return prev === "choose" ? "type" : "choose";
    return Math.random() < 0.5 ? "choose" : "type";
  }

  // ---------- answer checking ----------
  function norm(s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[–—]/g, "-").replace(/[^a-z0-9 -]/g, "").replace(/\s+/g, " ").replace(/^(the|an|a) /, "").trim(); }
  function lev(a, b) {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  function checkTyped(input, answers) {
    const x = norm(input); if (!x) return { ok: false };
    for (const a of answers) {
      const y = norm(a);
      if (x === y) return { ok: true };
      if (y.length >= 6 && !/^\d/.test(y) && lev(x, y) <= (y.length >= 12 ? 2 : 1)) return { ok: true, spelling: a };
    }
    return { ok: false };
  }

  // ---------- teaching card ----------
  function cardHTML(c) {
    let h = `<div class="teach"><h2>${c.h}</h2><p>${c.b}</p>`;
    if (c.eg) h += `<div class="box eg"><span class="tag">✓ Example</span>${c.eg}</div>`;
    if (c.non) h += `<div class="box non"><span class="tag">✗ Non-example</span>${c.non}</div>`;
    if (c.note) h += `<div class="box note"><span class="tag">⚠ Watch out</span>${c.note}</div>`;
    return h + `</div>`;
  }

  // ---------- screens ----------
  function home() {
    const nl = nextLesson(), due = dueItems(), done = Object.keys(S.mastered).filter((id) => LESSONS.some((l) => l.id === id)).length;
    const didToday = S.lastLessonDay === today();
    let h = `<header><h1>Revolutions Lab</h1><p class="sub">VCE History: Revolutions · Unit 3 Russia · Unit 4 France</p></header>`;
    h += `<div class="progress"><div style="width:${(100 * done / LESSONS.length).toFixed(0)}%"></div></div><p class="small">${done} of ${LESSONS.length} lessons mastered</p>`;
    if (due.length) h += `<button class="card action" id="rev"><b>Review</b><span>${due.length} item${due.length > 1 ? "s" : ""} due · do this first</span></button>`;
    if (nl) h += `<button class="card action primary" id="go"><b>${didToday ? "Next lesson (optional today)" : "Today's lesson"}</b><span>Lesson ${LESSONS.indexOf(nl) + 1}: ${esc(nl.title)}</span>${didToday ? `<em>You've done today's lesson. One a day is recommended, but you can carry on.</em>` : ""}</button>`;
    else h += `<div class="card"><b>All available lessons mastered.</b><span>More lessons are coming. Keep up your reviews.</span></div>`;
    if (done) h += `<div class="card"><b>Extra practice</b><span>Optional. Drawn only from lessons you have mastered.</span>
      <div class="row"><button class="mini" data-x="mixed">Mixed</button><button class="mini" data-x="tricky">Trickiest</button><button class="mini" data-x="topic">By topic</button></div></div>`;
    const AOS = { "3-1": "Unit 3 · Russia: causes (1896 – 26 Oct 1917)", "3-2": "Unit 3 · Russia: consequences (26 Oct 1917 – 1927)", "4-1": "Unit 4 · France: causes (1774 – 4 Aug 1789)", "4-2": "Unit 4 · France: consequences (5 Aug 1789 – 1795)" };
    let lastA = "";
    h += `<h2>Lessons</h2><ol class="list">` + LESSONS.map((l) => {
      const a = l.unit + "-" + l.aos, hd = a !== lastA ? `<li class="sec">${AOS[a]}</li>` : ""; lastA = a;
      const st = S.mastered[l.id] ? "✓" : l === nl ? "▶" : "🔒";
      return hd + `<li class="${S.mastered[l.id] ? "done" : l === nl ? "now" : "locked"}" data-id="${l.id}"><span>${st}</span> ${esc(l.title)}<small>${esc(l.topic)}</small></li>`;
    }).join("") + `</ol><p class="small foot">Content v${CONTENT_VERSION}. Russian dates before Feb 1918 are Old Style.</p>`;
    app().innerHTML = h;
    if ($("#go")) $("#go").onclick = () => startLesson(nl);
    if ($("#rev")) $("#rev").onclick = () => runItems(due, "Review", home, { srs: true, mode: "srs" });
    document.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => extra(b.dataset.x)));
    document.querySelectorAll(".list li.done").forEach((li) => (li.onclick = () => startLesson(LESSONS.find((x) => x.id === li.dataset.id), true)));
  }

  function extra(mode) {
    const pool = allItems.filter((i) => S.mastered[i.lesson.id]);
    const o = { srs: true, mode: "srs" };
    if (mode === "mixed") return runItems(shuffle(pool).slice(0, 15), "Extra practice: mixed", home, o);
    if (mode === "tricky") {
      const t = pool.filter((i) => (S.items[i.key] || {}).wrong > 0).sort((a, b) => S.items[b.key].wrong - S.items[a.key].wrong).slice(0, 15);
      return runItems(t.length ? t : shuffle(pool).slice(0, 15), t.length ? "Extra practice: trickiest" : "No tricky items yet: mixed", home, o);
    }
    const topics = [...new Set(pool.map((i) => i.lesson.topic))];
    app().innerHTML = `<header><h1>Choose a topic</h1></header>` + topics.map((t) => `<button class="card action" data-t="${esc(t)}"><b>${esc(t)}</b></button>`).join("") + `<button class="ghost" id="bk">Back</button>`;
    document.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => runItems(shuffle(pool.filter((i) => i.lesson.topic === b.dataset.t)).slice(0, 15), "Extra practice: " + b.dataset.t, home, o)));
    $("#bk").onclick = home;
  }

  // Card → quick check (recognition) → next card … → mixed practice (switch format) → mastery check (recall)
  function startLesson(l, revisit) {
    let i = 0;
    function card() {
      const c = l.teach[i];
      app().innerHTML = `<header><p class="sub">Lesson ${LESSONS.indexOf(l) + 1} · Learn ${i + 1}/${l.teach.length}</p><h1>${esc(l.title)}</h1></header>` + cardHTML(c) +
        `<div class="row nav">${i ? `<button class="ghost" id="pv">Back</button>` : `<button class="ghost" id="hm">Home</button>`}<button id="nx">Check my understanding</button></div>`;
      if ($("#pv")) $("#pv").onclick = () => { i--; card(); };
      if ($("#hm")) $("#hm").onclick = home;
      $("#nx").onclick = () => {
        const after = () => { if (i < l.teach.length - 1) { i++; card(); } else practice(); };
        runItems(c.check, "Quick check " + (i + 1) + "/" + l.teach.length, after, { recycle: true, mode: "recog" });
      };
    }
    function practice() { runItems(shuffle(l.items), "Mixed practice", mastery, { recycle: true, mode: "vary" }); }
    function mastery() {
      const set = shuffle(l.items).slice(0, MASTERY_N);
      runItems(set, "Mastery check", (score) => {
        const pass = score >= MASTERY_PASS;
        if (pass && !S.mastered[l.id]) { S.mastered[l.id] = today(); S.lastLessonDay = today(); l.items.forEach((it) => rec(it.key)); }
        save();
        app().innerHTML = `<div class="result ${pass ? "pass" : "fail"}"><h1>${pass ? "Mastered" : "Not yet"}</h1>
          <p>${score} / ${set.length} on the mastery check.</p>
          <p>${pass ? (revisit ? "Good refresher." : "The next lesson is unlocked. These items will come back in your reviews.") : `You need ${MASTERY_PASS} / ${set.length}. Go back over the key points, then try the check again.`}</p>
          <div class="row nav">${pass ? `<button id="hm">Home</button>` : `<button class="ghost" id="hm">Home</button><button id="re">Re-read and retry</button>`}</div></div>`;
        $("#hm").onclick = home;
        if ($("#re")) $("#re").onclick = () => { i = 0; card(); };
      }, { mode: "recall" });
    }
    card();
  }

  // Generic item runner
  function runItems(list, label, done, opt) {
    opt = opt || {};
    const queue = list.slice(); let score = 0, n = 0; const total = list.length; const missed = new Set();
    function next() {
      if (!queue.length) { save(); return done(score); }
      const it = queue.shift(); n++;
      const form = pickForm(it, opt.mode || "vary");
      lastForm[it.key] = form; if (S.items[it.key]) S.items[it.key].f = form;
      const head = `<header><p class="sub">${esc(label)} · ${Math.min(n, total)}${opt.recycle && n > total ? "+" : ""}/${total}</p></header>`;
      if (form === "choose") {
        const opts = it.t === "mcq" ? it.options : it.opts.map(cap);
        const shown = shuffle(opts.map((o, k) => ({ o, k })));
        app().innerHTML = head + `<div class="q">${esc(it.q)}</div>` + shown.map((x) => `<button class="opt" data-k="${x.k}">${esc(x.o)}</button>`).join("") + `<div id="fb"></div>`;
        document.querySelectorAll(".opt").forEach((b) => (b.onclick = () => {
          document.querySelectorAll(".opt").forEach((z) => { z.disabled = true; if (z.dataset.k === "0") z.classList.add("right"); });
          const ok = b.dataset.k === "0"; if (!ok) b.classList.add("wrong");
          after(it, ok, null, form);
        }));
      } else {
        const stem = it.t === "mcq" ? (it.tq || it.q) : it.q;
        const answers = it.t === "mcq" ? it.typed : it.answers;
        app().innerHTML = head + `<div class="q">${esc(stem)}</div><input id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type your answer"><button id="sub">Check</button><div id="fb"></div>`;
        const inp = $("#ans"); inp.focus();
        const go = () => { if (!inp.value.trim()) return; inp.disabled = true; $("#sub").remove(); const r = checkTyped(inp.value, answers); after(it, r.ok, r, form); };
        $("#sub").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
      }
    }
    function after(it, ok, r, form) {
      if (!missed.has(it.key) && ok) score++;
      if (!ok) { missed.add(it.key); if (opt.recycle) queue.push(it); }
      if (opt.srs) schedule(it.key, ok); else if (!ok) rec(it.key).wrong++;
      if (S.items[it.key]) S.items[it.key].f = form;
      let msg = ok ? "Correct." : "Not quite.";
      if (ok && r && r.spelling) msg = `Correct. Check the spelling: <b>${esc(r.spelling)}</b>.`;
      if (!ok && form === "type") {
        const model = it.t === "mcq" ? (it.tq ? it.typed[0] : it.options[0]) : it.answers[0];
        msg += ` Answer: <b>${esc(cap(model))}</b>.`;
      }
      if (!ok && opt.recycle) msg += " This one will come back at the end.";
      $("#fb").innerHTML = `<div class="fb ${ok ? "ok" : "no"}"><p>${msg}</p><p>${esc(it.fb)}</p></div><button id="cont">Continue</button>`;
      const c = $("#cont"); c.focus(); c.onclick = next;
    }
    if (!list.length) return done(0);
    next();
  }

  window.RevLabAI = { mark: (q, a) => AI_ENDPOINT ? fetch(AI_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q, a }) }).then((r) => r.json()) : Promise.resolve(null) };

  home();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
