// オスキー かたまり練習アプリ 本実装ロジック
const STORAGE_WEAK_KEY = "osce_weak_items_v1";
const TIMER_TOTAL_SECONDS = 300; // 5分

let currentTask = null;
let currentMode = "solo"; // "solo" | "pair"
let weakSet = loadWeakSet();
let checkedSet = new Set();

// タイマー状態
let remainingSeconds = TIMER_TOTAL_SECONDS;
let timerInterval = null;

// DOM参照
const viewHome = document.getElementById("view-home");
const viewPractice = document.getElementById("view-practice");
const viewWeak = document.getElementById("view-weak");

const headerWeakCount = document.getElementById("header-weak-count");
const homeGroups = document.getElementById("home-groups");

const practiceTypeBadge = document.getElementById("practice-type-badge");
const practiceTitle = document.getElementById("practice-title");
const diffBannerTitle = document.getElementById("diff-banner-title");
const diffBannerText = document.getElementById("diff-banner-text");
const chunkStack = document.getElementById("chunk-stack");
const progressText = document.getElementById("progress-text");

const tabSolo = document.getElementById("tab-solo");
const tabPair = document.getElementById("tab-pair");
const soloActions = document.getElementById("solo-actions");
const pairActions = document.getElementById("pair-actions");

const timerBar = document.getElementById("timer-bar");
const timerDisplay = document.getElementById("timer-display");
const timerPhase = document.getElementById("timer-phase");
const timerStartBtn = document.getElementById("timer-start-btn");
const timerResetBtn = document.getElementById("timer-reset-btn");

const attitudeToggle = document.getElementById("attitude-toggle");
const attitudeToggleLabel = document.getElementById("attitude-toggle-label");
const attitudeBody = document.getElementById("attitude-body");

const weakListEl = document.getElementById("weak-list");
const btnWeakClearAll = document.getElementById("btn-weak-clear-all");
const toastEl = document.getElementById("toast");

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2200);
}

