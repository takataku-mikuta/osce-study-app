// 1人テスト機能（①小テスト ②声出し自動判定 ③動画・音声見返し）
(function () {
  // ==================== 音声認識キーワード辞書（誤反応防止・口語対応） ====================
  // 上から順に最初に一致したルールを採用することで、項目間のキーワード衝突を防ぐ
  const KEYWORD_RULES = [
    { match: "入室許可", keys: ["入室", "入っても", "お部屋に入", "中に入", "お邪魔"] },
    { match: "医師へのあいさつ", keys: ["お忙しいところ", "失礼いたします", "失礼します", "こんにちは", "おはようございます"] },
    { match: "呼び入れ", keys: ["お待たせ", "どうぞこちらへ", "こちらへどうぞ", "番の方"] },
    { match: "指導薬剤師と協議", keys: ["協議", "相談のうえ", "相談の上", "相談して", "話し合"] },
    { match: "今回の内容を伝える", keys: ["本日の内容", "今回の内容", "速やかに報告", "指導薬剤師に報告", "指導薬剤師へ報告", "薬剤師に報告", "薬剤師に伝え", "薬剤師へ伝え"] },
    { match: "医師氏名の確認", keys: ["先生でいらっしゃい", "先生でしょうか", "先生ですか", "先生でお間違いない", "先生よろしい"] },
    { match: "患者氏名を伝える", keys: ["患者様は", "患者さまは", "患者さんは", "患者の", "担当患者", "対象患者"] },
    { match: "患者氏名の確認", keys: ["お名前", "フルネーム", "氏名"] },
    { match: "自己紹介", keys: ["実習生", "申します"] },
    { match: "薬局に来た目的", keys: ["処方せん", "処方箋", "ご用件", "お探し", "どのようなご用件", "本日はいかが"] },
    { match: "薬局にきた目的", keys: ["お探し", "どのようなお薬", "どんなお薬", "ご用件", "本日はいかが"] },
    { match: "相手の都合", keys: ["今お時間", "いまお時間", "お時間よろしい", "ご都合", "今よろしい", "今大丈夫"] },
    { match: "同意を得る", keys: ["お話を伺", "お話伺", "お時間よろしい", "今お時間", "ご説明させていただい", "説明させていただい", "伺ってもよろしい", "伺いに参り", "説明に参り"] },
    { match: "お薬手帳", keys: ["お薬手帳", "おくすり手帳", "手帳"] },
    { match: "症状を再確認", keys: ["先ほど伺", "先程伺", "お薬が出て", "お薬をお持ち", "入院前は", "入院前の"] },
    { match: "症状を確認", keys: ["どのような症状", "どんな症状", "どうされました", "どのあたり", "どこが", "部位", "症状でお困り", "症状で受診"] },
    { match: "程度や性状", keys: ["どのくらいの強さ", "どれくらいの強さ", "どの程度", "強さ", "どんな痛み", "どんな感じ", "様子", "性状", "ズキズキ", "キリキリ"] },
    { match: "症状の経過", keys: ["いつ頃", "いつから", "経過", "だんだん", "変化", "続いて"] },
    { match: "他の症状", keys: ["ほかに気になる症状", "他に気になる症状", "ほかの症状", "他の症状", "そのほかに", "それ以外に", "熱やだるさ", "吐き気など"] },
    { match: "現在の状態", keys: ["いま現在", "今現在", "現在のお体", "今の体調", "現在の体調", "今の調子", "お体の調子"] },
    { match: "気持ちや不安", keys: ["不安", "ご不安", "心配", "気持ち", "気になっていること", "お辛い", "つらい"] },
    { match: "既往歴", keys: ["既往", "これまでにかかった", "過去にかかった", "大きな病気", "治療中の病気", "持病", "手術"] },
    { match: "アレルギー", keys: ["アレルギー", "花粉症", "食べ物でかゆ"] },
    { match: "注意すべき副作用", keys: ["出ることがあり", "出る場合", "まれに", "眠気", "胃の不快", "異変を感じ", "症状が出たら", "お知らせください", "ご相談ください"] },
    { match: "処方薬の代表的な副作用", keys: ["ふらつき", "めまい", "ムカつき", "むかつき", "胃の", "かゆみ", "副作用", "気になることは"] },
    { match: "薬の副作用について適切に", keys: ["副作用", "によると思われる", "症状がみられ", "症状が見られ", "ふらつきがみられ"] },
    { match: "副作用歴", keys: ["これまでお薬", "これまでに薬", "これまで薬", "今までお薬", "副作用が出たこと", "具合が悪くなった", "気分が悪くなった", "発疹が出た", "合わなかった"] },
    { match: "持参薬", keys: ["持参薬", "持ってこられた", "ご自宅から持って", "お持ちになったお薬"] },
    { match: "他科・他院", keys: ["ほかに通って", "他に通って", "ほかにかかって", "他にかかって", "別の病院", "ほかの病院", "他の病院", "他院", "他科", "診療科"] },
    { match: "受診の有無", keys: ["受診され", "病院には", "病院に行", "クリニック", "お医者さんに"] },
    { match: "現在使用中の薬", keys: ["いま飲ん", "今飲ん", "普段飲んでいるお薬", "普段飲んでいる薬", "併用", "市販のお薬", "市販薬", "使っているお薬", "使っている薬"] },
    { match: "健康食品・サプリ", keys: ["健康食品", "サプリ", "青汁", "トクホ"] },
    { match: "喫煙・飲酒", keys: ["たばこ", "タバコ", "煙草", "喫煙", "お吸い", "お酒", "飲酒", "アルコール"] },
    { match: "後発医薬品", keys: ["後発医薬品", "ジェネリック"] },
    { match: "薬剤に関する希望", keys: ["お薬のご希望", "薬の希望", "ご希望はあり", "飲みやすい形", "眠くなりにくい", "剤形", "錠剤や粉"] },
    { match: "薬剤名を読み上げ", keys: ["というお薬", "こちらが", "こちらの薬は"] },
    { match: "薬剤を適切に示す", keys: ["こちらが", "1箱", "一箱", "錠入り", "包入り", "包装"] },
    { match: "処方薬の効果", keys: ["飲まれて", "血圧", "変化はいかが", "効き具合", "症状の変化"] },
    { match: "薬の効果を適切に伝える", keys: ["効果", "落ち着いて", "改善して", "コントロール", "下がって"] },
    { match: "薬効", keys: ["効果", "効き目", "働き", "やわらげる", "和らげる", "抑える", "下げる", "整える"] },
    { match: "数量の確認", keys: ["日分", "合計", "全部で", "一緒に数", "数をご確認", "数量"] },
    { match: "用法・用量を理解", keys: ["いつ何錠", "いつ、何錠", "何錠ずつ飲むか", "飲むタイミング", "飲み方を確認"] },
    { match: "用法・用量", keys: ["1回", "一回", "1日", "一日", "食後で", "日分をご提案"] },
    { match: "使用方法", keys: ["1日", "一日", "1回", "一回", "食後", "食前", "就寝前", "コップ", "水またはぬるま湯", "服用して"] },
    { match: "使用期限", keys: ["使用期限", "有効期限", "期限内"] },
    { match: "薬剤情報提供文書", keys: ["説明書", "情報提供文書", "こちらの文書", "こちらの紙", "一緒に確認"] },
    { match: "要指導医薬品", keys: ["説明文書", "外箱の記載", "外箱を見", "箱の記載", "こちらを見ながら"] },
    { match: "添付文書", keys: ["添付文書", "箱の中に入って", "中の説明書", "必ずお読み"] },
    { match: "使用上の注意", keys: ["運転はお控え", "運転は控え", "使用上の注意", "服用後の運転", "気をつけて"] },
    { match: "改善しない場合", keys: ["よくならない", "良くならない", "改善しない", "治らない", "医療機関を受診", "受診して", "使用を中止"] },
    { match: "購入の意思", keys: ["こちらのお薬でよろしい", "こちらでよろしい", "購入", "お買い上げ", "これにされ", "こちらになさい"] },
    { match: "体調について口頭", keys: ["最近のお体", "お体の調子", "体調はいかが", "体調について", "お変わりあり"] },
    { match: "顔色・表情", keys: ["顔色", "お顔色", "表情", "むくみ", "腫れ", "明るくて"] },
    { match: "食事", keys: ["お食事", "食事は", "食欲", "召し上がれ"] },
    { match: "排泄", keys: ["排泄", "お通じ", "排便", "便秘", "下痢", "おしっこ", "排尿", "トイレ"] },
    { match: "睡眠", keys: ["睡眠", "眠れて", "寝れて", "夜はよく"] },
    { match: "入浴", keys: ["入浴", "お風呂", "シャワー", "湯船"] },
    { match: "生活上の不自由", keys: ["不自由", "生活で困って", "不便に感じ", "普段の生活で"] },
    { match: "服薬状況を口頭", keys: ["飲み忘れなく", "飲み忘れ", "続けられて", "きちんと飲めて"] },
    { match: "服薬状況を適切に伝える", keys: ["飲めていますが", "残薬があり", "飲み忘れが", "服薬状況"] },
    { match: "服薬意図", keys: ["何のためのお薬", "何のための薬", "何のお薬か", "ご存じでしょう"] },
    { match: "残薬数", keys: ["カレンダー", "残薬", "回分残って", "錠残って", "余って"] },
    { match: "医師等への情報共有", keys: ["主治医", "ケアマネ", "先生や", "医師等", "共有いたし"] },
    { match: "情報を得た日", keys: ["月", "日に在宅訪問", "日に面談", "訪問した際", "面談した際", "先日訪問"] },
    { match: "患者の生活情報", keys: ["生活面では", "食事・睡眠", "食事や睡眠", "生活情報", "生活状況は"] },
    { match: "患者情報について質問", keys: ["患者情報について", "ここまでの情報", "ここまでの内容", "ここまででご質問"] },
    { match: "現在の処方についての提案", keys: ["中止", "継続", "別薬への変更", "変更をご提案", "減量", "増量", "つきましては"] },
    { match: "提案理由", keys: ["理由は", "ためです", "改善するため", "防ぐため"] },
    { match: "薬剤名・規格", keys: ["代替薬", "ミリグラム", "mg", "規格", "いかがでしょうか"] },
    { match: "処方内容を復唱", keys: ["変更ですね", "継続ですね", "中止ですね", "日分ですね", "食後ですね", "ミリですね", "mgですね"] },
    { match: "依頼内容を復唱", keys: ["次回の訪問", "次回訪問", "確認してご報告", "確認いたし", "お伝えいたし"] },
    { match: "依頼や質問", keys: ["ご依頼", "依頼や", "薬局への"] },
    { match: "指導薬剤師に伝える", keys: ["記録して", "指導薬剤師に", "指導薬剤師へ"] },
    { match: "指導薬剤師へ伝える", keys: ["指導薬剤師にも", "指導薬剤師へ", "指導薬剤師に"] },
    { match: "質問や言い忘れ", keys: ["ご質問や", "質問や", "言い忘れた", "言い忘れは", "伝えておきたい", "分かりにくい点", "分からないこと"] },
    { match: "聞き漏らしや質問", keys: ["分からない点", "わからない点", "ご質問は", "聞き漏らし"] },
    { match: "適切に会話を終える", keys: ["ありがとうございました", "ありがとうございます", "お時間をいただき"] },
    { match: "しめくくり", keys: ["ありがとうございました", "ありがとうございます", "お大事に", "お待ちください", "また次回もよろしく"] },
    { match: "あいさつ", keys: ["こんにちは", "おはようございます", "いらっしゃいませ"] }
  ];

  function getKeywordsForItem(item) {
    const rule = KEYWORD_RULES.find(r => item.text.includes(r.match));
    if (rule) return rule.keys.slice();
    const cleaned = item.text
      .replace(/[（(].*?[）)]/g, "")
      .replace(/を確認する|を尋ねる|をきく|を聞く|を説明する|を伝える|を行う|をする/g, "");
    return cleaned.length >= 2 ? [cleaned.slice(0, Math.min(5, cleaned.length))] : [item.text];
  }

  function normalizeSpeech(str) {
    return (str || "")
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[、。,.!?！？「」『』（）()・]/g, "");
  }

  const isInAppBrowser = /\b(Line|Instagram|FBAN|FBAV)\b/i.test(navigator.userAgent || "");
  const isIOS = /iP(hone|ad|od)/i.test(navigator.userAgent || "") ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function escHtml(s) {
    return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  // ==================== DOM参照 ====================
  const viewTest = document.getElementById("view-test");
  const navTestBtn = document.getElementById("nav-test-btn");
  const btnTestBack = document.getElementById("btn-test-back");
  const btnPracticeToTest = document.getElementById("btn-practice-to-test");
  const btnBottomToTest = document.getElementById("btn-bottom-to-test");

  const testTabBtns = document.querySelectorAll(".test-mode-tab");
  const panelVoice = document.getElementById("test-panel-voice");
  const panelQuiz = document.getElementById("test-panel-quiz");
  const panelRecord = document.getElementById("test-panel-record");

  // 声出し自動判定DOM
  const voiceTaskSelect = document.getElementById("voice-task-select");
  const voiceStartBtn = document.getElementById("voice-start-btn");
  const voiceManualTimerBtn = document.getElementById("voice-manual-timer-btn");
  const voiceResetBtn = document.getElementById("voice-reset-btn");
  const voiceStatusEl = document.getElementById("voice-status");
  const voiceHelpBox = document.getElementById("voice-help-box");
  const voiceTimerEl = document.getElementById("voice-timer");
  const voiceTranscriptEl = document.getElementById("voice-transcript");
  const voiceScoreText = document.getElementById("voice-score-text");
  const voiceItemsEl = document.getElementById("voice-items");
  const voiceSendWeakBtn = document.getElementById("voice-send-weak-btn");

  // 録画・録音DOM
  const recTaskSelect = document.getElementById("rec-task-select");
  const recFlowToggle = document.getElementById("rec-flow-toggle");
  const recFlowBox = document.getElementById("rec-flow-box");
  const recKindSelect = document.getElementById("rec-kind-select");
  const recStartBtn = document.getElementById("rec-start-btn");
  const recStopBtn = document.getElementById("rec-stop-btn");
  const recTimerEl = document.getElementById("rec-timer");
  const recTimerSubEl = document.getElementById("rec-timer-sub");
  const recStatusEl = document.getElementById("rec-status");
  const recHelpBox = document.getElementById("rec-help-box");
  const recPreviewVideo = document.getElementById("rec-preview-video");
  const recPlaybackWrap = document.getElementById("rec-playback-wrap");
  const recPlaybackVideo = document.getElementById("rec-playback-video");
  const recPlaybackAudio = document.getElementById("rec-playback-audio");

  // ==================== 共通初期化・課題連動 ====================
  function populateTaskSelects() {
    voiceTaskSelect.innerHTML = "";
    if (recTaskSelect) recTaskSelect.innerHTML = "";
    OSCE_TASKS.forEach(t => {
      const opt1 = document.createElement("option");
      opt1.value = t.id;
      opt1.textContent = `${t.num} ${t.title}`;
      voiceTaskSelect.appendChild(opt1);

      if (recTaskSelect) {
        const opt2 = document.createElement("option");
        opt2.value = t.id;
        opt2.textContent = `${t.num} ${t.title}`;
        recTaskSelect.appendChild(opt2);
      }
    });
  }

  let syncingTask = false;
  function syncTestTask(taskId, source) {
    if (syncingTask || !taskId) return;
    if (!OSCE_TASKS.some(t => t.id === taskId)) return;
    syncingTask = true;
    try {
      if (source !== "voice" && voiceTaskSelect.value !== taskId) {
        voiceTaskSelect.value = taskId;
        resetVoiceTest();
      }
      if (source !== "record" && recTaskSelect && recTaskSelect.value !== taskId) {
        recTaskSelect.value = taskId;
        renderRecFlowBox();
      }
      if (source !== "quiz" && window.OSCEQuiz) {
        window.OSCEQuiz.setTask(taskId, true);
      }
    } finally {
      syncingTask = false;
    }
  }
  window.__osceSyncTestTask = syncTestTask;

  function openTestView(taskId, subTab) {
    if (taskId) {
      syncTestTask(taskId, "open");
    } else if (typeof currentTask !== "undefined" && currentTask && currentTask.id) {
      syncTestTask(currentTask.id, "open");
    }
    switchTestTab(subTab || "voice");
    renderVoiceChecklist();
    renderRecFlowBox();
    showView(viewTest);
  }

  function switchTestTab(tabKey) {
    stopVoiceRecognition(false);
    stopMediaRecording(true);
    if (window.OSCEQuiz) window.OSCEQuiz.stop();

    testTabBtns.forEach(btn => {
      const active = btn.dataset.testTab === tabKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    panelVoice.classList.toggle("hidden", tabKey !== "voice");
    panelQuiz.classList.toggle("hidden", tabKey !== "quiz");
    panelRecord.classList.toggle("hidden", tabKey !== "record");

    if (tabKey === "quiz" && window.OSCEQuiz) {
      window.OSCEQuiz.reset();
    }
  }

  testTabBtns.forEach(btn => {
    btn.addEventListener("click", () => switchTestTab(btn.dataset.testTab));
  });

  navTestBtn.addEventListener("click", () => {
    if (viewTest.classList.contains("active")) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const activeTaskId = (typeof currentTask !== "undefined" && currentTask) ? currentTask.id : null;
    openTestView(activeTaskId, "quiz");
  });

  btnTestBack.addEventListener("click", () => {
    renderHome();
    showView(viewHome);
  });

  function jumpFromPracticeToVoice() {
    openTestView((typeof currentTask !== "undefined" && currentTask) ? currentTask.id : null, "voice");
  }
  if (btnPracticeToTest) btnPracticeToTest.addEventListener("click", jumpFromPracticeToVoice);
  if (btnBottomToTest) btnBottomToTest.addEventListener("click", jumpFromPracticeToVoice);

  // 画面離脱時の確実な停止（app.js の showView と連動）
  if (typeof window.registerLeaveViewCleanup === "function") {
    window.registerLeaveViewCleanup(() => {
      stopVoiceRecognition(false);
      stopMediaRecording(true);
    });
  }

  // ==================== ② 声出し自動判定テスト ====================
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isListening = false;
  let isManualTimerRunning = false;
  let restartTimeoutId = null;
  let finalTranscript = "";
  let interimTranscript = "";
  let voicePassedSet = new Set(); // 自動 or 手動で言えた項目ID
  let voiceAutoSet = new Set();   // 自動検出された項目ID
  let voiceSeconds = 300;
  let voiceTimerId = null;
  let voiceEndAt = null;

  function getSelectedVoiceTask() {
    return OSCE_TASKS.find(t => t.id === voiceTaskSelect.value) || OSCE_TASKS[0];
  }

  function formatSec(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function showVoiceHelp(html) {
    if (!voiceHelpBox) return;
    if (!html) {
      voiceHelpBox.innerHTML = "";
      voiceHelpBox.classList.add("hidden");
    } else {
      voiceHelpBox.innerHTML = html;
      voiceHelpBox.classList.remove("hidden");
    }
  }

  function revealManualTimerFallback() {
    if (voiceManualTimerBtn) voiceManualTimerBtn.classList.remove("hidden");
  }

  function startVoiceCountdown(onFinishMsg) {
    if (voiceSeconds === 0) voiceSeconds = 300;
    voiceEndAt = Date.now() + voiceSeconds * 1000;
    voiceTimerEl.textContent = formatSec(voiceSeconds);
    if (voiceTimerId) clearInterval(voiceTimerId);
    voiceTimerId = setInterval(() => {
      if (!voiceEndAt) return;
      voiceSeconds = Math.max(0, Math.ceil((voiceEndAt - Date.now()) / 1000));
      voiceTimerEl.textContent = formatSec(voiceSeconds);
      if (voiceSeconds === 0) {
        stopVoiceRecognition(false);
        voiceStatusEl.textContent = "5分終了！言えなかった項目を確認して弱点に保存しましょう";
        showToast(onFinishMsg || "5分終了！結果を確認しましょう");
      }
    }, 250);
  }

  function startManualVoiceTimer() {
    if (isManualTimerRunning) {
      stopVoiceRecognition(false);
      return;
    }
    stopVoiceRecognition(true);
    isManualTimerRunning = true;
    if (voiceManualTimerBtn) {
      voiceManualTimerBtn.textContent = "■ タイマー停止";
      voiceManualTimerBtn.classList.add("recording");
    }
    voiceStatusEl.textContent = "⏱ 5分タイマー計測中（声に出しながら、言えた項目をタップして採点してください）";
    startVoiceCountdown("5分終了！手動採点の結果を確認しましょう");
  }

  function resetVoiceTest() {
    stopVoiceRecognition(false);
    showVoiceHelp("");
    finalTranscript = "";
    interimTranscript = "";
    voicePassedSet.clear();
    voiceAutoSet.clear();
    voiceSeconds = 300;
    voiceTimerEl.textContent = formatSec(voiceSeconds);
    voiceTranscriptEl.textContent = "マイク開始を押して、本番どおりに声に出して話してください。";
    if (!SpeechRecognitionAPI) {
      revealManualTimerFallback();
      voiceStatusEl.textContent = "このブラウザは自動音声判定に未対応です（「⏱ タイマーのみ開始」とタップ採点が使えます）";
      if (isInAppBrowser) {
        showVoiceHelp("<strong>ヒント：</strong>LINE等のアプリ内ブラウザでは音声認識が使えないことがあります。右下メニュー等から<strong>「Safariで開く」</strong>と使える場合があります。");
      }
    }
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
          <span>${escHtml(chunk.step)}：${escHtml(chunk.title)}</span>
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
        const diffTag = item.isDiff ? `<span class="diff-inline-tag">${escHtml(item.diffTag)}</span>` : "";

        row.innerHTML = `
          ${badge}
          <span class="v-text">${diffTag}${escHtml(item.text)}</span>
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
      revealManualTimerFallback();
      voiceStatusEl.textContent = "このブラウザは音声認識に未対応です（「⏱ タイマーのみ開始」で手動採点できます）";
      if (isInAppBrowser) {
        showVoiceHelp("<strong>ヒント：</strong>LINE等のアプリ内ブラウザで開いている場合は、<strong>「Safariで開く」</strong>をお試しください。このままタイマーとタップ採点でも練習できます。");
      }
      showToast("音声認識未対応のため手動採点モードが使えます");
      return;
    }
    if (isListening) return;
    if (isManualTimerRunning) stopVoiceRecognition(true);
    showVoiceHelp("");

    recognition = new SpeechRecognitionAPI();
    recognition.lang = "ja-JP";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      isListening = true;
      voiceStartBtn.textContent = "■ マイク停止";
      voiceStartBtn.classList.add("recording");
      voiceStatusEl.textContent = "● 聞き取り中… 本番どおりに声に出して話してください";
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
      const err = event.error;
      if (err === "no-speech") {
        // 無音タイムアウトは onend 側の自動再接続に任せる
        return;
      }
      if (err === "aborted" && !isListening) {
        return;
      }
      // 致命的エラー時は再起動ループを防ぐため先に isListening = false にして停止
      isListening = false;
      revealManualTimerFallback();

      if (err === "not-allowed") {
        voiceStatusEl.textContent = "マイクの使用が許可されていません。";
        showVoiceHelp(
          isInAppBrowser
            ? "<strong>対処法：</strong>LINE等のアプリ内ブラウザではマイクが制限されることがあります。<strong>「Safariで開く」</strong>か、上の<strong>「⏱ タイマーのみ開始」</strong>＋タップ採点をお使いください。"
            : "<strong>対処法：</strong>アドレスバー左のアイコン（ぁあ／設定）→「Webサイトの設定」→ マイクを<strong>「許可」</strong>にしてください。すぐ練習したい場合は<strong>「⏱ タイマーのみ開始」</strong>で採点できます。"
        );
      } else if (err === "service-not-allowed") {
        voiceStatusEl.textContent = "この端末またはブラウザ設定で音声認識がオフになっています。";
        showVoiceHelp(
          isIOS
            ? "<strong>iPhone / iPad の対処法：</strong>①「設定 → 一般 → キーボード → <strong>音声入力を有効にする</strong>」をオン ②LINE等から開いている場合は<strong>「Safariで開く」</strong>をお試しください。使えない時も<strong>「⏱ タイマーのみ開始」</strong>で練習できます。"
            : "<strong>対処法：</strong>標準ブラウザ（Safari / Chrome）で開くか、<strong>「⏱ タイマーのみ開始」</strong>＋タップ採点をお使いください。"
        );
      } else if (err === "audio-capture") {
        voiceStatusEl.textContent = "マイクが見つからないか、他のアプリで使用中です。";
        showVoiceHelp("<strong>対処法：</strong>通話や録画を閉じてからもう一度押すか、<strong>「⏱ タイマーのみ開始」</strong>で練習してください。");
      } else if (err === "network") {
        voiceStatusEl.textContent = "通信エラーのため音声認識が停止しました（音声認識にはネット接続が必要です）。";
        showVoiceHelp("<strong>対処法：</strong>電波の良い場所で再開するか、<strong>「⏱ タイマーのみ開始」</strong>でそのまま5分練習を続けられます。");
      } else {
        voiceStatusEl.textContent = "音声認識が停止しました。もう一度押すか「⏱ タイマーのみ開始」をお使いください。";
      }
      stopVoiceRecognition(true);
    };

    recognition.onend = () => {
      // iOS Safari等で無音時に区切られた場合、未確定の発話を退避してから自動再接続
      if (interimTranscript.trim()) {
        finalTranscript += interimTranscript.trim() + " ";
        interimTranscript = "";
      }
      if (isListening && !document.hidden) {
        clearTimeout(restartTimeoutId);
        restartTimeoutId = setTimeout(() => {
          if (!isListening || !recognition) return;
          try {
            recognition.start();
          } catch {
            stopVoiceRecognition(false);
          }
        }, 150);
      }
    };

    try {
      isListening = true;
      recognition.start();
      startVoiceCountdown("5分終了！結果を確認しましょう");
    } catch {
      isListening = false;
      revealManualTimerFallback();
      voiceStatusEl.textContent = "マイクの起動に失敗しました。もう一度押すか「⏱ タイマーのみ開始」をお使いください。";
    }
  }

  function stopVoiceRecognition(keepStatus) {
    isListening = false;
    isManualTimerRunning = false;
    clearTimeout(restartTimeoutId);
    restartTimeoutId = null;

    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch {}
      recognition = null;
    }
    if (voiceTimerId) {
      if (voiceEndAt) {
        voiceSeconds = Math.max(0, Math.ceil((voiceEndAt - Date.now()) / 1000));
        voiceTimerEl.textContent = formatSec(voiceSeconds);
      }
      clearInterval(voiceTimerId);
      voiceTimerId = null;
    }
    voiceEndAt = null;

    voiceStartBtn.textContent = voiceSeconds > 0 && voiceSeconds < 300 ? "● マイク再開" : "● マイク開始（5分）";
    voiceStartBtn.classList.remove("recording");
    if (voiceManualTimerBtn) {
      voiceManualTimerBtn.textContent = voiceSeconds > 0 && voiceSeconds < 300 ? "⏱ タイマー再開" : "⏱ タイマーのみ開始";
      voiceManualTimerBtn.classList.remove("recording");
    }
    if (!keepStatus && SpeechRecognitionAPI) {
      voiceStatusEl.textContent = voiceSeconds > 0 && voiceSeconds < 300
        ? "一時停止中（再開または結果の弱点保存ができます）"
        : "待機中（押すと5分タイマーと音声判定が始まります）";
    }
  }

  voiceStartBtn.addEventListener("click", () => {
    if (isListening) stopVoiceRecognition(false);
    else startVoiceRecognition();
  });

  if (voiceManualTimerBtn) {
    voiceManualTimerBtn.addEventListener("click", startManualVoiceTimer);
  }

  voiceResetBtn.addEventListener("click", resetVoiceTest);
  voiceTaskSelect.addEventListener("change", () => {
    resetVoiceTest();
    syncTestTask(voiceTaskSelect.value, "voice");
  });

  voiceSendWeakBtn.addEventListener("click", () => {
    const task = getSelectedVoiceTask();
    let added = 0;
    let missedTotal = 0;
    task.chunks.forEach(c => {
      c.items.forEach(item => {
        if (!voicePassedSet.has(item.id)) {
          missedTotal++;
          if (!weakSet.has(item.id)) {
            weakSet.add(item.id);
            added++;
          }
        }
      });
    });
    saveWeakSet();
    if (missedTotal === 0) {
      showToast("全項目クリアです！素晴らしい！");
    } else {
      showToast(added > 0 ? `言えなかった ${added}件を弱点に保存しました` : "抜けた項目はすべて弱点に登録済みです");
    }
  });

  // ==================== ③ 自撮り動画・音声チェック ====================
  let mediaStream = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlobUrl = null;
  let recStartAt = null;
  let recTimerId = null;
  let discardRecordingOnStop = false;

  function showRecHelp(html) {
    if (!recHelpBox) return;
    if (!html) {
      recHelpBox.innerHTML = "";
      recHelpBox.classList.add("hidden");
    } else {
      recHelpBox.innerHTML = html;
      recHelpBox.classList.remove("hidden");
    }
  }

  function pausePlayback() {
    if (recPlaybackVideo) {
      try { recPlaybackVideo.pause(); } catch {}
    }
    if (recPlaybackAudio) {
      try { recPlaybackAudio.pause(); } catch {}
    }
  }

  function resetRecSelfChecks() {
    document.querySelectorAll(".rec-self-check .attitude-item").forEach(label => {
      const cb = label.querySelector("input[type='checkbox']");
      if (cb) cb.checked = false;
      label.classList.remove("checked");
    });
  }

  document.querySelectorAll(".rec-self-check .attitude-item").forEach(label => {
    const cb = label.querySelector("input[type='checkbox']");
    if (cb) {
      cb.addEventListener("change", () => {
        label.classList.toggle("checked", cb.checked);
      });
    }
  });

  function renderRecFlowBox() {
    if (!recFlowBox || !recTaskSelect) return;
    const task = OSCE_TASKS.find(t => t.id === recTaskSelect.value) || OSCE_TASKS[0];
    recFlowBox.innerHTML = `
      <div style="font-weight:800;color:var(--navy);margin-bottom:6px;">${escHtml(task.num)} ${escHtml(task.title)} の塊メモ</div>
      <div style="font-size:12px;color:var(--amber);font-weight:700;margin-bottom:6px;">★注目：${escHtml(task.diffSummary)}</div>
      ${task.chunks.map(c => `<div style="margin-bottom:3px;"><strong>${escHtml(c.step)}・${escHtml(c.title)}（${c.items.length}つ）</strong></div>`).join("")}
    `;
  }

  if (recTaskSelect) {
    recTaskSelect.addEventListener("change", () => {
      renderRecFlowBox();
      syncTestTask(recTaskSelect.value, "record");
    });
  }

  if (recFlowToggle && recFlowBox) {
    recFlowToggle.addEventListener("click", () => {
      const hidden = recFlowBox.classList.toggle("hidden");
      recFlowToggle.textContent = hidden ? "塊メモを見る" : "塊メモを閉じる";
    });
  }

  function updateRecTimerDisplay(sec) {
    recTimerEl.textContent = formatSec(sec);
    if (!recTimerSubEl) return;
    if (sec >= 300) {
      recTimerSubEl.textContent = "／ 5分目安に到達！";
      recTimerSubEl.style.color = "var(--red)";
    } else if (sec >= 240) {
      recTimerSubEl.textContent = "／ 残り1分（締めへ）";
      recTimerSubEl.style.color = "var(--amber)";
    } else {
      recTimerSubEl.textContent = "／ 目安 05:00";
      recTimerSubEl.style.color = "";
    }
  }

  function releaseMediaStream() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      mediaStream = null;
    }
    recPreviewVideo.srcObject = null;
    recPreviewVideo.classList.add("hidden");
  }

  async function startMediaRecording() {
    showRecHelp("");
    pausePlayback();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      recStatusEl.textContent = "この環境ではカメラ・マイク録画が使えません。";
      showRecHelp("<strong>対処法：</strong>LINE等のアプリ内ブラウザから開いている場合は<strong>「Safariで開く」</strong>をお試しください（HTTPS接続の標準ブラウザが必要です）。");
      return;
    }
    if (typeof window.MediaRecorder === "undefined") {
      recStatusEl.textContent = "このブラウザは録画・録音機能（MediaRecorder）に未対応です。";
      showRecHelp("<strong>対処法：</strong>iPhone / iPad の標準<strong>Safari</strong>で開き直してお試しください。");
      return;
    }

    const isVideo = recKindSelect.value === "video";
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo ? { facingMode: "user" } : false
      });

      recordedChunks = [];
      discardRecordingOnStop = false;
      if (recordedBlobUrl) {
        URL.revokeObjectURL(recordedBlobUrl);
        recordedBlobUrl = null;
      }
      recPlaybackWrap.classList.add("hidden");
      resetRecSelfChecks();

      if (isVideo) {
        recPreviewVideo.srcObject = mediaStream;
        recPreviewVideo.classList.remove("hidden");
        const playPromise = recPreviewVideo.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      } else {
        recPreviewVideo.classList.add("hidden");
      }

      // iOS Safari (mp4) / Chrome (webm) 両対応のMIME自動選択
      let recorderOptions = undefined;
      if (typeof MediaRecorder.isTypeSupported === "function") {
        const candidates = isVideo
          ? ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"]
          : ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
        const supported = candidates.find(t => MediaRecorder.isTypeSupported(t));
        if (supported) recorderOptions = { mimeType: supported };
      }

      mediaRecorder = recorderOptions
        ? new MediaRecorder(mediaStream, recorderOptions)
        : new MediaRecorder(mediaStream);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        if (discardRecordingOnStop || recordedChunks.length === 0) {
          recordedChunks = [];
          return;
        }
        const mime = mediaRecorder && mediaRecorder.mimeType
          ? mediaRecorder.mimeType
          : (isVideo ? "video/mp4" : "audio/mp4");
        const blob = new Blob(recordedChunks, { type: mime });
        recordedBlobUrl = URL.createObjectURL(blob);
        recPlaybackWrap.classList.remove("hidden");
        if (isVideo) {
          recPlaybackVideo.src = recordedBlobUrl;
          recPlaybackVideo.classList.remove("hidden");
          recPlaybackAudio.classList.add("hidden");
          recPlaybackAudio.removeAttribute("src");
        } else {
          recPlaybackAudio.src = recordedBlobUrl;
          recPlaybackAudio.classList.remove("hidden");
          recPlaybackVideo.classList.add("hidden");
          recPlaybackVideo.removeAttribute("src");
        }
        recStatusEl.textContent = "録画・録音が完了しました！下のプレイヤーで見返せます（端末内のみで再生・外部送信なし）";
      };

      mediaRecorder.start(1000);
      recStartAt = Date.now();
      updateRecTimerDisplay(0);
      if (recTimerId) clearInterval(recTimerId);
      recTimerId = setInterval(() => {
        if (!recStartAt) return;
        const sec = Math.floor((Date.now() - recStartAt) / 1000);
        updateRecTimerDisplay(sec);
      }, 250);

      recStartBtn.disabled = true;
      recStopBtn.disabled = false;
      recStatusEl.textContent = isVideo
        ? "● 動画録画中… 表情・目線・声の速さを意識して話しましょう"
        : "● 音声録音中… 声の大きさや速さを意識して話しましょう";
    } catch (err) {
      releaseMediaStream();
      const name = err && err.name ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        recStatusEl.textContent = "カメラまたはマイクの許可が拒否されました。";
        showRecHelp(
          isInAppBrowser
            ? "<strong>対処法：</strong>LINE等のアプリ内ブラウザではカメラ・マイクが拒否されることがあります。右下メニュー等から<strong>「Safariで開く」</strong>をお試しください。"
            : "<strong>対処法：</strong>Safariのアドレスバー左のアイコン（ぁあ／設定）→「Webサイトの設定」からカメラ・マイクを<strong>「許可」</strong>にしてください。"
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        recStatusEl.textContent = isVideo
          ? "カメラまたはマイクが見つかりませんでした。"
          : "マイクが見つかりませんでした。";
        if (isVideo) {
          showRecHelp("<strong>ヒント：</strong>カメラがない端末では、記録タイプを<strong>「音声だけ」</strong>に切り替えると録音できます。");
        }
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        recStatusEl.textContent = "カメラまたはマイクが他のアプリで使用中のため開始できませんでした。";
        showRecHelp("<strong>対処法：</strong>他の通話アプリや別タブの録画を閉じてから、もう一度お試しください。");
      } else {
        recStatusEl.textContent = "録画・録音の開始に失敗しました。標準ブラウザ（Safari / Chrome）でお試しください。";
      }
    }
  }

  function stopMediaRecording(silent) {
    pausePlayback();
    discardRecordingOnStop = Boolean(silent);

    if (recTimerId) {
      clearInterval(recTimerId);
      recTimerId = null;
    }
    recStartAt = null;

    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try { mediaRecorder.stop(); } catch {}
    }
    releaseMediaStream();

    recStartBtn.disabled = false;
    recStopBtn.disabled = true;
    if (silent) {
      updateRecTimerDisplay(0);
      recStatusEl.textContent = "待機中（カメラやマイクのデータは外部に送られません）";
    }
  }

  recStartBtn.addEventListener("click", startMediaRecording);
  recStopBtn.addEventListener("click", () => stopMediaRecording(false));

  // タブ閉じ・バックグラウンド遷移時のカメラ・マイク解放
  window.addEventListener("pagehide", () => {
    stopVoiceRecognition(false);
    stopMediaRecording(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && isListening && recognition) {
      // 画面ロック中に再接続ループしないよう一時停止
      stopVoiceRecognition(false);
    }
  });

  // ==================== 初期化 ====================
  populateTaskSelects();
  renderRecFlowBox();
  resetVoiceTest();

  // クエリ ?view=test&sub=quiz 等の確認用（quiz.js 読み込み後に連動できるよう次ティックでも同期）
  const qParams = new URLSearchParams(location.search);
  if (qParams.get("view") === "test") {
    const initTask = qParams.get("task");
    const initSub = qParams.get("sub") || "voice";
    openTestView(initTask, initSub);
    setTimeout(() => {
      if (initTask) syncTestTask(initTask, "open");
    }, 0);
  }

  // テスト検証用に一部関数を公開
  window.__OSCE_TEST__ = { getKeywordsForItem, normalizeSpeech };
})();
