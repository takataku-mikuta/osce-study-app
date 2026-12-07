// スピード小テスト（A 順番タップ / B 次なに？ / C 型えらび / D 抜けさがし / E 課題くらべ）
(function () {
  const BEST_KEY = "osce_best_v1";
  const MODES = [
    { key: "order", name: "A 順番タップ", desc: "バラバラの項目を、はじめから順にタップ。タイムを競う", scope: "task" },
    { key: "next", name: "B 次なに？", desc: "今の項目の次を答える。はじめからおわりまで連続", scope: "task" },
    { key: "kata", name: "C 型えらび", desc: "課題名を見て、正しい塊の並びを答える（全8課題）", scope: "all" },
    { key: "missing", name: "D 抜けさがし", desc: "塊から1つ抜けた項目を頭で思い浮かべて判定（4択も可）", scope: "task" },
    { key: "compare", name: "E 課題くらべ", desc: "似た課題とくらべて、この課題だけでやることを当てる", scope: "task" }
  ];
  const SPEED_SEC = { slow: 0, normal: 6, real: 3 };
  const LIMIT_RATE = { next: 1, kata: 2, missing: 1.5, compare: 1.5 };
  const PARTNERS = {
    task1: ["task3", "task5"], task3: ["task1", "task5", "task4"], task5: ["task1", "task3"],
    task2: ["task4", "task6"], task4: ["task2", "task6", "task3"], task6: ["task2", "task4"],
    task7: ["task3", "task4"], task8: ["task7"]
  };

  const taskSelect = document.getElementById("quiz-task-select");
  const speedSelect = document.getElementById("quiz-speed-select");
  const answerSelect = document.getElementById("quiz-answer-select");
  const listBtn = document.getElementById("quiz-list-btn");
  const setupEl = document.getElementById("quiz-setup");
  const modeGrid = document.getElementById("quiz-mode-grid");
  const area = document.getElementById("quiz-area");

  let state = null;
  let lastMode = null;
  let tickId = null;
  let advanceId = null;

  // ==================== 共通の道具 ====================
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function findTask(id) { return OSCE_TASKS.find(t => t.id === id) || null; }
  function getTask(id) { return findTask(id) || OSCE_TASKS[0]; }
  function taskNo(task) { return Number(task.id.replace("task", "")); }
  function flatItems(task) {
    const out = [];
    task.chunks.forEach(c => c.items.forEach((i, k) => out.push(Object.assign({}, i, {
      chunkTitle: c.title, chunkStep: c.step, idxInChunk: k, chunkLen: c.items.length
    }))));
    return out;
  }
  function normText(t) {
    return t.replace(/（.*?）/g, "").replace(/患者・来局者|来局者/g, "患者").replace(/\s/g, "");
  }
  // 違いマークから「その項目がある課題番号」を読む
  function owners(item) {
    const tag = item.diffTag || "";
    if (tag.includes("病棟・在宅")) return [3, 4, 7];
    const m = tag.match(/課題([\d・]+)/);
    return m ? m[1].split("・").map(Number) : null;
  }
  function uniqueTexts(list, exclude) {
    const seen = new Set([exclude]);
    const out = [];
    list.forEach(x => {
      const t = typeof x === "string" ? x : x.text;
      if (!seen.has(t)) { seen.add(t); out.push(t); }
    });
    return out;
  }
  function fmtMs(ms) {
    const s = ms / 1000;
    return s < 60 ? `${s.toFixed(1)}秒` : `${Math.floor(s / 60)}分${Math.round(s % 60)}秒`;
  }

  // ==================== 自己ベスト（端末に保存） ====================
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; }
  }
  function saveBest(obj) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(obj)); } catch { /* 保存できなくても続ける */ }
  }
  function isRecallMode(mode) {
    if (mode === "order") return false;
    const v = answerSelect ? answerSelect.value : "auto";
    return v === "recall" || (v === "auto" && mode === "missing");
  }
  function bestKey(mode, taskId, speed) {
    const m = MODES.find(x => x.key === mode);
    const kind = mode === "order" ? "-" : (isRecallMode(mode) ? "recall" : "choice");
    return `${mode}:${m.scope === "all" ? "all" : taskId}:${mode === "order" ? "-" : speed}:${kind}`;
  }
  function isBetter(mode, a, b) {
    if (!b) return true;
    if (mode === "order") return a.penaltyMs < b.penaltyMs;
    if (a.correct !== b.correct) return a.correct > b.correct;
    return a.timeMs < b.timeMs;
  }
  function bestText(mode, b) {
    if (!b) return "記録なし";
    return mode === "order"
      ? `自己ベスト ${fmtMs(b.penaltyMs)}（ミス${b.misses}）`
      : `自己ベスト ${b.correct}/${b.total}問・${fmtMs(b.timeMs)}`;
  }
  function recordBest(mode, taskId, rec) {
    const all = loadBest();
    const key = bestKey(mode, taskId, speedSelect.value);
    const prev = all[key];
    const better = isBetter(mode, rec, prev);
    if (better) { all[key] = rec; saveBest(all); }
    return { better, prev };
  }

  // ==================== 停止・モード選択画面 ====================
  function stop() {
    if (tickId) { clearInterval(tickId); tickId = null; }
    if (advanceId) { clearTimeout(advanceId); advanceId = null; }
  }

  function renderSetup() {
    stop();
    state = null;
    setupEl.classList.remove("hidden");
    area.innerHTML = "";
    modeGrid.innerHTML = "";
    const best = loadBest();
    MODES.forEach(m => {
      const b = best[bestKey(m.key, taskSelect.value, speedSelect.value)];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-mode-card";
      btn.innerHTML = `
        <div class="qm-name">${m.name}</div>
        <div class="qm-desc">${m.desc}</div>
        <div class="qm-best">${esc(bestText(m.key, b))}</div>
      `;
      btn.addEventListener("click", () => startMode(m.key));
      modeGrid.appendChild(btn);
    });
  }

  function renderFlowList() {
    const task = getTask(taskSelect.value);
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">流れ一覧：${esc(task.num)} ${esc(task.title)}</span>
          <button class="mini-btn" id="qf-close" type="button">閉じる</button>
        </div>
        ${task.chunks.map(c => `
          <div class="flow-chunk">
            <div class="flow-chunk-head">${esc(c.step)}：${esc(c.title)}（${c.items.length}つ）</div>
            <ol class="flow-items">
              ${c.items.map(i => `<li>${i.isDiff ? `<span class="diff-inline-tag">${esc(i.diffTag)}</span>` : ""}${esc(i.text)}</li>`).join("")}
            </ol>
          </div>`).join("")}
      </div>`;
    document.getElementById("qf-close").addEventListener("click", () => { area.innerHTML = ""; });
    area.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startMode(key) {
    stop();
    lastMode = key;
    setupEl.classList.add("hidden");
    const task = getTask(taskSelect.value);
    if (key === "order") startOrder(task);
    else if (key === "next") startQuestions(key, task, buildNext(task));
    else if (key === "kata") startQuestions(key, null, buildKata());
    else if (key === "missing") startQuestions(key, task, buildMissing(task));
    else if (key === "compare") startQuestions(key, task, buildCompare(task));
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ==================== 問題づくり ====================
  // B 次なに？：はじめから順に「次の項目」を当てる
  function buildNext(task) {
    const items = flatItems(task);
    const qs = [];
    for (let i = 0; i < items.length - 1; i++) {
      const cur = items[i];
      const ans = items[i + 1];
      const near = items.filter((x, j) => j !== i && j !== i + 1 && Math.abs(j - i) <= 4);
      const far = items.filter((x, j) => j !== i && j !== i + 1 && Math.abs(j - i) > 4);
      const wrongs = uniqueTexts(shuffle(near).concat(shuffle(far)), ans.text).slice(0, 3);
      qs.push({
        prompt: `「${cur.text}」の次は？`,
        tag: `${i + 1}→${i + 2}番目（全${items.length}）`,
        choices: shuffle([ans.text, ...wrongs]),
        answer: ans.text,
        hint: ans.hint || "",
        itemId: ans.id
      });
    }
    return qs;
  }

  // C 型えらび：課題ごとの塊の並びを選ぶ（全8課題）
  function buildKata() {
    return shuffle(OSCE_TASKS).map(task => {
      const mids = task.chunks.filter(c => c.step.startsWith("塊")).map(c => c.title);
      const correct = mids.join(" → ");
      const others = Array.from(new Set(OSCE_TASKS.filter(t => t.id !== task.id)
        .flatMap(t => t.chunks.filter(c => c.step.startsWith("塊")).map(c => c.title))
        .filter(t => !mids.includes(t))));
      const cands = new Set([correct]);
      let guard = 0;
      while (cands.size < 3 && guard < 80) {
        guard++;
        let arr;
        if (mids.length >= 3 && Math.random() < 0.6) {
          arr = shuffle(mids);
        } else {
          arr = mids.slice();
          arr[Math.floor(Math.random() * arr.length)] = others[Math.floor(Math.random() * others.length)];
        }
        cands.add(arr.join(" → "));
      }
      return {
        prompt: `${task.num}「${task.title}」の塊の並びは？`,
        tag: task.groupLabel,
        choices: shuffle(Array.from(cands)),
        answer: correct,
        itemId: null
      };
    });
  }

  // D 抜けさがし：塊から1つ抜けた項目を当てる
  function buildMissing(task) {
    const chunks = task.chunks.filter(c => c.items.length >= 2);
    const all = flatItems(task);
    const picks = [];
    chunks.forEach(c => picks.push([c, c.items[Math.floor(Math.random() * c.items.length)]]));
    let guard = 0;
    while (picks.length < 8 && guard < 200) {
      guard++;
      const c = chunks[Math.floor(Math.random() * chunks.length)];
      const it = c.items[Math.floor(Math.random() * c.items.length)];
      if (!picks.some(p => p[1].id === it.id)) picks.push([c, it]);
    }
    return shuffle(picks).slice(0, 8).map(([c, it]) => {
      const listHtml = c.items.map(x => x.id === it.id
        ? `<li class="flow-gap">？？？</li>`
        : `<li>${esc(x.text)}</li>`).join("");
      const wrongs = uniqueTexts(shuffle(all.filter(x => x.chunkTitle !== c.title)), it.text).slice(0, 3);
      return {
        prompt: `塊「${c.title}」で抜けている項目は？`,
        tag: task.num,
        sub: `<ol class="flow-items compact">${listHtml}</ol>`,
        choices: shuffle([it.text, ...wrongs]),
        answer: it.text,
        hint: it.hint || "",
        itemId: it.id
      };
    });
  }

  // E 課題くらべ：「Yではやらず、Xでやるのは？」
  function buildCompare(task) {
    const qs = [];
    const make = (X, Y) => {
      const xItems = flatItems(X);
      const yItems = flatItems(Y);
      const xNorm = new Set(xItems.map(i => normText(i.text)));
      const yNorm = new Set(yItems.map(i => normText(i.text)));
      xItems.forEach(it => {
        if (!it.isDiff) return;
        const own = owners(it);
        if (!own || own.includes(taskNo(Y))) return;
        if (yNorm.has(normText(it.text))) return;
        const common = yItems.filter(y => xNorm.has(normText(y.text)));
        const yOnly = yItems.filter(y => !xNorm.has(normText(y.text)));
        const wrongs = uniqueTexts(shuffle(common).concat(shuffle(yOnly)), it.text).slice(0, 3);
        if (wrongs.length < 3) return;
        qs.push({
          prompt: `${Y.num}（${Y.title}）ではやらず、${X.num}（${X.title}）でやるのは？`,
          tag: `${X.num} と ${Y.num}`,
          choices: shuffle([it.text, ...wrongs]),
          answer: it.text,
          hint: it.hint || "",
          itemId: it.id
        });
      });
    };
    (PARTNERS[task.id] || []).map(findTask).filter(Boolean).forEach(P => {
      make(task, P);
      make(P, task);
    });
    return shuffle(qs).slice(0, 8);
  }

  // ==================== A 順番タップ ====================
  function startOrder(task) {
    const items = flatItems(task);
    state = { mode: "order", task, items, pos: 0, misses: 0, missedIds: new Set(), start: performance.now() };
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">A 順番タップ：${esc(task.num)} ${esc(task.title)}</span>
          <button class="mini-btn" id="q-quit" type="button">やめる</button>
        </div>
        <div class="quiz-stats">
          <span id="q-progress">0 / ${items.length}</span>
          <span id="q-clock">0.0秒</span>
          <span id="q-miss">ミス 0</span>
        </div>
        <div class="order-next" id="q-next-hint"></div>
        <div class="order-done" id="q-done-list"></div>
        <div class="order-grid" id="q-order-grid"></div>
      </div>`;
    document.getElementById("q-quit").addEventListener("click", renderSetup);

    const grid = document.getElementById("q-order-grid");
    const hintEl = document.getElementById("q-next-hint");
    const doneEl = document.getElementById("q-done-list");
    const placed = [];

    function updateHint() {
      const it = items[state.pos];
      hintEl.textContent = `${state.pos + 1}番目はどれ？（いま：${it.chunkStep} ${it.chunkTitle} ${it.idxInChunk + 1}/${it.chunkLen}）`;
    }

    shuffle(items).forEach(it => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "order-btn";
      btn.textContent = it.text;
      btn.addEventListener("click", () => {
        if (!state || state.mode !== "order") return;
        const expected = items[state.pos];
        if (it.id === expected.id) {
          btn.remove();
          placed.push(it.text);
          state.pos++;
          document.getElementById("q-progress").textContent = `${state.pos} / ${items.length}`;
          doneEl.innerHTML = placed.slice(-3).map(t => `<div>✓ ${esc(t)}</div>`).join("");
          if (state.pos >= items.length) finishOrder();
          else updateHint();
        } else {
          state.misses++;
          state.missedIds.add(expected.id);
          document.getElementById("q-miss").textContent = `ミス ${state.misses}`;
          btn.classList.remove("shake");
          void btn.offsetWidth;
          btn.classList.add("shake");
        }
      });
      grid.appendChild(btn);
    });
    updateHint();

    tickId = setInterval(() => {
      const el = document.getElementById("q-clock");
      if (el && state) el.textContent = fmtMs(performance.now() - state.start);
    }, 100);
  }

  function finishOrder() {
    stop();
    const timeMs = performance.now() - state.start;
    const penaltyMs = timeMs + state.misses * 3000;
    const rec = { timeMs, penaltyMs, misses: state.misses, total: state.items.length };
    const { better, prev } = recordBest("order", state.task.id, rec);
    const rows = state.items.map((it, i) => {
      const miss = state.missedIds.has(it.id);
      return `
        <div class="result-row ${miss ? "ng" : "ok"}">
          <span class="r-mark">${miss ? "× 迷った" : "○"}</span>
          <div class="r-body"><div class="r-q">${i + 1}. ${esc(it.text)}</div><div class="r-a">${esc(it.chunkTitle)}</div></div>
        </div>`;
    }).join("");
    renderResult({
      title: `A 順番タップ：${state.task.num} ${state.task.title}`,
      scoreLine: `${fmtMs(timeMs)}　ミス ${state.misses}回`,
      subLine: `ミス1回＝3秒の加算で ${fmtMs(penaltyMs)}`,
      better, prevText: bestText("order", prev),
      rows, weakIds: Array.from(state.missedIds)
    });
  }

  // ==================== B〜E 共通の4択ランナー ====================
  function startQuestions(modeKey, task, qs) {
    if (!qs.length) {
      area.innerHTML = `
        <div class="empty-state">
          <strong>この課題では出せる問題がありません</strong>
          別の課題かモードを選んでください。
          <div style="margin-top:10px;"><button class="mini-btn" id="q-empty-back" type="button">モードを選び直す</button></div>
        </div>`;
      document.getElementById("q-empty-back").addEventListener("click", renderSetup);
      return;
    }
    const base = SPEED_SEC[speedSelect.value];
    const limitSec = base ? Math.round(base * (LIMIT_RATE[modeKey] || 1)) : 0;
    state = { mode: modeKey, task, qs, idx: 0, limitSec, recall: isRecallMode(modeKey), log: [] };
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.qs[state.idx];
    const m = MODES.find(x => x.key === state.mode);
    const usedMs = state.log.reduce((s, l) => s + l.ms, 0);
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">${m.name}　${state.idx + 1} / ${state.qs.length}</span>
          <button class="mini-btn" id="q-quit" type="button">やめる</button>
        </div>
        <div class="quiz-stats">
          <span>${esc(q.tag || "")}${state.recall ? "・自己判定" : ""}</span>
          <span id="q-clock">${fmtMs(usedMs)}</span>
          <span>正解 ${state.log.filter(l => l.ok).length}</span>
        </div>
        ${state.limitSec ? `<div class="q-timebar"><div class="q-timebar-fill" id="q-timebar"></div></div>` : ""}
        <div class="quiz-q">${esc(q.prompt)}</div>
        ${q.sub || ""}
        <div class="quiz-choices" id="q-choices"></div>
      </div>`;
    document.getElementById("q-quit").addEventListener("click", renderSetup);

    const choicesEl = document.getElementById("q-choices");
    const qStart = performance.now();

    if (state.recall) {
      let revealed = false;
      let elapsedMs = 0;

      choicesEl.innerHTML = `
        <p class="recall-prompt">頭で思い浮かべたら（または声に出したら）押してください</p>
        <button class="timer-btn primary recall-reveal-btn" id="q-reveal-btn" type="button">答えを見る</button>
      `;

      function revealAnswer(timedOut) {
        if (revealed) return;
        revealed = true;
        stop();
        elapsedMs = Math.min(performance.now() - qStart, state.limitSec ? state.limitSec * 1000 : Infinity);
        const hintHtml = q.hint ? `<div class="recall-answer-hint">言い方例：${esc(q.hint)}</div>` : "";
        choicesEl.innerHTML = `
          <div class="recall-answer-box">
            <div class="recall-answer-label">${timedOut ? "時間切れ！ 正解はこちら" : "正解"}</div>
            <div class="recall-answer-text">${esc(q.answer)}</div>
            ${hintHtml}
          </div>
          <div class="recall-judge-row">
            <button class="recall-judge-btn ok" id="q-self-ok" type="button">○ 言えた（次へ）</button>
            <button class="recall-judge-btn ng" id="q-self-ng" type="button">× 言えなかった（次へ）</button>
          </div>
        `;
        document.getElementById("q-self-ok").addEventListener("click", () => {
          state.log.push({ q, choice: "○ 言えた", ok: true, timedOut, ms: elapsedMs });
          state.idx++;
          if (state.idx >= state.qs.length) finishQuestions();
          else renderQuestion();
        });
        document.getElementById("q-self-ng").addEventListener("click", () => {
          state.log.push({ q, choice: "× 言えなかった", ok: false, timedOut, ms: elapsedMs });
          state.idx++;
          if (state.idx >= state.qs.length) finishQuestions();
          else renderQuestion();
        });
      }

      document.getElementById("q-reveal-btn").addEventListener("click", () => revealAnswer(false));

      tickId = setInterval(() => {
        const el = performance.now() - qStart;
        const clock = document.getElementById("q-clock");
        if (clock) clock.textContent = fmtMs(usedMs + el);
        if (state.limitSec) {
          const limitMs = state.limitSec * 1000;
          const rest = Math.max(0, 1 - el / limitMs);
          const bar = document.getElementById("q-timebar");
          if (bar) {
            bar.style.width = `${rest * 100}%`;
            bar.classList.toggle("warn", rest < 0.34);
          }
          if (el >= limitMs) revealAnswer(true);
        }
      }, 50);
      return;
    }

    let answered = false;
    const buttons = [];

    function answer(choice) {
      if (answered) return;
      answered = true;
      stop();
      const ms = Math.min(performance.now() - qStart, state.limitSec ? state.limitSec * 1000 : Infinity);
      const ok = choice === q.answer;
      buttons.forEach(({ btn, text }) => {
        if (text === q.answer) {
          btn.classList.add("is-correct");
          btn.textContent = `○ ${text}`;
        } else if (text === choice) {
          btn.classList.add("is-wrong");
          btn.textContent = `× ${text}`;
        }
        btn.disabled = true;
      });
      state.log.push({ q, choice, ok, timedOut: choice === null, ms });
      advanceId = setTimeout(() => {
        state.idx++;
        if (state.idx >= state.qs.length) finishQuestions();
        else renderQuestion();
      }, ok ? 450 : 1400);
    }

    q.choices.forEach(text => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-choice-btn";
      btn.textContent = text;
      btn.addEventListener("click", () => answer(text));
      choicesEl.appendChild(btn);
      buttons.push({ btn, text });
    });

    tickId = setInterval(() => {
      const el = performance.now() - qStart;
      const clock = document.getElementById("q-clock");
      if (clock) clock.textContent = fmtMs(usedMs + el);
      if (state.limitSec) {
        const limitMs = state.limitSec * 1000;
        const rest = Math.max(0, 1 - el / limitMs);
        const bar = document.getElementById("q-timebar");
        if (bar) {
          bar.style.width = `${rest * 100}%`;
          bar.classList.toggle("warn", rest < 0.34);
        }
        if (el >= limitMs) answer(null);
      }
    }, 50);
  }

  function finishQuestions() {
    stop();
    const correct = state.log.filter(l => l.ok).length;
    const total = state.log.length;
    const timeMs = state.log.reduce((s, l) => s + l.ms, 0);
    const taskId = state.task ? state.task.id : "all";
    const { better, prev } = recordBest(state.mode, taskId, { correct, total, timeMs });
    const m = MODES.find(x => x.key === state.mode);
    const rows = state.log.map(l => `
      <div class="result-row ${l.ok ? "ok" : "ng"}">
        <span class="r-mark">${l.ok ? "○" : (l.timedOut ? "× 時間切れ" : "×")}</span>
        <div class="r-body">
          <div class="r-q">${esc(l.q.prompt)}</div>
          <div class="r-a">正解：${esc(l.q.answer)}</div>
          ${!l.ok && l.choice ? `<div class="r-y">あなた：${esc(l.choice)}</div>` : ""}
        </div>
        <span class="r-time">${fmtMs(l.ms)}</span>
      </div>`).join("");
    const weakIds = state.log.filter(l => !l.ok && l.q.itemId).map(l => l.q.itemId);
    renderResult({
      title: `${m.name}：${state.task ? `${state.task.num} ${state.task.title}` : "全8課題"}`,
      scoreLine: `${correct} / ${total} 問正解　${fmtMs(timeMs)}`,
      subLine: `1問あたり ${fmtMs(timeMs / Math.max(1, total))}`,
      better, prevText: bestText(state.mode, prev),
      rows, weakIds
    });
  }

  function renderResult({ title, scoreLine, subLine, better, prevText, rows, weakIds }) {
    const uniqWeak = Array.from(new Set(weakIds));
    area.innerHTML = `
      <div class="quiz-result-card">
        <div class="quiz-num">${esc(title)}</div>
        <div class="quiz-score-big">${esc(scoreLine)}</div>
        <div class="quiz-explain">${esc(subLine)}</div>
        ${better ? `<div class="best-badge">★ 自己ベスト更新！</div>` : `<div class="best-prev">これまでの${esc(prevText)}</div>`}
        <div class="quiz-result-actions">
          ${uniqWeak.length ? `<button class="mini-btn danger-outline" id="qr-weak" type="button">間違えた項目を弱点へ（${uniqWeak.length}件）</button>` : ""}
          <button class="mini-btn" id="qr-modes" type="button">モードを選び直す</button>
          <button class="timer-btn primary" id="qr-retry" type="button">もう1回</button>
        </div>
        <h4 class="result-heading">全問の一覧</h4>
        <div class="result-list">${rows}</div>
      </div>`;
    const weakBtn = document.getElementById("qr-weak");
    if (weakBtn) {
      weakBtn.addEventListener("click", () => {
        let added = 0;
        uniqWeak.forEach(id => { if (!weakSet.has(id)) { weakSet.add(id); added++; } });
        saveWeakSet();
        showToast(added > 0 ? `${added}件を弱点に保存しました` : "すでに弱点に登録済みです");
      });
    }
    document.getElementById("qr-modes").addEventListener("click", renderSetup);
    document.getElementById("qr-retry").addEventListener("click", () => startMode(lastMode));
  }

  // ==================== 初期化 ====================
  OSCE_TASKS.forEach(t => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = `${t.num} ${t.title}`;
    taskSelect.appendChild(opt);
  });
  taskSelect.addEventListener("change", renderSetup);
  speedSelect.addEventListener("change", renderSetup);
  if (answerSelect) answerSelect.addEventListener("change", renderSetup);
  listBtn.addEventListener("click", renderFlowList);
  ["brand-home", "nav-weak-btn", "btn-test-back"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", stop);
  });

  window.OSCEQuiz = {
    stop,
    reset: renderSetup,
    setTask(id) {
      if (id && findTask(id)) taskSelect.value = id;
      renderSetup();
    }
  };

  renderSetup();

  const params = new URLSearchParams(location.search);
  if (params.get("task") && findTask(params.get("task"))) {
    taskSelect.value = params.get("task");
    renderSetup();
  }

  // 自動チェック用（?selftest=1）：全課題・全モードの問題を作って検査
  if (params.get("selftest") === "1") {
    const report = { errors: [], counts: {} };
    const check = (label, qs, nChoices) => {
      report.counts[label] = qs.length;
      if (!qs.length) report.errors.push(`${label}: 問題0件`);
      qs.forEach((q, i) => {
        if (q.choices.length !== nChoices) report.errors.push(`${label}#${i}: 選択肢${q.choices.length}個`);
        if (new Set(q.choices).size !== q.choices.length) report.errors.push(`${label}#${i}: 選択肢が重複`);
        if (!q.choices.includes(q.answer)) report.errors.push(`${label}#${i}: 正解が選択肢にない`);
      });
    };
    for (let r = 0; r < 20; r++) {
      OSCE_TASKS.forEach(t => {
        check(`next:${t.id}`, buildNext(t), 4);
        check(`missing:${t.id}`, buildMissing(t), 4);
        check(`compare:${t.id}`, buildCompare(t), 4);
      });
      check("kata:all", buildKata(), 3);
    }
    // E の正解が相手の課題に本当に無いかを確認
    OSCE_TASKS.forEach(t => {
      buildCompare(t).forEach((q, i) => {
        const m = q.prompt.match(/^(課題 \d)（.*?）ではやらず、(課題 \d)/);
        const Y = OSCE_TASKS.find(x => x.num === m[1]);
        const X = OSCE_TASKS.find(x => x.num === m[2]);
        if (flatItems(Y).some(y => normText(y.text) === normText(q.answer))) report.errors.push(`compare:${t.id}#${i}: 正解が相手課題にもある`);
        if (!flatItems(X).some(x => x.text === q.answer)) report.errors.push(`compare:${t.id}#${i}: 正解が元課題にない`);
      });
    });
    const pre = document.createElement("pre");
    pre.id = "selftest";
    pre.textContent = JSON.stringify(report);
    document.body.appendChild(pre);
  }

  if (params.get("qmode")) startMode(params.get("qmode"));
})();