// ==================== 端末保存（弱点リスト） ====================
function loadWeakSet() {
  try {
    const raw = localStorage.getItem(STORAGE_WEAK_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveWeakSet() {
  try {
    localStorage.setItem(STORAGE_WEAK_KEY, JSON.stringify(Array.from(weakSet)));
  } catch {
    // プライベートモード等で保存不可でも動作継続
  }
  updateHeaderWeakCount();
}

function updateHeaderWeakCount() {
  headerWeakCount.textContent = String(weakSet.size);
}

function countTaskWeak(task) {
  let c = 0;
  task.chunks.forEach(ch => {
    ch.items.forEach(item => {
      if (weakSet.has(item.id)) c++;
    });
  });
  return c;
}

// ==================== 画面切替 ====================
function showView(target) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  target.classList.add("active");
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.getElementById("brand-home").addEventListener("click", () => {
  stopTimer();
  renderHome();
  showView(viewHome);
});
document.getElementById("btn-back-home").addEventListener("click", () => {
  stopTimer();
  renderHome();
  showView(viewHome);
});
document.getElementById("btn-weak-back").addEventListener("click", () => {
  renderHome();
  showView(viewHome);
});
document.getElementById("nav-weak-btn").addEventListener("click", () => {
  stopTimer();
  renderWeakList();
  showView(viewWeak);
});

// 3つの型の折りたたみ（開閉状態を端末保存）
const STORAGE_SUMMARY_KEY = "osce_summary_collapsed_v1";
const summaryToggle = document.getElementById("summary-toggle");
const summaryBody = document.getElementById("summary-body");
const summaryLabel = document.getElementById("summary-toggle-label");
try {
  if (localStorage.getItem(STORAGE_SUMMARY_KEY) === "1") {
    summaryBody.classList.add("hidden");
    summaryToggle.setAttribute("aria-expanded", "false");
    summaryLabel.textContent = "ひらく ▼";
  }
} catch {}
summaryToggle.addEventListener("click", () => {
  const hidden = summaryBody.classList.toggle("hidden");
  summaryToggle.setAttribute("aria-expanded", String(!hidden));
  summaryLabel.textContent = hidden ? "ひらく ▼" : "閉じる ▲";
  try { localStorage.setItem(STORAGE_SUMMARY_KEY, hidden ? "1" : "0"); } catch {}
});

// ==================== ホーム画面の描画 ====================
const GROUP_META = [
  { key: "listen", label: "聞く系（情報収集）", shortLabel: "● 聞く系", shape: "●", cls: "label-listen" },
  { key: "explain", label: "説明する系（服薬指導・情報提供）", shortLabel: "■ 説明系", shape: "■", cls: "label-explain" },
  { key: "home", label: "在宅訪問と医師報告", shortLabel: "◆ 在宅・医師", shape: "◆", cls: "label-home" }
];

let homeSortMode = "number"; // "number" | "group"
const sortNumberBtn = document.getElementById("sort-number-btn");
const sortGroupBtn = document.getElementById("sort-group-btn");

if (sortNumberBtn && sortGroupBtn) {
  sortNumberBtn.addEventListener("click", () => {
    homeSortMode = "number";
    sortNumberBtn.classList.add("active");
    sortGroupBtn.classList.remove("active");
    renderHome();
  });
  sortGroupBtn.addEventListener("click", () => {
    homeSortMode = "group";
    sortGroupBtn.classList.add("active");
    sortNumberBtn.classList.remove("active");
    renderHome();
  });
}

function createTaskCard(task, showGroupTag) {
  const weakCount = countTaskWeak(task);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "task-card";
  btn.dataset.task = task.id;

  const gm = GROUP_META.find(g => g.key === task.group);
  const groupChip = showGroupTag && gm
    ? `<span class="task-group-chip chip-${task.group}">${gm.shortLabel}</span>`
    : "";

  const rightBadge = weakCount > 0
    ? `<span class="task-weak-chip">! 弱点 ${weakCount}件</span>`
    : `<span class="task-diff-chip">${task.diffBadge}</span>`;

  btn.innerHTML = `
    <div class="task-card-top">
      <div class="task-card-left">
        <span class="task-num">${task.num}</span>
        ${groupChip}
      </div>
      ${rightBadge}
    </div>
    <div class="task-name">${task.title}</div>
    <div class="task-meta">${task.homeMeta}</div>
  `;
  btn.addEventListener("click", () => openTask(task.id));
  return btn;
}

function renderHome() {
  updateHeaderWeakCount();
  homeGroups.innerHTML = "";

  if (homeSortMode === "number") {
    const grid = document.createElement("div");
    grid.className = "task-grid";
    OSCE_TASKS.forEach(task => grid.appendChild(createTaskCard(task, true)));
    homeGroups.appendChild(grid);
    return;
  }

  GROUP_META.forEach(gm => {
    const tasks = OSCE_TASKS.filter(t => t.group === gm.key);
    const groupDiv = document.createElement("div");
    groupDiv.className = "task-group";

    const h3 = document.createElement("h3");
    h3.className = `group-label ${gm.cls}`;
    h3.innerHTML = `<span class="dot-shape" aria-hidden="true">${gm.shape}</span> ${gm.label}`;
    groupDiv.appendChild(h3);

    const grid = document.createElement("div");
    grid.className = "task-grid";
    tasks.forEach(task => grid.appendChild(createTaskCard(task, false)));

    groupDiv.appendChild(grid);
    homeGroups.appendChild(groupDiv);
  });
}

// ==================== 練習画面の描画 ====================
function openTask(taskId) {
  const task = OSCE_TASKS.find(t => t.id === taskId);
  if (!task) return;
  currentTask = task;
  checkedSet = new Set();
  resetTimer();

  practiceTitle.textContent = `${task.num} ${task.title}`;
  practiceTypeBadge.textContent = task.groupLabel;
  practiceTypeBadge.className = `task-type-badge badge-${task.group}`;

  diffBannerTitle.textContent = `★ ${task.num}の追加・注目ポイント`;
  diffBannerText.textContent = task.diffSummary;

  renderChunks();
  renderAttitude();
  setMode(currentMode);
  showView(viewPractice);
}

function renderChunks() {
  chunkStack.innerHTML = "";
  if (!currentTask) return;

  currentTask.chunks.forEach((chunk) => {
    const card = document.createElement("article");
    card.className = `chunk-card group-${currentTask.group}`;

    const head = document.createElement("div");
    head.className = "chunk-card-head";
    head.innerHTML = `
      <div class="chunk-head-left">
        <span class="chunk-step">${chunk.step}</span>
        <h3 class="chunk-title">${chunk.title}</h3>
        <span class="chunk-count">${chunk.items.length}つ</span>
      </div>
      <button class="chunk-reveal-btn" type="button">この塊をめくる</button>
    `;

    const itemsWrap = document.createElement("div");
    itemsWrap.className = "chunk-items";

    chunk.items.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "item-row";
      if (item.isDiff) row.classList.add("is-diff");
      if (currentMode === "solo") row.classList.add("is-hidden");
      row.dataset.itemId = item.id;

      const isWeak = weakSet.has(item.id);
      const diffCoverNote = item.isDiff ? ` ${item.diffTag}` : "";
      const diffInline = item.isDiff ? `<span class="diff-inline-tag">${item.diffTag}</span>` : "";

      row.innerHTML = `
        <div class="item-main">
          <button class="pair-check ${currentMode === "solo" ? "hidden" : ""}" type="button" aria-label="できた">□</button>
          <div class="item-body">
            <div class="item-cover">タップして答えを見る（${idx + 1}/${chunk.items.length}${diffCoverNote}）</div>
            <div class="item-text">${diffInline}${item.text}</div>
            <div class="item-hint hidden">言い方例：${item.hint}</div>
          </div>
        </div>
        <div class="item-tools">
          <button class="hint-btn" type="button">ヒント</button>
          <button class="weak-btn ${isWeak ? "active" : ""}" type="button">${isWeak ? "！弱点中" : "！弱点"}</button>
        </div>
      `;

      // メイン領域タップ：1人モードはめくり、2人モードはチェック
      const mainArea = row.querySelector(".item-main");
      const checkBtn = row.querySelector(".pair-check");
      mainArea.addEventListener("click", () => {
        if (currentMode === "solo") {
          row.classList.toggle("is-hidden");
          updateProgress();
        } else {
          const nowChecked = row.classList.toggle("is-checked");
          checkBtn.textContent = nowChecked ? "✓" : "□";
          if (nowChecked) checkedSet.add(item.id);
          else checkedSet.delete(item.id);
          updateProgress();
        }
      });

      // ヒント開閉
      const hintBtn = row.querySelector(".hint-btn");
      const hintBox = row.querySelector(".item-hint");
      hintBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        row.classList.remove("is-hidden");
        const isOpen = !hintBox.classList.toggle("hidden");
        hintBtn.classList.toggle("active", isOpen);
        updateProgress();
      });

      // 弱点トグル（即座にlocalStorage保存）
      const weakBtn = row.querySelector(".weak-btn");
      weakBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (weakSet.has(item.id)) {
          weakSet.delete(item.id);
          weakBtn.classList.remove("active");
          weakBtn.textContent = "！弱点";
          showToast("弱点リストから外しました");
        } else {
          weakSet.add(item.id);
          weakBtn.classList.add("active");
          weakBtn.textContent = "！弱点中";
          showToast("よく抜けるリストに保存しました");
        }
        saveWeakSet();
      });

      itemsWrap.appendChild(row);
    });

    // 塊ごとめくる／かくす
    const revealBtn = head.querySelector(".chunk-reveal-btn");
    revealBtn.addEventListener("click", () => {
      const rows = Array.from(itemsWrap.querySelectorAll(".item-row"));
      const hasHidden = rows.some(r => r.classList.contains("is-hidden"));
      rows.forEach(r => r.classList.toggle("is-hidden", !hasHidden));
      revealBtn.textContent = hasHidden ? "この塊をかくす" : "この塊をめくる";
      updateProgress();
    });

    card.appendChild(head);
    card.appendChild(itemsWrap);
    chunkStack.appendChild(card);
  });

  updateProgress();
}

