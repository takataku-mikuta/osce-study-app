// 1人テスト機能（①声出し自動判定 ②4択スピードクイズ ③動画・音声見返し）
(function () {
  // ==================== 音声認識キーワード辞書（口語・同義語対応） ====================
  // 項目テキストから自動抽出する基本ルール＋重要項目の専用キーワード
  const KEYWORD_RULES = [
    { match: "入室許可", keys: ["入室", "入っても", "失礼します", "失礼いたします", "よろしいでしょうか"] },
    { match: "呼び入れ", keys: ["お待たせ", "どうぞ", "こちらへ", "様"] },
    { match: "あいさつ", keys: ["こんにちは", "おはようございます", "いらっしゃいませ", "失礼", "お忙しい"] },
    { match: "自己紹介", keys: ["実習生", "申します", "担当"] },
    { match: "患者氏名", keys: ["お名前", "フルネーム", "氏名", "確認"] },
    { match: "医師氏名", keys: ["先生", "お名前", "フルネーム"] },
    { match: "薬局に来た目的", keys: ["処方", "どうされました", "ご用件", "お探し", "目的"] },
    { match: "薬局にきた目的", keys: ["どうされました", "お探し", "ご用件", "目的", "お薬"] },
    { match: "指導薬剤師と協議", keys: ["指導薬剤師", "協議", "相談の上", "薬剤師と"] },
    { match: "相手の都合", keys: ["お時間", "よろしいでしょうか", "ご都合", "今大丈夫"] },
    { match: "同意を得る", keys: ["よろしいでしょうか", "お時間", "伺っても", "ご説明", "いいですか"] },
    { match: "お薬手帳", keys: ["お薬手帳", "おくすり手帳", "手帳"] },
    { match: "症状を確認", keys: ["どんな症状", "どのような症状", "どうされました", "どこが", "部位", "あたり"] },
    { match: "程度や性状", keys: ["どのくらい", "どれくらい", "強さ", "どんな痛み", "どんな感じ", "様子", "性状"] },
    { match: "症状の経過", keys: ["いつから", "いつ頃", "経過", "だんだん", "変化", "続いて"] },
    { match: "他の症状", keys: ["ほか", "他", "別", "以外に", "熱", "吐き気", "だるさ"] },
    { match: "現在の状態", keys: ["今", "現在", "体調", "調子", "お体"] },
    { match: "症状を再確認", keys: ["先ほど", "症状", "入院前", "経過"] },
    { match: "気持ちや不安", keys: ["不安", "心配", "気持ち", "気になること", "お辛い", "つらい"] },
    { match: "既往歴", keys: ["既往", "これまで", "過去", "大きな病気", "治療中", "持病", "手術", "病気"] },
    { match: "アレルギー", keys: ["アレルギー", "花粉", "食べ物", "食品", "かゆみ"] },
    { match: "副作用歴", keys: ["副作用", "発疹", "気分が悪く", "具合が悪く", "合わなかった"] },
    { match: "持参薬", keys: ["持参", "持って", "ご自宅から", "お持ち"] },
    { match: "他科・他院", keys: ["ほか", "他", "別の病院", "診療科", "通って", "かかって"] },
    { match: "受診の有無", keys: ["受診", "病院", "クリニック", "お医者さん", "かかりました"] },
    { match: "現在使用中の薬", keys: ["いま飲ん", "今飲ん", "普段飲ん", "併用", "市販薬", "使っている薬", "ほかのお薬"] },
    { match: "健康食品・サプリ", keys: ["健康食品", "サプリ", "青汁", "ビタミン"] },
    { match: "喫煙・飲酒", keys: ["たばこ", "タバコ", "煙草", "喫煙", "お酒", "酒", "飲酒", "アルコール"] },
    { match: "後発医薬品", keys: ["後発", "ジェネリック", "変更", "同じ成分", "安い"] },
    { match: "薬剤に関する希望", keys: ["ご希望", "希望", "飲みやすい", "眠く", "剤形", "粉", "錠剤"] },
    { match: "薬剤名を読み上げ", keys: ["というお薬", "こちらが", "錠", "カプセル", "散", "シロップ", "塗り薬"] },
    { match: "薬剤を適切に示す", keys: ["こちらが", "包装", "錠入り", "箱", "お薬"] },
    { match: "薬効", keys: ["効果", "効き目", "働き", "やわらげる", "抑える", "下げる", "整える", "ための"] },
    { match: "数量の確認", keys: ["日分", "錠", "回分", "本", "個", "袋", "数量"] },
    { match: "使用方法", keys: ["飲み方", "使い方", "1日", "食後", "食前", "就寝前", "水", "服用"] },
    { match: "使用期限", keys: ["使用期限", "期限", "有効期限"] },
    { match: "薬剤情報提供文書", keys: ["説明書", "文書", "紙", "こちらにも書い", "お薬の案内"] },
    { match: "要指導医薬品", keys: ["説明文書", "外箱", "箱", "こちらを見ながら", "書かれて"] },
    { match: "添付文書", keys: ["添付文書", "中の紙", "中の説明書", "必ずお読み", "読んで"] },
    { match: "注意すべき副作用", keys: ["副作用", "眠気", "ふらつき", "胃", "発疹", "出たら", "相談"] },
    { match: "使用上の注意", keys: ["注意", "運転", "眠気", "お酒", "控えて", "気をつけて"] },
    { match: "改善しない場合", keys: ["よくならない", "改善", "治らない", "受診", "病院", "お医者さん", "中止"] },
    { match: "購入の意思", keys: ["こちらでよろしい", "購入", "お買い上げ", "これにされ", "いかがですか"] },
    { match: "体調について口頭", keys: ["体調", "調子", "お体", "変わり"] },
    { match: "処方薬の効果", keys: ["効果", "効き", "血圧", "症状", "落ち着い", "変化"] },
    { match: "処方薬の代表的な副作用", keys: ["副作用", "ふらつき", "めまい", "胃", "かゆみ", "むくみ"] },
    { match: "顔色・表情", keys: ["顔色", "表情", "お元気", "むくみ", "腫れ", "様子", "明る"] },
    { match: "食事", keys: ["食事", "ご飯", "食欲", "食べ"] },
    { match: "排泄", keys: ["排泄", "お通じ", "便", "便秘", "下痢", "おしっこ", "尿", "トイレ"] },
    { match: "睡眠", keys: ["睡眠", "眠れ", "寝れ", "夜", "不眠"] },
    { match: "入浴", keys: ["入浴", "お風呂", "シャワー", "湯船"] },
    { match: "生活上の不自由", keys: ["不自由", "困って", "不便", "大変なこと", "生活"] },
    { match: "服薬状況を口頭", keys: ["飲めて", "飲み忘れ", "続けられ", "服薬"] },
    { match: "服薬意図", keys: ["何のため", "何の薬", "ご存じ", "理由", "意味"] },
    { match: "用法・用量を理解", keys: ["いつ", "何錠", "飲み方", "タイミング", "朝", "夕"] },
    { match: "残薬数", keys: ["残薬", "残って", "カレンダー", "余って", "数"] },
    { match: "医師等への情報共有", keys: ["先生", "主治医", "医師", "ケアマネ", "共有", "報告"] },
    { match: "情報を得た日", keys: ["月", "日", "訪問", "面談", "昨日", "本日", "先日"] },
    { match: "服薬状況を適切に伝える", keys: ["飲めて", "飲み忘れ", "残薬", "服薬状況"] },
    { match: "薬の効果を適切に伝える", keys: ["効果", "落ち着い", "改善", "低下", "上昇", "コントロール"] },
    { match: "薬の副作用について適切に", keys: ["副作用", "症状", "ふらつき", "みられ"] },
    { match: "患者の生活情報", keys: ["生活", "食事", "睡眠", "排泄", "入浴", "家族"] },
    { match: "現在の処方についての提案", keys: ["提案", "中止", "継続", "変更", "減量", "増量"] },
    { match: "提案理由", keys: ["理由", "ため", "なので", "改善する", "防ぐ"] },
    { match: "薬剤名・規格", keys: ["ミリ", "mg", "錠", "規格", "代替", "変更"] },
    { match: "用法・用量", keys: ["1日", "回", "食後", "日分", "朝", "夕", "就寝前"] },
    { match: "処方内容を復唱", keys: ["承知", "かしこまり", "ですね", "に変更", "復唱", "確認"] },
    { match: "依頼内容を復唱", keys: ["承知", "かしこまり", "確認いたし", "ご報告", "ですね"] },
    { match: "依頼や質問", keys: ["ご依頼", "依頼", "ご質問", "ほか", "指示"] },
    { match: "指導薬剤師に伝える", keys: ["指導薬剤師", "記録", "伝え", "報告", "共有"] },
    { match: "指導薬剤師へ伝える", keys: ["指導薬剤師", "記録", "伝え", "報告", "共有"] },
    { match: "今回の内容を伝える", keys: ["指導薬剤師", "報告", "伝え"] },
    { match: "質問や言い忘れ", keys: ["質問", "言い忘れ", "分かりにくい", "ほかに", "気になる"] },
    { match: "聞き漏らしや質問", keys: ["質問", "聞き漏らし", "分かりにくい", "ほかに"] },
    { match: "しめくくり", keys: ["ありがとう", "お大事に", "お待ちください", "失礼いたします", "よろしく"] },
    { match: "適切に会話を終える", keys: ["ありがとう", "失礼いたします", "お忙しいところ"] }
  ];

  function getKeywordsForItem(item) {
    const found = new Set();
    KEYWORD_RULES.forEach(rule => {
      if (item.text.includes(rule.match)) {
        rule.keys.forEach(k => found.add(k));
      }
    });
    if (found.size === 0) {
      // フォールバック：テキストの主要語を2〜4文字で抽出
      const cleaned = item.text.replace(/[（(].*?[）)]/g, "").replace(/を確認する|を尋ねる|をきく|を聞く|を説明する|を伝える|を行う|をする/g, "");
      if (cleaned.length >= 2) found.add(cleaned.slice(0, Math.min(4, cleaned.length)));
    }
    return Array.from(found);
  }

  function normalizeSpeech(str) {
    return (str || "")
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[、。,.!?！？「」『』]/g, "");
  }

  // ==================== DOM参照 ====================
  const viewTest = document.getElementById("view-test");
  const navTestBtn = document.getElementById("nav-test-btn");
  const btnTestBack = document.getElementById("btn-test-back");
  const btnPracticeToTest = document.getElementById("btn-practice-to-test");

  const testTabBtns = document.querySelectorAll(".test-mode-tab");
  const panelVoice = document.getElementById("test-panel-voice");
  const panelQuiz = document.getElementById("test-panel-quiz");
  const panelRecord = document.getElementById("test-panel-record");

  // 声出し自動判定DOM
  const voiceTaskSelect = document.getElementById("voice-task-select");
  const voiceStartBtn = document.getElementById("voice-start-btn");
  const voiceResetBtn = document.getElementById("voice-reset-btn");
  const voiceStatusEl = document.getElementById("voice-status");
  const voiceTimerEl = document.getElementById("voice-timer");
  const voiceTranscriptEl = document.getElementById("voice-transcript");
  const voiceScoreText = document.getElementById("voice-score-text");
  const voiceItemsEl = document.getElementById("voice-items");
  const voiceSendWeakBtn = document.getElementById("voice-send-weak-btn");

  // 4択クイズDOM
  const quizScopeSelect = document.getElementById("quiz-scope-select");
  const quizStartBtn = document.getElementById("quiz-start-btn");
  const quizArea = document.getElementById("quiz-area");

  // 録画・録音DOM
  const recKindSelect = document.getElementById("rec-kind-select");
  const recStartBtn = document.getElementById("rec-start-btn");
  const recStopBtn = document.getElementById("rec-stop-btn");
  const recTimerEl = document.getElementById("rec-timer");
  const recStatusEl = document.getElementById("rec-status");
  const recPreviewVideo = document.getElementById("rec-preview-video");
  const recPlaybackWrap = document.getElementById("rec-playback-wrap");
  const recPlaybackVideo = document.getElementById("rec-playback-video");
  const recPlaybackAudio = document.getElementById("rec-playback-audio");

  // ==================== 共通初期化 ====================
  function populateTaskSelects() {
    voiceTaskSelect.innerHTML = "";
    quizScopeSelect.innerHTML = `<option value="all">全8課題からランダム出題（10問）</option>`;
    OSCE_TASKS.forEach(t => {
      const opt1 = document.createElement("option");
      opt1.value = t.id;
      opt1.textContent = `${t.num} ${t.title}`;
      voiceTaskSelect.appendChild(opt1);

      const opt2 = document.createElement("option");
      opt2.value = t.id;
      opt2.textContent = `${t.num} ${t.title} だけ`;
      quizScopeSelect.appendChild(opt2);
    });
  }

  function openTestView(taskId, subTab) {
    if (typeof stopTimer === "function") stopTimer();
    if (taskId) {
      voiceTaskSelect.value = taskId;
      quizScopeSelect.value = taskId;
    }
    switchTestTab(subTab || "voice");
    renderVoiceChecklist();
    showView(viewTest);
  }

  function switchTestTab(tabKey) {
    stopVoiceRecognition();
    stopMediaRecording(true);
    testTabBtns.forEach(btn => {
      const active = btn.dataset.testTab === tabKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    panelVoice.classList.toggle("hidden", tabKey !== "voice");
    panelQuiz.classList.toggle("hidden", tabKey !== "quiz");
    panelRecord.classList.toggle("hidden", tabKey !== "record");
  }

  testTabBtns.forEach(btn => {
    btn.addEventListener("click", () => switchTestTab(btn.dataset.testTab));
  });

  navTestBtn.addEventListener("click", () => openTestView(null, "voice"));
  btnTestBack.addEventListener("click", () => {
    stopVoiceRecognition();
    stopMediaRecording(true);
    renderHome();
    showView(viewHome);
  });
  if (btnPracticeToTest) {
    btnPracticeToTest.addEventListener("click", () => {
      openTestView(currentTask ? currentTask.id : null, "voice");
    });
  }

  // 他ナビ遷移時の安全停止
  document.getElementById("brand-home").addEventListener("click", () => {
    stopVoiceRecognition();
    stopMediaRecording(true);
  });
  document.getElementById("nav-weak-btn").addEventListener("click", () => {
    stopVoiceRecognition();
    stopMediaRecording(true);
  });

  // ==================== ① 声出し自動判定テスト ====================
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isListening = false;
  let finalTranscript = "";
  let interimTranscript = "";
  let voicePassedSet = new Set(); // 自動 or 手動で言えた項目ID
  let voiceAutoSet = new Set();   // 自動検出された項目ID
  let voiceSeconds = 300;
  let voiceTimerId = null;

  function getSelectedVoiceTask() {
    return OSCE_TASKS.find(t => t.id === voiceTaskSelect.value) || OSCE_TASKS[0];
  }

  function formatSec(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function resetVoiceTest() {
    stopVoiceRecognition();
    finalTranscript = "";
    interimTranscript = "";
    voicePassedSet.clear();
    voiceAutoSet.clear();
    voiceSeconds = 300;
    voiceTimerEl.textContent = formatSec(voiceSeconds);
    voiceTranscriptEl.textContent = "マイク開始を押して、本番どおりに声に出して話してください。";
    renderVoiceChecklist();
  }

  function evaluateSpeech(fullText) {
    const norm = normalizeSpeech(fullText);
    if (!norm) return;
    const task = getSelectedVoiceTask();
    let newlyMatched = 0;

    task.chunks.forEach(chunk => {
      chunk.items.forEach(item => {
        if (voicePassedSet.has(item.id)) return;
        const keys = getKeywordsForItem(item);
        const hit = keys.some(k => norm.includes(normalizeSpeech(k)));
        if (hit) {
          voicePassedSet.add(item.id);
          voiceAutoSet.add(item.id);
          newlyMatched++;
        }
      });
    });

    if (newlyMatched > 0) {
      renderVoiceChecklist();
    }
  }

  function renderVoiceChecklist() {
    const task = getSelectedVoiceTask();
    voiceItemsEl.innerHTML = "";
    let total = 0;
    let passed = 0;

    task.chunks.forEach(chunk => {
      const group = document.createElement("div");
      group.className = "voice-chunk-group";
      const chunkPassed = chunk.items.filter(i => voicePassedSet.has(i.id)).length;
      group.innerHTML = `
        <div class="voice-chunk-head">
          <span>${chunk.step}：${chunk.title}</span>
          <span class="voice-chunk-count">${chunkPassed} / ${chunk.items.length}</span>
        </div>
      `;

      chunk.items.forEach(item => {
        total++;
        const isPass = voicePassedSet.has(item.id);
        const isAuto = voiceAutoSet.has(item.id);
        if (isPass) passed++;

        const row = document.createElement("button");
        row.type = "button";
        row.className = `voice-item-row ${isPass ? "is-pass" : ""}`;
        const badge = isPass
          ? (isAuto ? `<span class="v-badge auto">✓ 自動OK</span>` : `<span class="v-badge manual">✓ 手動OK</span>`)
          : `<span class="v-badge miss">未</span>`;
        const diffTag = item.isDiff ? `<span class="diff-inline-tag">${item.diffTag}</span>` : "";

        row.innerHTML = `
          ${badge}
          <span class="v-text">${diffTag}${item.text}</span>
        `;

        row.addEventListener("click", () => {
          if (voicePassedSet.has(item.id)) {
            voicePassedSet.delete(item.id);
            voiceAutoSet.delete(item.id);
          } else {
            voicePassedSet.add(item.id);
          }
          renderVoiceChecklist();
        });
        group.appendChild(row);
      });

      voiceItemsEl.appendChild(group);
    });

    const pct = total > 0 ? Math.round((passed / total) * 100) : 0;
    voiceScoreText.textContent = `スコア：${passed} / ${total} 項目（${pct}%）`;
  }

  function startVoiceRecognition() {
    if (!SpeechRecognitionAPI) {
      voiceStatusEl.textContent = "このブラウザは音声認識に未対応です（下の項目をタップして手動採点できます）";
      showToast("音声認識未対応のため手動採点モードで使えます");
      return;
    }
    if (isListening) return;

    recognition = new SpeechRecognitionAPI();
    recognition.lang = "ja-JP";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      isListening = true;
      voiceStartBtn.textContent = "■ マイク停止";
      voiceStartBtn.classList.add("recording");
      voiceStatusEl.textContent = "● 聞き取り中… そのまま話してください";
    };

    recognition.onresult = (event) => {
      interimTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript + " ";
        } else {
          interimTranscript += res[0].transcript;
        }
      }
      const combined = (finalTranscript + interimTranscript).trim();
      voiceTranscriptEl.textContent = combined || "聞き取り中…";
      evaluateSpeech(combined);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        voiceStatusEl.textContent = "マイクの許可が必要です（ブラウザの設定で許可してください）";
        stopVoiceRecognition();
      }
    };

    recognition.onend = () => {
      // iOS Safari等で途中停止した場合、リスニング中なら自動再接続
      if (isListening) {
        try {
          recognition.start();
        } catch {
          stopVoiceRecognition();
        }
      }
    };

    try {
      recognition.start();
      if (!voiceTimerId) {
        voiceTimerId = setInterval(() => {
          voiceSeconds = Math.max(0, voiceSeconds - 1);
          voiceTimerEl.textContent = formatSec(voiceSeconds);
          if (voiceSeconds === 0) {
            stopVoiceRecognition();
            showToast("5分終了！結果を確認しましょう");
          }
        }, 1000);
      }
    } catch {
      voiceStatusEl.textContent = "マイクの起動に失敗しました。もう一度押してください。";
    }
  }

  function stopVoiceRecognition() {
    isListening = false;
    if (recognition) {
      try { recognition.stop(); } catch {}
      recognition = null;
    }
    if (voiceTimerId) {
      clearInterval(voiceTimerId);
      voiceTimerId = null;
    }
    voiceStartBtn.textContent = "● マイク開始（5分計測）";
    voiceStartBtn.classList.remove("recording");
    if (SpeechRecognitionAPI) {
      voiceStatusEl.textContent = "待機中（押すと5分タイマーと音声判定が始まります）";
    }
  }

  voiceStartBtn.addEventListener("click", () => {
    if (isListening) stopVoiceRecognition();
    else startVoiceRecognition();
  });

  voiceResetBtn.addEventListener("click", resetVoiceTest);
  voiceTaskSelect.addEventListener("change", resetVoiceTest);

  voiceSendWeakBtn.addEventListener("click", () => {
    const task = getSelectedVoiceTask();
    let added = 0;
    task.chunks.forEach(c => {
      c.items.forEach(item => {
        if (!voicePassedSet.has(item.id)) {
          if (!weakSet.has(item.id)) {
            weakSet.add(item.id);
            added++;
          }
        }
      });
    });
    saveWeakSet();
    showToast(added > 0 ? `言えなかった ${added}件を弱点に保存しました` : "抜けた項目はすでに登録済みか全問正解です");
  });

  // ==================== ② 4択スピードクイズ ====================
  let quizQuestions = [];
  let quizIndex = 0;
  let quizCorrect = 0;
  let quizWrongList = [];

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildQuizQuestions(scope) {
    const targetTasks = scope === "all" ? OSCE_TASKS : OSCE_TASKS.filter(t => t.id === scope);
    const pool = [];

    targetTasks.forEach(task => {
      // パターン1：この項目はどの塊？
      const chunkTitles = task.chunks.map(c => c.title);
      if (chunkTitles.length >= 4) {
        task.chunks.forEach(chunk => {
          chunk.items.forEach(item => {
            const wrongs = shuffle(chunkTitles.filter(t => t !== chunk.title)).slice(0, 3);
            pool.push({
              tag: `${task.num} 塊あて`,
              question: `「${item.text}」は、どの塊に入る項目？`,
              choices: shuffle([chunk.title, ...wrongs]),
              answer: chunk.title,
              explain: `言い方例：${item.hint}`,
              itemId: item.id
            });
          });
        });
      }

      // パターン2：この塊は何項目ある？
      task.chunks.forEach(chunk => {
        const ans = `${chunk.items.length}つ`;
        const candidates = [chunk.items.length - 1, chunk.items.length + 1, chunk.items.length + 2, chunk.items.length - 2]
          .filter(n => n > 0 && n !== chunk.items.length)
          .slice(0, 3)
          .map(n => `${n}つ`);
        if (candidates.length === 3) {
          pool.push({
            tag: `${task.num} 個数あて`,
            question: `${task.num}（${task.title}）の塊「${chunk.title}」は、チェック項目がいくつある？`,
            choices: shuffle([ans, ...candidates]),
            answer: ans,
            explain: `中身：${chunk.items.map(i => i.text).join(" ／ ")}`
          });
        }
      });

      // パターン3：この課題だけの「違い」項目はどれ？
      const diffItems = [];
      const normalItems = [];
      task.chunks.forEach(c => c.items.forEach(i => (i.isDiff ? diffItems : normalItems).push(i)));
      if (diffItems.length > 0 && normalItems.length >= 3) {
        diffItems.forEach(di => {
          const wrongs = shuffle(normalItems).slice(0, 3).map(i => i.text);
          pool.push({
            tag: `${task.num} 違いあて`,
            question: `${task.num}（${task.title}）で、他課題との違い（★マーク）として押さえるべき項目はどれ？`,
            choices: shuffle([di.text, ...wrongs]),
            answer: di.text,
            explain: `${di.diffTag || "★注目"}：${di.hint}`,
            itemId: di.id
          });
        });
      }
    });

    return shuffle(pool).slice(0, 10);
  }

  function renderQuizQuestion() {
    if (quizIndex >= quizQuestions.length) {
      renderQuizResult();
      return;
    }
    const q = quizQuestions[quizIndex];
    quizArea.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-meta">
          <span class="quiz-num">第 ${quizIndex + 1} / ${quizQuestions.length} 問</span>
          <span class="quiz-tag">${q.tag}</span>
        </div>
        <div class="quiz-q">${q.question}</div>
        <div class="quiz-choices" id="quiz-choices"></div>
        <div class="quiz-feedback hidden" id="quiz-feedback"></div>
      </div>
    `;

    const choicesEl = document.getElementById("quiz-choices");
    const feedbackEl = document.getElementById("quiz-feedback");
    let answered = false;

    q.choices.forEach(choice => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-choice-btn";
      btn.textContent = choice;
      btn.addEventListener("click", () => {
        if (answered) return;
        answered = true;
        const ok = choice === q.answer;
        if (ok) {
          quizCorrect++;
          btn.classList.add("is-correct");
        } else {
          btn.classList.add("is-wrong");
          quizWrongList.push(q);
          choicesEl.querySelectorAll(".quiz-choice-btn").forEach(b => {
            if (b.textContent === q.answer) b.classList.add("is-correct");
          });
        }

        feedbackEl.classList.remove("hidden");
        feedbackEl.innerHTML = `
          <div class="quiz-judge ${ok ? "ok" : "ng"}">${ok ? "○ 正解！" : `× 不正解（正解：${q.answer}）`}</div>
          <p class="quiz-explain">${q.explain}</p>
          <button class="timer-btn primary" id="quiz-next-btn" type="button" style="margin-top:8px;">
            ${quizIndex + 1 < quizQuestions.length ? "次の問題へ →" : "結果を見る"}
          </button>
        `;
        document.getElementById("quiz-next-btn").addEventListener("click", () => {
          quizIndex++;
          renderQuizQuestion();
        });
      });
      choicesEl.appendChild(btn);
    });
  }

  function renderQuizResult() {
    const pct = Math.round((quizCorrect / quizQuestions.length) * 100);
    const wrongHtml = quizWrongList.length === 0
      ? `<p class="quiz-perfect">全問正解！バッチリ定着しています！</p>`
      : `<div class="quiz-wrong-list">
          <h4>間違えた問題の復習</h4>
          ${quizWrongList.map(w => `
            <div class="quiz-wrong-item">
              <div><strong>${w.question}</strong></div>
              <div>正解：${w.answer}</div>
              <div class="quiz-explain">${w.explain}</div>
            </div>
          `).join("")}
        </div>`;

    quizArea.innerHTML = `
      <div class="quiz-result-card">
        <div class="quiz-score-big">${quizCorrect} / ${quizQuestions.length} 問正解（${pct}%）</div>
        ${wrongHtml}
        <div class="quiz-result-actions">
          ${quizWrongList.some(w => w.itemId) ? `<button class="mini-btn danger-outline" id="quiz-save-weak" type="button">間違えた項目を弱点へ</button>` : ""}
          <button class="timer-btn primary" id="quiz-retry-btn" type="button">もう1回テストする</button>
        </div>
      </div>
    `;

    const saveBtn = document.getElementById("quiz-save-weak");
    if (saveBtn) {
      saveBtn.addEventListener("click", () => {
        let added = 0;
        quizWrongList.forEach(w => {
          if (w.itemId && !weakSet.has(w.itemId)) {
            weakSet.add(w.itemId);
            added++;
          }
        });
        saveWeakSet();
        showToast(added > 0 ? `${added}件を弱点に保存しました` : "すでに弱点に登録済みです");
      });
    }
    document.getElementById("quiz-retry-btn").addEventListener("click", startQuiz);
  }

  function startQuiz() {
    quizQuestions = buildQuizQuestions(quizScopeSelect.value);
    quizIndex = 0;
    quizCorrect = 0;
    quizWrongList = [];
    renderQuizQuestion();
  }

  quizStartBtn.addEventListener("click", startQuiz);

  // ==================== ③ 自撮り動画・音声チェック ====================
  let mediaStream = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlobUrl = null;
  let recSec = 0;
  let recTimerId = null;

  async function startMediaRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      recStatusEl.textContent = "この環境ではカメラ・マイク録画が使えません（HTTPSのスマホ/iPadブラウザでお試しください）";
      return;
    }
    const isVideo = recKindSelect.value === "video";
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo ? { facingMode: "user" } : false
      });

      recordedChunks = [];
      if (recordedBlobUrl) {
        URL.revokeObjectURL(recordedBlobUrl);
        recordedBlobUrl = null;
      }
      recPlaybackWrap.classList.add("hidden");

      if (isVideo) {
        recPreviewVideo.srcObject = mediaStream;
        recPreviewVideo.classList.remove("hidden");
      } else {
        recPreviewVideo.classList.add("hidden");
      }

      mediaRecorder = new MediaRecorder(mediaStream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        if (recordedChunks.length === 0) return;
        const mime = mediaRecorder.mimeType || (isVideo ? "video/mp4" : "audio/mp4");
        const blob = new Blob(recordedChunks, { type: mime });
        recordedBlobUrl = URL.createObjectURL(blob);
        recPlaybackWrap.classList.remove("hidden");
        if (isVideo) {
          recPlaybackVideo.src = recordedBlobUrl;
          recPlaybackVideo.classList.remove("hidden");
          recPlaybackAudio.classList.add("hidden");
        } else {
          recPlaybackAudio.src = recordedBlobUrl;
          recPlaybackAudio.classList.remove("hidden");
          recPlaybackVideo.classList.add("hidden");
        }
        recStatusEl.textContent = "録画・録音が完了しました！下のプレイヤーで見返せます（端末内のみで保存・外部送信なし）";
      };

      mediaRecorder.start();
      recSec = 0;
      recTimerEl.textContent = formatSec(recSec);
      recTimerId = setInterval(() => {
        recSec++;
        recTimerEl.textContent = formatSec(recSec);
      }, 1000);

      recStartBtn.disabled = true;
      recStopBtn.disabled = false;
      recStatusEl.textContent = isVideo ? "● 動画録画中… 表情・目線・声の速さを意識して話しましょう" : "● 音声録音中… 声の大きさや速さを意識して話しましょう";
    } catch {
      recStatusEl.textContent = "カメラまたはマイクの許可が拒否されました。ブラウザの設定を確認してください。";
    }
  }

  function stopMediaRecording(silent) {
    if (recTimerId) {
      clearInterval(recTimerId);
      recTimerId = null;
    }
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try { mediaRecorder.stop(); } catch {}
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
    recPreviewVideo.srcObject = null;
    recPreviewVideo.classList.add("hidden");
    recStartBtn.disabled = false;
    recStopBtn.disabled = true;
    if (silent) {
      recStatusEl.textContent = "待機中（カメラやマイクのデータは外部に送られません）";
    }
  }

  recStartBtn.addEventListener("click", startMediaRecording);
  recStopBtn.addEventListener("click", () => stopMediaRecording(false));

  // ==================== 初期化 ====================
  populateTaskSelects();
  renderVoiceChecklist();

  // クエリ ?view=test&sub=quiz 等の確認用
  const qParams = new URLSearchParams(location.search);
  if (qParams.get("view") === "test") {
    openTestView(qParams.get("task"), qParams.get("sub") || "voice");
    if (qParams.get("sub") === "quiz") startQuiz();
  }

  // テスト検証用に一部関数を公開
  window.__OSCE_TEST__ = { getKeywordsForItem, buildQuizQuestions };
})();
