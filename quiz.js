// スピード小テスト（① 1分フラッシュ / ② 抜けさがし の2モード）
(function () {
  const BEST_KEY = "osce_best_v3";
  const MODES = [
    {
      key: "flash",
      name: "① 1分フラッシュ（おすすめ）",
      desc: "塊や「違い」のお題が次々出る。頭で全部思い浮かべて、抜けた項目だけチェック"
    },
    {
      key: "missing",
      name: "② 抜けさがし（スキマ時間用）",
      desc: "塊や流れの中で1つだけ「？？？」になった項目を当てる（自己判定・4択を選べる）"
    }
  ];

  // モードごとの直近の設定
  const modeOpts = {
    flash: { scope: "all", speed: "normal" },
    missing: { scope: "task", answer: "recall", speed: "normal" }
  };

  const FLASH_SEC = { slow: 0, normal: 12, real: 8 };
  const MISSING_SEC = { slow: 0, normal: 6, real: 3 };

  const taskSelect = document.getElementById("quiz-task-select");
  const listBtn = document.getElementById("quiz-list-btn");
  const setupEl = document.getElementById("quiz-setup");
  const modeGrid = document.getElementById("quiz-mode-grid");
  const area = document.getElementById("quiz-area");

  let state = null;
  let lastMode = null;
  let isFlowListOpen = false;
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
  function flatItems(task) {
    const out = [];
    task.chunks.forEach(c => c.items.forEach(i => out.push(Object.assign({}, i, { chunkTitle: c.title, chunkStep: c.step }))));
    return out;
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

  // ==================== 自己ベスト（端末保存） ====================
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; }
  }
  function saveBest(obj) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(obj)); } catch {}
  }
  function bestKey(mode, taskId, opt) {
    const sc = opt.scope === "all" ? "all" : taskId;
    if (mode === "flash") return `flash:${sc}:${opt.speed}`;
    return `missing:${sc}:${opt.speed}:${opt.answer}`;
  }
  function isBetter(a, b) {
    if (a.correct <= 0) return false;
    if (!b) return true;
    const rateA = a.correct / Math.max(1, a.total);
    const rateB = b.correct / Math.max(1, b.total);
    if (rateA !== rateB) return rateA > rateB;
    return a.timeMs < b.timeMs;
  }
  function bestText(b) {
    if (!b) return "記録なし";
    const pct = Math.round((b.correct / Math.max(1, b.total)) * 100);
    return `自己ベスト ${b.correct}/${b.total}（${pct}%）・${fmtMs(b.timeMs)}`;
  }
  function recordBest(mode, taskId, opt, rec) {
    const all = loadBest();
    const key = bestKey(mode, taskId, opt);
    const prev = all[key];
    const isFirstRecord = !prev && rec.correct > 0;
    const better = Boolean(prev) && isBetter(rec, prev);
    if (isFirstRecord || better) {
      all[key] = rec;
      saveBest(all);
    }
    return { better, isFirstRecord, prev };
  }

  // ==================== 停止・モード選択画面 ====================
  function stop() {
    if (tickId) { clearInterval(tickId); tickId = null; }
    if (advanceId) { clearTimeout(advanceId); advanceId = null; }
  }

  function renderSetup(keepFlowOpen) {
    stop();
    state = null;
    setupEl.classList.remove("hidden");
    if (!keepFlowOpen) {
      isFlowListOpen = false;
      area.innerHTML = "";
    }
    modeGrid.innerHTML = "";
    const best = loadBest();

    MODES.forEach(m => {
      const opt = modeOpts[m.key];
      const scopeHint = opt.scope === "all" ? "［全8課題ランダム］" : `［${getTask(taskSelect.value).num}］`;
      const b = best[bestKey(m.key, taskSelect.value, opt)];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-mode-card";
      btn.innerHTML = `
        <div class="qm-name">${m.name}</div>
        <div class="qm-desc">${m.desc}</div>
        <div class="qm-best">${esc(scopeHint)} ${esc(bestText(b))}</div>
      `;
      btn.addEventListener("click", () => renderModeConfig(m.key));
      modeGrid.appendChild(btn);
    });

    if (keepFlowOpen && isFlowListOpen) {
      renderFlowList(false);
    }
  }

  // ==================== モード別設定画面 ====================
  function renderModeConfig(modeKey) {
    const m = MODES.find(x => x.key === modeKey);
    if (!m) {
      renderSetup();
      return;
    }
    stop();
    isFlowListOpen = false;
    lastMode = modeKey;
    setupEl.classList.add("hidden");
    const opt = modeOpts[modeKey];
    const best = loadBest();

    const scopeRow = `
      <div class="cfg-group">
        <div class="cfg-label">出題範囲</div>
        <div class="cfg-pills" id="cfg-scope-pills">
          <button type="button" class="cfg-pill ${opt.scope === "all" ? "active" : ""}" data-val="all">全8課題からランダム</button>
          <button type="button" class="cfg-pill ${opt.scope === "task" ? "active" : ""}" data-val="task">選んだ1課題だけ</button>
        </div>
      </div>
      <div class="cfg-group ${opt.scope === "all" ? "hidden" : ""}" id="cfg-task-wrap">
        <label class="cfg-label" for="cfg-task">対象課題</label>
        <select id="cfg-task" class="app-select">
          ${OSCE_TASKS.map(t => `<option value="${t.id}" ${t.id === taskSelect.value ? "selected" : ""}>${esc(t.num)} ${esc(t.title)}</option>`).join("")}
        </select>
      </div>`;

    const answerRow = modeKey === "missing" ? `
      <div class="cfg-group">
        <div class="cfg-label">問題の答え方</div>
        <div class="cfg-pills" id="cfg-answer-pills">
          <button type="button" class="cfg-pill ${opt.answer === "recall" ? "active" : ""}" data-val="recall">頭で思い浮かべて自己判定</button>
          <button type="button" class="cfg-pill ${opt.answer === "choice" ? "active" : ""}" data-val="choice">4択で選ぶ</button>
        </div>
      </div>` : "";

    const speedLabels = modeKey === "flash"
      ? ["ふつう（1問12秒）", "本番（1問8秒）", "制限なし"]
      : ["ふつう（約6秒）", "本番（約3秒）", "制限なし"];

    const speedRow = `
      <div class="cfg-group">
        <div class="cfg-label">1問あたりの制限時間</div>
        <div class="cfg-pills" id="cfg-speed-pills">
          <button type="button" class="cfg-pill ${opt.speed === "normal" ? "active" : ""}" data-val="normal">${speedLabels[0]}</button>
          <button type="button" class="cfg-pill ${opt.speed === "real" ? "active" : ""}" data-val="real">${speedLabels[1]}</button>
          <button type="button" class="cfg-pill ${opt.speed === "slow" ? "active" : ""}" data-val="slow">${speedLabels[2]}</button>
        </div>
      </div>`;

    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <button class="quit-btn" id="cfg-back" type="button">← モード一覧へ</button>
          <span class="quiz-num">${esc(m.name)}</span>
        </div>
        <p class="cfg-desc">${esc(m.desc)}</p>
        ${scopeRow}
        ${answerRow}
        ${speedRow}
        <div class="cfg-best" id="cfg-best-text"></div>
        <button class="timer-btn primary cfg-start-btn" id="cfg-start" type="button">この設定でスタート</button>
      </div>
    `;

    function updateBestLine() {
      const taskWrap = document.getElementById("cfg-task-wrap");
      if (taskWrap) taskWrap.classList.toggle("hidden", opt.scope === "all");
      const curTaskId = opt.scope === "all" ? "all" : document.getElementById("cfg-task").value;
      const b = best[bestKey(modeKey, curTaskId, opt)];
      document.getElementById("cfg-best-text").textContent = bestText(b);
    }

    document.getElementById("cfg-back").addEventListener("click", () => renderSetup(false));
    const sel = document.getElementById("cfg-task");
    sel.addEventListener("change", () => {
      taskSelect.value = sel.value;
      if (typeof window.__osceSyncTestTask === "function") {
        window.__osceSyncTestTask(sel.value, "quiz");
      }
      updateBestLine();
    });

    function bindPills(containerId, prop) {
      const wrap = document.getElementById(containerId);
      if (!wrap) return;
      wrap.querySelectorAll(".cfg-pill").forEach(btn => {
        btn.addEventListener("click", () => {
          opt[prop] = btn.dataset.val;
          wrap.querySelectorAll(".cfg-pill").forEach(b => b.classList.toggle("active", b === btn));
          updateBestLine();
        });
      });
    }
    bindPills("cfg-scope-pills", "scope");
    bindPills("cfg-answer-pills", "answer");
    bindPills("cfg-speed-pills", "speed");
    updateBestLine();

    document.getElementById("cfg-start").addEventListener("click", () => startMode(modeKey));
    window.scrollTo(0, 0);
  }

  function renderFlowList(shouldScroll) {
    isFlowListOpen = true;
    const task = getTask(taskSelect.value);
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">流れ一覧：${esc(task.num)} ${esc(task.title)}</span>
          <button class="quit-btn" id="qf-close" type="button">✕ 閉じる</button>
        </div>
        ${task.chunks.map(c => `
          <div class="flow-chunk">
            <div class="flow-chunk-head">${esc(c.step)}：${esc(c.title)}（${c.items.length}つ）</div>
            <ol class="flow-items">
              ${c.items.map(i => `<li>${i.isDiff ? `<span class="diff-inline-tag">${esc(i.diffTag)}</span>` : ""}${esc(i.text)}</li>`).join("")}
            </ol>
          </div>`).join("")}
      </div>`;
    document.getElementById("qf-close").addEventListener("click", () => {
      isFlowListOpen = false;
      area.innerHTML = "";
    });
    if (shouldScroll !== false) {
      area.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function startMode(key) {
    if (!MODES.some(x => x.key === key)) {
      renderSetup(false);
      return;
    }
    stop();
    isFlowListOpen = false;
    lastMode = key;
    setupEl.classList.add("hidden");
    const opt = Object.assign({}, modeOpts[key]);
    const task = opt.scope === "all" ? null : getTask(taskSelect.value);
    if (key === "flash") startFlash(task, opt);
    else if (key === "missing") startMissing(task, opt);
    window.scrollTo(0, 0);
  }

  // ==================== ① 1分フラッシュ（全159項目・1項目塊も網羅） ====================
  function buildFlashCards(task) {
    const targetTasks = task ? [task] : OSCE_TASKS;
    const cards = [];

    targetTasks.forEach(t => {
      t.chunks.forEach((c, cIdx) => {
        if (c.items.length >= 2) {
          cards.push({
            taskNum: t.num,
            taskTitle: t.title,
            tag: `${t.num}・${c.step}`,
            title: `${c.title}（${c.items.length}つ）`,
            items: c.items
          });
        } else if (c.items.length === 1) {
          // 1項目塊（気持ち・生活習慣）は見出しでネタバレしないよう前後の流れから問う
          const prevChunk = t.chunks[cIdx - 1];
          const nextChunk = t.chunks[cIdx + 1];
          const contextLabel = prevChunk && nextChunk
            ? `「${prevChunk.title}」と「${nextChunk.title}」の間にある【${c.step}】（1つ）`
            : `【${c.step}】（1つ）`;
          cards.push({
            taskNum: t.num,
            taskTitle: t.title,
            tag: `${t.num}・${c.step}（抜けやすい1項目）`,
            title: contextLabel,
            items: c.items
          });
        }
      });

      // この課題だけの違い（2つ以上ある課題は違い総まとめカードも追加）
      const diffs = flatItems(t).filter(i => i.isDiff);
      if (diffs.length >= 2) {
        cards.push({
          taskNum: t.num,
          taskTitle: t.title,
          tag: `${t.num}・★違いまとめ`,
          title: `★この課題の追加・注目ポイント（${diffs.length}つ）`,
          items: diffs
        });
      }
    });

    const shuffled = shuffle(cards);
    return task ? shuffled : shuffled.slice(0, 5); // 全課題ランダムは1分で終わる5問
  }

  function startFlash(task, opt) {
    const cards = buildFlashCards(task);
    const limitSec = FLASH_SEC[opt.speed] || 0;
    state = { mode: "flash", task, opt, cards, idx: 0, limitSec, log: [] };
    renderFlashCard();
  }

  function renderFlashCard() {
    const card = state.cards[state.idx];
    const usedMs = state.log.reduce((s, l) => s + l.ms, 0);
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">① 1分フラッシュ　${state.idx + 1} / ${state.cards.length}</span>
          <button class="quit-btn" id="q-quit" type="button">✕ やめる</button>
        </div>
        <div class="quiz-stats">
          <span>${esc(card.tag)}</span>
          <span id="q-clock">${fmtMs(usedMs)}</span>
          <span>お題 ${card.items.length}項目</span>
        </div>
        ${state.limitSec ? `<div class="q-timebar"><div class="q-timebar-fill" id="q-timebar"></div></div>` : ""}
        <div class="flash-prompt-box">
          <div class="flash-task-name">${esc(card.taskNum)} ${esc(card.taskTitle)}</div>
          <div class="flash-title">${esc(card.title)}</div>
          <p class="recall-prompt" style="margin-top:8px;">頭の中で全部思い浮かべたら（または声に出したら）押してください</p>
        </div>
        <div id="flash-body">
          <button class="timer-btn primary recall-reveal-btn" id="f-reveal-btn" type="button">答えを見る</button>
        </div>
      </div>`;

    document.getElementById("q-quit").addEventListener("click", () => renderModeConfig("flash"));

    const qStart = performance.now();
    let revealed = false;

    function reveal(timedOut) {
      if (revealed) return;
      revealed = true;
      stop();
      const elapsedMs = Math.min(performance.now() - qStart, state.limitSec ? state.limitSec * 1000 : Infinity);
      const missedSet = new Set();
      const bodyEl = document.getElementById("flash-body");

      bodyEl.innerHTML = `
        <div class="flash-guide">${timedOut ? "時間切れ！" : ""}言えなかった・抜けた項目だけタップしてください（全部言えたらそのまま次へ）</div>
        <div class="flash-check-list" id="f-check-list"></div>
        <button class="timer-btn primary recall-reveal-btn" id="f-next-btn" type="button" style="margin-top:12px;">
          ${state.idx + 1 < state.cards.length ? "チェック完了 → 次の問題へ" : "チェック完了 → 結果を見る"}
        </button>
      `;

      const listEl = document.getElementById("f-check-list");
      card.items.forEach(item => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "flash-item-btn";
        const diffTag = item.isDiff ? `<span class="diff-inline-tag">${esc(item.diffTag)}</span>` : "";
        btn.innerHTML = `
          <span class="f-status">○ 言えた</span>
          <div class="f-text-wrap">
            <div class="f-text">${diffTag}${esc(item.text)}</div>
            <div class="f-hint">言い方例：${esc(item.hint)}</div>
          </div>
        `;
        btn.addEventListener("click", () => {
          const isMiss = btn.classList.toggle("is-miss");
          const st = btn.querySelector(".f-status");
          if (isMiss) {
            missedSet.add(item.id);
            st.textContent = "× 抜けた";
          } else {
            missedSet.delete(item.id);
            st.textContent = "○ 言えた";
          }
        });
        listEl.appendChild(btn);
      });

      document.getElementById("f-next-btn").addEventListener("click", () => {
        state.log.push({ card, missedIds: Array.from(missedSet), ms: elapsedMs });
        state.idx++;
        if (state.idx >= state.cards.length) finishFlash();
        else renderFlashCard();
      });
    }

    document.getElementById("f-reveal-btn").addEventListener("click", () => reveal(false));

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
        if (el >= limitMs) reveal(true);
      }
    }, 50);
  }

  function finishFlash() {
    stop();
    let totalItems = 0;
    let missedTotal = 0;
    const weakIds = [];
    const rows = [];

    state.log.forEach(entry => {
      const missSet = new Set(entry.missedIds);
      entry.card.items.forEach(item => {
        totalItems++;
        const isMiss = missSet.has(item.id);
        if (isMiss) {
          missedTotal++;
          weakIds.push(item.id);
        }
        rows.push(`
          <div class="result-row ${isMiss ? "ng" : "ok"}">
            <span class="r-mark">${isMiss ? "× 抜けた" : "○"}</span>
            <div class="r-body">
              <div class="r-q">${esc(item.text)}</div>
              <div class="r-a">${esc(entry.card.tag)}：${esc(entry.card.title)}</div>
            </div>
          </div>
        `);
      });
    });

    const correct = totalItems - missedTotal;
    const pct = Math.round((correct / Math.max(1, totalItems)) * 100);
    const timeMs = state.log.reduce((s, l) => s + l.ms, 0);
    const taskId = state.task ? state.task.id : "all";
    const { better, isFirstRecord, prev } = recordBest("flash", taskId, state.opt, { correct, total: totalItems, timeMs });

    renderResult({
      title: `① 1分フラッシュ：${state.task ? `${state.task.num} ${state.task.title}` : "全8課題ランダム"}`,
      scoreLine: `${correct} / ${totalItems} チェック言えた（${pct}%）`,
      subLine: `合計 ${fmtMs(timeMs)}（${state.log.length}お題）`,
      better, isFirstRecord, prevText: bestText(prev),
      rows: rows.join(""),
      weakIds
    });
  }

  // ==================== ② 抜けさがし（全159項目・1項目塊も前後の流れから出題） ====================
  function buildMissingQuestions(task) {
    const targetTasks = task ? [task] : OSCE_TASKS;
    const pool = [];

    targetTasks.forEach(t => {
      const all = flatItems(t);
      t.chunks.forEach((c, cIdx) => {
        if (c.items.length >= 2) {
          c.items.forEach(it => {
            const listHtml = c.items.map(x => x.id === it.id
              ? `<li class="flow-gap">？？？</li>`
              : `<li>${esc(x.text)}</li>`).join("");
            const wrongs = uniqueTexts(shuffle(all.filter(x => x.chunkTitle !== c.title)), it.text).slice(0, 3);
            pool.push({
              prompt: `${t.num}「${t.title}」の塊【${c.title}】で抜けている項目は？`,
              tag: `${t.num}・${c.title}`,
              sub: `<ol class="flow-items compact">${listHtml}</ol>`,
              choices: shuffle([it.text, ...wrongs]),
              answer: it.text,
              hint: it.hint || "",
              itemId: it.id
            });
          });
        } else if (c.items.length === 1) {
          // 1項目塊（気持ち・生活習慣）は前後の塊の流れの中で「？？？」として出題
          const it = c.items[0];
          const prevChunk = t.chunks[cIdx - 1];
          const nextChunk = t.chunks[cIdx + 1];
          const flowRows = [];
          if (prevChunk) {
            const lastPrev = prevChunk.items[prevChunk.items.length - 1];
            flowRows.push(`<li>［${esc(prevChunk.step)}：${esc(prevChunk.title)}］${esc(lastPrev.text)}</li>`);
          }
          flowRows.push(`<li class="flow-gap">［${esc(c.step)}］？？？</li>`);
          if (nextChunk) {
            const firstNext = nextChunk.items[0];
            flowRows.push(`<li>［${esc(nextChunk.step)}：${esc(nextChunk.title)}］${esc(firstNext.text)}</li>`);
          }
          const wrongs = uniqueTexts(shuffle(all.filter(x => x.id !== it.id)), it.text).slice(0, 3);
          pool.push({
            prompt: `${t.num}「${t.title}」の流れで【${c.step}】に入る項目は？`,
            tag: `${t.num}・${c.step}の流れ`,
            sub: `<ol class="flow-items compact">${flowRows.join("")}</ol>`,
            choices: shuffle([it.text, ...wrongs]),
            answer: it.text,
            hint: it.hint || "",
            itemId: it.id
          });
        }
      });
    });

    return shuffle(pool).slice(0, 8);
  }

  function startMissing(task, opt) {
    const qs = buildMissingQuestions(task);
    const limitSec = MISSING_SEC[opt.speed] || 0;
    state = { mode: "missing", task, opt, qs, idx: 0, limitSec, recall: opt.answer === "recall", log: [] };
    renderMissingQuestion();
  }

  function renderMissingQuestion() {
    const q = state.qs[state.idx];
    const usedMs = state.log.reduce((s, l) => s + l.ms, 0);
    area.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-play-head">
          <span class="quiz-num">② 抜けさがし　${state.idx + 1} / ${state.qs.length}</span>
          <button class="quit-btn" id="q-quit" type="button">✕ やめる</button>
        </div>
        <div class="quiz-stats">
          <span>${esc(q.tag)}${state.recall ? "・自己判定" : "・4択"}</span>
          <span id="q-clock">${fmtMs(usedMs)}</span>
          <span>正解 ${state.log.filter(l => l.ok).length}</span>
        </div>
        ${state.limitSec ? `<div class="q-timebar"><div class="q-timebar-fill" id="q-timebar"></div></div>` : ""}
        <div class="quiz-q">${esc(q.prompt)}</div>
        ${q.sub}
        <div class="quiz-choices" id="q-choices"></div>
      </div>`;
    document.getElementById("q-quit").addEventListener("click", () => renderModeConfig("missing"));

    const choicesEl = document.getElementById("q-choices");
    const qStart = performance.now();

    if (state.recall) {
      let revealed = false;
      choicesEl.innerHTML = `
        <p class="recall-prompt">頭で思い浮かべたら（または声に出したら）押してください</p>
        <button class="timer-btn primary recall-reveal-btn" id="q-reveal-btn" type="button">答えを見る</button>
      `;

      function revealAnswer(timedOut) {
        if (revealed) return;
        revealed = true;
        stop();
        const elapsedMs = Math.min(performance.now() - qStart, state.limitSec ? state.limitSec * 1000 : Infinity);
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
          if (state.idx >= state.qs.length) finishMissing();
          else renderMissingQuestion();
        });
        document.getElementById("q-self-ng").addEventListener("click", () => {
          state.log.push({ q, choice: "× 言えなかった", ok: false, timedOut, ms: elapsedMs });
          state.idx++;
          if (state.idx >= state.qs.length) finishMissing();
          else renderMissingQuestion();
        });
      }

      document.getElementById("q-reveal-btn").addEventListener("click", () => revealAnswer(false));
      startCountdown(qStart, usedMs, () => revealAnswer(true));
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
        if (state.idx >= state.qs.length) finishMissing();
        else renderMissingQuestion();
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

    startCountdown(qStart, usedMs, () => answer(null));
  }

  function startCountdown(qStart, usedMs, onTimeout) {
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
        if (el >= limitMs) onTimeout();
      }
    }, 50);
  }

  function finishMissing() {
    stop();
    const correct = state.log.filter(l => l.ok).length;
    const total = state.log.length;
    const timeMs = state.log.reduce((s, l) => s + l.ms, 0);
    const taskId = state.task ? state.task.id : "all";
    const { better, isFirstRecord, prev } = recordBest("missing", taskId, state.opt, { correct, total, timeMs });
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
      title: `② 抜けさがし：${state.task ? `${state.task.num} ${state.task.title}` : "全8課題ランダム"}`,
      scoreLine: `${correct} / ${total} 問正解　${fmtMs(timeMs)}`,
      subLine: `1問あたり ${fmtMs(timeMs / Math.max(1, total))}`,
      better, isFirstRecord, prevText: bestText(prev),
      rows, weakIds
    });
  }

  function renderResult({ title, scoreLine, subLine, better, isFirstRecord, prevText, rows, weakIds }) {
    const uniqWeak = Array.from(new Set(weakIds));
    let badgeHtml = `<div class="best-prev">これまでの${esc(prevText)}</div>`;
    if (better) {
      badgeHtml = `<div class="best-badge">★ 自己ベスト更新！</div>`;
    } else if (isFirstRecord) {
      badgeHtml = `<div class="best-badge">★ 初回記録を保存しました！</div>`;
    }

    area.innerHTML = `
      <div class="quiz-result-card">
        <div class="quiz-num">${esc(title)}</div>
        <div class="quiz-score-big">${esc(scoreLine)}</div>
        <div class="quiz-explain">${esc(subLine)}</div>
        ${badgeHtml}
        <div class="quiz-result-actions">
          ${uniqWeak.length ? `<button class="mini-btn danger-outline" id="qr-weak" type="button">抜けた項目を弱点へ（${uniqWeak.length}件）</button>` : ""}
          <button class="mini-btn" id="qr-cfg" type="button">設定を変える</button>
          <button class="mini-btn" id="qr-modes" type="button">モード一覧へ</button>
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
    document.getElementById("qr-cfg").addEventListener("click", () => renderModeConfig(lastMode));
    document.getElementById("qr-modes").addEventListener("click", () => renderSetup(false));
    document.getElementById("qr-retry").addEventListener("click", () => startMode(lastMode));
  }

  // ==================== 初期化 ====================
  OSCE_TASKS.forEach(t => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = `${t.num} ${t.title}`;
    taskSelect.appendChild(opt);
  });

  taskSelect.addEventListener("change", () => {
    // 課題プルダウンを手動変更したら「選んだ1課題だけ」に揃えて迷いを防ぐ
    modeOpts.flash.scope = "task";
    modeOpts.missing.scope = "task";
    if (typeof window.__osceSyncTestTask === "function") {
      window.__osceSyncTestTask(taskSelect.value, "quiz");
    }
    renderSetup(true);
  });

  listBtn.addEventListener("click", () => {
    if (isFlowListOpen) {
      isFlowListOpen = false;
      area.innerHTML = "";
    } else {
      renderFlowList(true);
    }
  });

  if (typeof window.registerLeaveViewCleanup === "function") {
    window.registerLeaveViewCleanup(stop);
  }

  window.OSCEQuiz = {
    stop,
    reset: () => renderSetup(false),
    setTask(id, focusSingleTask) {
      if (id && findTask(id)) {
        taskSelect.value = id;
        if (focusSingleTask) {
          modeOpts.flash.scope = "task";
          modeOpts.missing.scope = "task";
        }
      }
      if (!state) renderSetup(isFlowListOpen);
    }
  };

  renderSetup(false);

  const params = new URLSearchParams(location.search);
  if (params.get("task") && findTask(params.get("task"))) {
    taskSelect.value = params.get("task");
    modeOpts.flash.scope = "task";
    modeOpts.missing.scope = "task";
    renderSetup(false);
  }
  if (params.get("cfg")) renderModeConfig(params.get("cfg"));
  else if (params.get("qmode")) startMode(params.get("qmode"));
})();