function renderAttitude() {
  attitudeBody.innerHTML = "";
  attitudeBody.classList.add("hidden");
  attitudeToggle.setAttribute("aria-expanded", "false");
  attitudeToggleLabel.textContent = "ひらく ▼";

  if (!currentTask || !currentTask.attitude) return;
  currentTask.attitude.forEach(text => {
    const label = document.createElement("label");
    label.className = "attitude-item";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.addEventListener("change", () => {
      label.classList.toggle("checked", cb.checked);
    });
    const span = document.createElement("span");
    span.textContent = text;
    label.appendChild(cb);
    label.appendChild(span);
    attitudeBody.appendChild(label);
  });
}

attitudeToggle.addEventListener("click", () => {
  const hidden = attitudeBody.classList.toggle("hidden");
  attitudeToggle.setAttribute("aria-expanded", String(!hidden));
  attitudeToggleLabel.textContent = hidden ? "ひらく ▼" : "閉じる ▲";
});

// ==================== モード切替と一括操作 ====================
function setMode(mode) {
  currentMode = mode;
  const isSolo = mode === "solo";

  tabSolo.classList.toggle("active", isSolo);
  tabSolo.setAttribute("aria-selected", String(isSolo));
  tabPair.classList.toggle("active", !isSolo);
  tabPair.setAttribute("aria-selected", String(!isSolo));

  soloActions.classList.toggle("hidden", !isSolo);
  pairActions.classList.toggle("hidden", isSolo);

  chunkStack.querySelectorAll(".pair-check").forEach(el => el.classList.toggle("hidden", isSolo));
  chunkStack.querySelectorAll(".chunk-reveal-btn").forEach(el => el.classList.toggle("hidden", !isSolo));

  chunkStack.querySelectorAll(".item-row").forEach(row => {
    if (!isSolo) {
      row.classList.remove("is-hidden");
    } else {
      row.classList.remove("is-checked");
      row.querySelector(".pair-check").textContent = "□";
    }
  });
  updateProgress();
}

tabSolo.addEventListener("click", () => setMode("solo"));
tabPair.addEventListener("click", () => setMode("pair"));

function updateProgress() {
  const rows = Array.from(chunkStack.querySelectorAll(".item-row"));
  const total = rows.length;
  if (currentMode === "solo") {
    const revealed = rows.filter(r => !r.classList.contains("is-hidden")).length;
    progressText.textContent = `めくり済み：${revealed} / ${total} 項目`;
  } else {
    const checked = rows.filter(r => r.classList.contains("is-checked")).length;
    progressText.textContent = `できた項目：${checked} / ${total} 項目`;
  }
}

document.getElementById("btn-hide-all").addEventListener("click", () => {
  chunkStack.querySelectorAll(".item-row").forEach(r => r.classList.add("is-hidden"));
  chunkStack.querySelectorAll(".chunk-reveal-btn").forEach(b => b.textContent = "この塊をめくる");
  updateProgress();
});

document.getElementById("btn-show-all").addEventListener("click", () => {
  chunkStack.querySelectorAll(".item-row").forEach(r => r.classList.remove("is-hidden"));
  chunkStack.querySelectorAll(".chunk-reveal-btn").forEach(b => b.textContent = "この塊をかくす");
  updateProgress();
});

document.getElementById("btn-clear-checks").addEventListener("click", () => {
  checkedSet.clear();
  chunkStack.querySelectorAll(".item-row").forEach(r => {
    r.classList.remove("is-checked");
    r.querySelector(".pair-check").textContent = "□";
  });
  updateProgress();
});

// 2人チェックで未チェック項目を一括で弱点登録
document.getElementById("btn-send-unchecked").addEventListener("click", () => {
  const rows = Array.from(chunkStack.querySelectorAll(".item-row"));
  let added = 0;
  rows.forEach(r => {
    if (!r.classList.contains("is-checked")) {
      const id = r.dataset.itemId;
      if (!weakSet.has(id)) {
        weakSet.add(id);
        added++;
      }
      const btn = r.querySelector(".weak-btn");
      btn.classList.add("active");
      btn.textContent = "！弱点中";
    }
  });
  saveWeakSet();
  showToast(added > 0 ? `未チェック ${added}件を弱点に追加しました` : "未チェックはすでに登録済みです");
});

// ==================== 5分タイマー ====================
function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function updateTimerUI() {
  timerDisplay.textContent = formatTime(remainingSeconds);
  timerBar.classList.remove("is-warning", "is-done");

  if (remainingSeconds === 0) {
    timerBar.classList.add("is-done");
    timerPhase.textContent = "時間終了！ お疲れさまでした";
  } else if (remainingSeconds <= 60) {
    timerBar.classList.add("is-warning");
    timerPhase.textContent = "いま：締め（残り1分・質問と伝達）";
  } else if (remainingSeconds <= 240) {
    timerPhase.textContent = "いま：本題（3分目安・塊ごとに進める）";
  } else if (remainingSeconds < TIMER_TOTAL_SECONDS) {
    timerPhase.textContent = "いま：導入（1分目安・あいさつと同意）";
  } else {
    timerPhase.textContent = "目安：導入 1分 ／ 本題 3分 ／ 締め 1分";
  }
}

function startTimer() {
  if (timerInterval) return;
  if (remainingSeconds === 0) remainingSeconds = TIMER_TOTAL_SECONDS;
  timerStartBtn.textContent = "一時停止";
  timerInterval = setInterval(() => {
    remainingSeconds = Math.max(0, remainingSeconds - 1);
    updateTimerUI();
    if (remainingSeconds === 0) {
      stopTimer();
      showToast("5分終了しました！");
    }
  }, 1000);
  updateTimerUI();
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  timerStartBtn.textContent = remainingSeconds > 0 && remainingSeconds < TIMER_TOTAL_SECONDS ? "再開" : "開始";
}

function resetTimer() {
  stopTimer();
  remainingSeconds = TIMER_TOTAL_SECONDS;
  timerStartBtn.textContent = "開始";
  updateTimerUI();
}

timerStartBtn.addEventListener("click", () => {
  if (timerInterval) stopTimer();
  else startTimer();
});

timerResetBtn.addEventListener("click", resetTimer);

// ==================== よく抜ける項目画面 ====================
function renderWeakList() {
  weakListEl.innerHTML = "";
  updateHeaderWeakCount();

  const entries = [];
  OSCE_TASKS.forEach(task => {
    task.chunks.forEach(chunk => {
      chunk.items.forEach(item => {
        if (weakSet.has(item.id)) {
          entries.push({ task, chunk, item });
        }
      });
    });
  });

  btnWeakClearAll.classList.toggle("hidden", entries.length === 0);

  if (entries.length === 0) {
    weakListEl.innerHTML = `
      <div class="empty-state">
        <strong>よく抜ける項目はまだありません</strong>
        練習中に「！弱点」を押すか、2人チェックで「未チェックを弱点へ」を押すとここにたまります。
      </div>
    `;
    return;
  }

  entries.forEach(({ task, chunk, item }) => {
    const card = document.createElement("div");
    card.className = "weak-item-card";
    const diffInline = item.isDiff ? `<span class="diff-inline-tag">${item.diffTag}</span>` : "";
    card.innerHTML = `
      <div class="weak-item-meta">${task.num} ${task.title} ／ ${chunk.title}</div>
      <div class="weak-item-text">${diffInline}${item.text}</div>
      <div class="weak-item-hint">言い方例：${item.hint}</div>
      <div class="weak-card-actions">
        <button class="mini-btn btn-jump-task" type="button">この課題を練習</button>
        <button class="mini-btn btn-remove-weak" type="button">✓ 覚えた（解除）</button>
      </div>
    `;

    card.querySelector(".btn-jump-task").addEventListener("click", () => openTask(task.id));
    card.querySelector(".btn-remove-weak").addEventListener("click", () => {
      weakSet.delete(item.id);
      saveWeakSet();
      renderWeakList();
      showToast("弱点から解除しました");
    });

    weakListEl.appendChild(card);
  });
}

btnWeakClearAll.addEventListener("click", () => {
  if (!confirm("よく抜ける項目をすべて解除しますか？")) return;
  weakSet.clear();
  saveWeakSet();
  renderWeakList();
  showToast("すべて解除しました");
});

// ==================== 初期化 ====================
renderHome();
updateTimerUI();

// URLクエリ確認用（?task=task3&mode=pair など）
const params = new URLSearchParams(location.search);
const qTask = params.get("task");
const qMode = params.get("mode");
const qView = params.get("view");
if (qMode === "pair") currentMode = "pair";
if (qTask) {
  openTask(qTask);
} else if (qView === "weak") {
  renderWeakList();
  showView(viewWeak);
}
