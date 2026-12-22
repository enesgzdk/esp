/**
 * ESP A1-A2 Main Application (app.js)
 * ------------------------------------------------------------
 * Disleksi dostu, ses ve konuşma odaklı İspanyolca A1→A2 PWA uygulaması.
 * Veri: ./data.json (630 öğe, 6 aşama)
 * Depolama: ./storage.js (EspStorageLib)
 */
(function () {
  'use strict';

  const STAGE_META = {
    1: { title: 'Aşama 1', subtitle: 'Tanışma & Temeller', level: 'A1' },
    2: { title: 'Aşama 2', subtitle: 'Temel Fiiller & Eylemler', level: 'A1' },
    3: { title: 'Aşama 3', subtitle: 'Kafe, Alışveriş & Yönler', level: 'A1+' },
    4: { title: 'Aşama 4', subtitle: 'Zaman, Planlar & Rutinler', level: 'A1–A2' },
    5: { title: 'Aşama 5', subtitle: 'Bağlaçlar & Geçmiş Zaman', level: 'A2' },
    6: { title: 'Aşama 6', subtitle: 'Fikirler & Karşılaştırma', level: 'A2' }
  };

  const MODE_META = {
    phrase: { title: 'Sesli / Kalıp Modu', context: 'Kulaklık / Yürüyüş' },
    word: { title: 'Hızlı Kelime Modu', context: 'Metro / Kısa Boşluklar' },
    grammar: { title: 'Mini Gramer Modu', context: 'Masada / Evde Çalışma' }
  };

  const storage = new window.EspStorageLib.EspStorage();

  const appState = {
    items: [],
    view: 'home', // 'home' | 'study'
    selectedStage: storage.getPrefs().selectedStage || 1,
    mode: null,   // 'phrase' | 'word' | 'grammar'
    queue: [],
    index: 0,
    revealed: false,
    autoPlay: false,
    lastPhraseRate: 'normal', // 'normal' | 'slow'
    phraseListenedCurrent: false,
    grammarAnswered: false,
    grammarSelectedOption: null,
    sessionCompleted: false,
    wordReviewAll: false,
    voices: [],
    deferredInstallPrompt: null,
    speakToken: 0,
    autoPlayTimer: null,
    audioCtx: null,
    resetConfirmArmed: false
  };

  /* -------------------- DOM Referansları -------------------- */
  const el = {
    homeView: document.getElementById('home-view'),
    studyView: document.getElementById('study-view'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    settingsBtn: document.getElementById('settings-btn'),
    installBtn: document.getElementById('install-btn'),
    settingsInstallBtn: document.getElementById('settings-install-btn'),
    installHint: document.getElementById('install-hint'),

    overallProgressBar: document.getElementById('overall-progress-bar'),
    overallProgressText: document.getElementById('overall-progress-text'),
    overallPercentText: document.getElementById('overall-percent-text'),
    streakCount: document.getElementById('streak-count'),
    streakNote: document.getElementById('streak-note'),

    stageSelector: document.getElementById('stage-selector'),
    stageHeading: document.getElementById('stage-heading'),
    stageSubheading: document.getElementById('stage-subheading'),
    modeCards: document.getElementById('mode-cards'),

    studyBackBtn: document.getElementById('study-back-btn'),
    studyModeLabel: document.getElementById('study-mode-label'),
    studyStageBadge: document.getElementById('study-stage-badge'),
    studyCounter: document.getElementById('study-counter'),
    studyProgressBar: document.getElementById('study-progress-bar'),
    studyCardSlot: document.getElementById('study-card-slot'),
    studyFooterSlot: document.getElementById('study-footer-slot'),

    settingsModal: document.getElementById('settings-modal'),
    settingsCloseBtn: document.getElementById('settings-close-btn'),
    accentGroup: document.getElementById('accent-group'),
    testVoiceBtn: document.getElementById('test-voice-btn'),
    voiceStatusText: document.getElementById('voice-status-text'),
    pauseGroup: document.getElementById('pause-group'),
    fontGroup: document.getElementById('font-group'),
    themeGroup: document.getElementById('theme-group'),
    sfxToggle: document.getElementById('sfx-toggle'),
    exportBtn: document.getElementById('export-btn'),
    importInput: document.getElementById('import-input'),
    resetProgressBtn: document.getElementById('reset-progress-btn'),
    toast: document.getElementById('toast')
  };

  /* -------------------- Yardımcılar -------------------- */
  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimeout = null;
  function showToast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toast.classList.remove('is-visible');
    }, 2800);
  }

  function applyPreferences() {
    const prefs = storage.getPrefs();
    document.documentElement.setAttribute('data-theme', prefs.theme === 'light' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-font', prefs.font === 'atkinson' ? 'atkinson' : 'lexend');

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', prefs.theme === 'light' ? '#f5f1e8' : '#181a1f');
    }

    if (el.themeToggleBtn) {
      const isDark = prefs.theme !== 'light';
      el.themeToggleBtn.setAttribute('aria-label', isDark ? 'Açık temaya geç' : 'Koyu temaya geç');
      el.themeToggleBtn.setAttribute('title', isDark ? 'Açık temaya geç' : 'Koyu temaya geç');
      el.themeToggleBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11z"/></svg>';
    }

    syncSettingsUI();
  }

  /* -------------------- Web Audio (Geri Bildirim Sesleri) -------------------- */
  function playFeedbackSound(isCorrect) {
    if (!storage.getPrefs().soundEffects) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!appState.audioCtx) {
        appState.audioCtx = new AudioCtx();
      }
      const ctx = appState.audioCtx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const notes = isCorrect ? [523.25, 659.25] : [293.66, 246.94];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.11 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.24);
      });
    } catch (_) {
      // Ses context desteklenmiyorsa sessiz geç
    }
  }

  /* -------------------- Web Speech API -------------------- */
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (list && list.length) {
      appState.voices = list;
      updateVoiceStatusText();
    }
  }

  function pickSpanishVoice(accent) {
    const voices = appState.voices.length
      ? appState.voices
      : ('speechSynthesis' in window ? window.speechSynthesis.getVoices() : []);
    if (!voices.length) return null;

    const target = accent.toLowerCase();
    const exactMatches = voices.filter((v) => v.lang && v.lang.toLowerCase() === target);
    const prefixMatches = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(target));
    const anySpanish = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('es'));

    const preferQuality = (arr) => {
      if (!arr.length) return null;
      return (
        arr.find((v) => /google|microsoft|natural|monica|paulina|jorge|helena/i.test(v.name)) ||
        arr[0]
      );
    };

    return preferQuality(exactMatches) || preferQuality(prefixMatches) || preferQuality(anySpanish);
  }

  function updateVoiceStatusText() {
    if (!el.voiceStatusText) return;
    if (!('speechSynthesis' in window)) {
      el.voiceStatusText.textContent = 'Bu tarayıcı Web Speech sesli okuma özelliğini desteklemiyor.';
      return;
    }
    const accent = storage.getPrefs().accent;
    const voice = pickSpanishVoice(accent);
    if (voice) {
      el.voiceStatusText.textContent = `Aktif ses: ${voice.name} (${voice.lang})`;
    } else {
      el.voiceStatusText.textContent = `Tarayıcı varsayılan ${accent} sesi kullanılacak.`;
    }
  }

  function stopSpeech(clearAutoTimer = true) {
    appState.speakToken += 1;
    if (clearAutoTimer && appState.autoPlayTimer) {
      clearTimeout(appState.autoPlayTimer);
      appState.autoPlayTimer = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
    setSpeakingVisual(false);
  }

  function setSpeakingVisual(active, speedKey = null) {
    document.querySelectorAll('[data-speak-btn]').forEach((btn) => {
      const matches = active && (!speedKey || btn.dataset.speakBtn === speedKey);
      btn.classList.toggle('is-speaking', matches);
    });
    const wave = document.getElementById('audio-wave-indicator');
    if (wave) {
      wave.classList.toggle('is-active', active);
    }
  }

  function speakSpanish(text, rate = 1.0, options = {}) {
    const { onComplete = null, speedKey = rate < 0.9 ? 'slow' : 'normal' } = options;
    stopSpeech(false);
    const token = appState.speakToken;

    if (!('speechSynthesis' in window)) {
      showToast('Bu tarayıcıda sesli okuma desteklenmiyor.');
      if (onComplete) onComplete(false);
      return;
    }

    const prefs = storage.getPrefs();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = prefs.accent || 'es-ES';
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voice = pickSpanishVoice(utterance.lang);
    if (voice) {
      utterance.voice = voice;
    }

    let settled = false;
    const finish = (ok) => {
      if (settled || token !== appState.speakToken) return;
      settled = true;
      clearTimeout(fallbackGuard);
      setSpeakingVisual(false);
      if (onComplete) onComplete(ok);
    };

    // Uzun okuma veya tarayıcı onend tetiklememe koruması
    const estimatedMs = Math.max(4000, Math.min(20000, text.length * 140 / Math.max(0.5, rate)));
    const fallbackGuard = setTimeout(() => finish(true), estimatedMs);

    utterance.onstart = () => {
      if (token !== appState.speakToken) return;
      setSpeakingVisual(true, speedKey);
    };
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);

    setSpeakingVisual(true, speedKey);
    try {
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      finish(false);
    }
  }

  /* -------------------- Auto-Play (Shadowing) -------------------- */
  function clearAutoPlayTimer() {
    if (appState.autoPlayTimer) {
      clearTimeout(appState.autoPlayTimer);
      appState.autoPlayTimer = null;
    }
    const statusEl = document.getElementById('shadowing-status');
    if (statusEl) {
      statusEl.classList.remove('is-waiting');
      statusEl.textContent = appState.autoPlay
        ? 'Otomatik oynat açık: dinle ve yüksek sesle tekrarla'
        : 'Kulaklıkla dinle, sonra yüksek sesle tekrarla';
    }
  }

  function runPhraseAutoPlay() {
    if (!appState.autoPlay || appState.view !== 'study' || appState.mode !== 'phrase') return;
    const item = appState.queue[appState.index];
    if (!item) return;

    const prefs = storage.getPrefs();
    const rate = appState.lastPhraseRate === 'slow' ? prefs.slowRate : prefs.rate;
    const pauseMs = prefs.autoPlayPauseMs || 2600;
    const tokenAtStart = appState.speakToken + 1;

    appState.phraseListenedCurrent = true;
    speakSpanish(item.es, rate, {
      speedKey: appState.lastPhraseRate,
      onComplete: () => {
        if (!appState.autoPlay || appState.view !== 'study' || appState.mode !== 'phrase') return;
        if (appState.speakToken !== tokenAtStart) return;

        storage.recordPhrasePractice(item.id, true);
        const statusEl = document.getElementById('shadowing-status');
        if (statusEl) {
          statusEl.classList.add('is-waiting');
          statusEl.textContent = `Şimdi sen tekrarla... (${(pauseMs / 1000).toFixed(1)} sn)`;
        }

        appState.autoPlayTimer = setTimeout(() => {
          appState.autoPlayTimer = null;
          if (!appState.autoPlay || appState.view !== 'study' || appState.mode !== 'phrase') return;
          if (appState.index < appState.queue.length - 1) {
            appState.index += 1;
            appState.revealed = false;
            appState.phraseListenedCurrent = false;
            renderStudyScreen();
            runPhraseAutoPlay();
          } else {
            appState.autoPlay = false;
            appState.sessionCompleted = true;
            renderStudyScreen();
            showToast('Aşamadaki tüm kalıplar tamamlandı!');
          }
        }, pauseMs);
      }
    });
  }

  /* -------------------- Ana Ekran Render -------------------- */
  function renderHome() {
    const overall = storage.getStats(appState.items);
    const stageStats = storage.getStats(appState.items, appState.selectedStage);
    const streak = storage.getStreak();

    el.overallProgressBar.style.width = `${overall.percent}%`;
    el.overallProgressText.textContent = `${overall.mastered} / ${overall.total} öğe`;
    el.overallPercentText.textContent = `%${overall.percent}`;

    el.streakCount.textContent = `${streak.current} gün`;
    if (streak.current === 0) {
      el.streakNote.textContent = 'Bugün ilk kartla serini başlat';
    } else if (streak.activeToday) {
      el.streakNote.textContent = `Bugün aktif · En uzun: ${streak.best} gün`;
    } else {
      el.streakNote.textContent = `Seriyi korumak için bugün 1 kart çalış`;
    }

    // Aşama seçici (1..6)
    const stageButtons = [];
    for (let s = 1; s <= 6; s += 1) {
      const st = storage.getStats(appState.items, s);
      const meta = STAGE_META[s];
      const active = s === appState.selectedStage;
      stageButtons.push(`
        <button
          type="button"
          class="stage-pill ${active ? 'is-active' : ''}"
          data-stage="${s}"
          aria-pressed="${active ? 'true' : 'false'}"
        >
          <span class="stage-pill-top">
            <span class="stage-pill-num">${meta.title}</span>
            <span class="stage-pill-level">${meta.level}</span>
          </span>
          <span class="stage-pill-sub">${meta.subtitle}</span>
          <span class="stage-pill-bar"><span style="width:${st.percent}%"></span></span>
          <span class="stage-pill-count">${st.mastered}/${st.total}</span>
        </button>
      `);
    }
    el.stageSelector.innerHTML = stageButtons.join('');

    const currentMeta = STAGE_META[appState.selectedStage];
    el.stageHeading.textContent = `${currentMeta.title}: ${currentMeta.subtitle}`;
    el.stageSubheading.textContent = `Ortama göre bir çalışma modu seç (${stageStats.mastered}/${stageStats.total} tamamlandı)`;

    const pStat = stageStats.byType.phrase;
    const wStat = stageStats.byType.word;
    const gStat = stageStats.byType.grammar;

    el.modeCards.innerHTML = `
      <button type="button" class="mode-card" data-mode="phrase" id="mode-phrase-btn">
        <div class="mode-card-header">
          <span class="mode-icon mode-icon-audio" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 13v4a2 2 0 0 0 2 2h1v-7H6a2 2 0 0 0-2 2zm14-1h-1v7h1a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2z"/><path d="M4 13a8 8 0 0 1 16 0"/></svg>
          </span>
          <span class="mode-context-tag">Kulaklık / Yürüyüş</span>
        </div>
        <h3 class="mode-title">Sesli / Kalıp Modu</h3>
        <p class="mode-desc">Cümleleri 1.0x veya 0.75x hızla dinle, otomatik shadowing ile yüksek sesle tekrarla.</p>
        <div class="mode-meta-row">
          <span class="mode-stat">${pStat.mastered} / ${pStat.total} kalıp</span>
          <span class="mode-cta">Başla →</span>
        </div>
      </button>

      <button type="button" class="mode-card" data-mode="word" id="mode-word-btn">
        <div class="mode-card-header">
          <span class="mode-icon mode-icon-word" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8M8 14h5"/></svg>
          </span>
          <span class="mode-context-tag">Metro / Kısa Boşluklar</span>
        </div>
        <h3 class="mode-title">Hızlı Kelime Modu</h3>
        <p class="mode-desc">Ön yüzde İspanyolca ve ses, arka yüzde anlam + ortak kök ipucu. Akıllı SRS tekrarı.</p>
        <div class="mode-meta-row">
          <span class="mode-stat">${wStat.due > 0 ? `${wStat.due} tekrar bekliyor` : `${wStat.mastered} / ${wStat.total} tamam`}</span>
          <span class="mode-cta">Başla →</span>
        </div>
      </button>

      <button type="button" class="mode-card" data-mode="grammar" id="mode-grammar-btn">
        <div class="mode-card-header">
          <span class="mode-icon mode-icon-grammar" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M5 19V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v13"/><path d="M9 9h6M9 13h4"/><path d="M4 19h16"/></svg>
          </span>
          <span class="mode-context-tag">Masada / Evde Çalışma</span>
        </div>
        <h3 class="mode-title">Mini Gramer Modu</h3>
        <p class="mode-desc">Kısa özet kurallar, net ipuçları ve anlık görsel + sesli geri bildirimli mini test.</p>
        <div class="mode-meta-row">
          <span class="mode-stat">${gStat.mastered} / ${gStat.total} kural</span>
          <span class="mode-cta">Başla →</span>
        </div>
      </button>
    `;
  }

  /* -------------------- Çalışma Oturumu Başlatma -------------------- */
  function startMode(mode, options = {}) {
    stopSpeech(true);
    const stageItems = appState.items.filter(
      (it) => it.stage === appState.selectedStage && it.type === mode
    );

    let queue = [...stageItems];
    appState.wordReviewAll = Boolean(options.reviewAll);

    if (mode === 'word' && !appState.wordReviewAll) {
      const today = window.EspStorageLib.getTodayKey();
      const dueItems = stageItems.filter((it) => storage.isDue(it.id, today));
      queue = dueItems;
    }

    appState.view = 'study';
    appState.mode = mode;
    appState.queue = queue;
    appState.index = 0;
    appState.revealed = false;
    appState.autoPlay = false;
    appState.phraseListenedCurrent = false;
    appState.grammarAnswered = false;
    appState.grammarSelectedOption = null;
    appState.sessionCompleted = queue.length === 0;

    el.homeView.hidden = true;
    el.studyView.hidden = false;
    renderStudyScreen();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function exitStudy() {
    appState.autoPlay = false;
    stopSpeech(true);
    appState.view = 'home';
    appState.mode = null;
    el.studyView.hidden = true;
    el.homeView.hidden = false;
    renderHome();
  }

  /* -------------------- Çalışma Ekranı Render -------------------- */
  function renderStudyScreen() {
    const modeInfo = MODE_META[appState.mode];
    const stageInfo = STAGE_META[appState.selectedStage];
    const total = appState.queue.length;

    el.studyModeLabel.textContent = modeInfo.title;
    el.studyStageBadge.textContent = stageInfo.title;

    if (appState.sessionCompleted || total === 0) {
      el.studyCounter.textContent = total ? `${total} / ${total}` : 'Tamamlandı';
      el.studyProgressBar.style.width = '100%';
      renderSessionComplete();
      return;
    }

    const currentNum = appState.index + 1;
    el.studyCounter.textContent = `${currentNum} / ${total}`;
    el.studyProgressBar.style.width = `${Math.round((currentNum / total) * 100)}%`;

    const item = appState.queue[appState.index];
    if (appState.mode === 'phrase') {
      renderPhraseCard(item);
    } else if (appState.mode === 'word') {
      renderWordCard(item);
    } else if (appState.mode === 'grammar') {
      renderGrammarCard(item);
    }
  }

  function renderSessionComplete() {
    const isWordCaughtUp = appState.mode === 'word' && appState.queue.length === 0;
    const title = isWordCaughtUp
      ? 'Bu aşamadaki tüm kelimeler güncel!'
      : 'Harika iş çıkardın!';
    const desc = isWordCaughtUp
      ? 'Aralıklı tekrar (SRS) takvimine göre bugün bekleyen kelime kalmadı. İstersen tüm aşamayı serbest tekrar edebilirsin.'
      : `${STAGE_META[appState.selectedStage].title} — ${MODE_META[appState.mode].title} oturumunu tamamladın.`;

    el.studyCardSlot.innerHTML = `
      <article class="study-card complete-card">
        <div class="complete-badge" aria-hidden="true">✓</div>
        <h2 class="complete-title">${title}</h2>
        <p class="complete-desc">${desc}</p>
        <div class="complete-actions">
          <button type="button" class="btn btn-primary" id="complete-replay-btn">
            ${isWordCaughtUp ? 'Tüm Kelimeleri Tekrar Et' : 'Baştan Çalış'}
          </button>
          <button type="button" class="btn btn-secondary" id="complete-home-btn">
            Ana Ekrana Dön
          </button>
        </div>
      </article>
    `;
    el.studyFooterSlot.innerHTML = '';

    document.getElementById('complete-replay-btn')?.addEventListener('click', () => {
      startMode(appState.mode, { reviewAll: true });
    });
    document.getElementById('complete-home-btn')?.addEventListener('click', exitStudy);
  }

  /* ---------- 1. Sesli / Kalıp Modu Kartı ---------- */
  function renderPhraseCard(item) {
    const entry = storage.getItemProgress(item.id);
    const isMastered = entry?.status === 'mastered';
    const accent = storage.getPrefs().accent;

    el.studyCardSlot.innerHTML = `
      <article class="study-card phrase-card">
        <div class="card-top-row">
          <span class="card-pill">${accent}</span>
          <label class="autoplay-switch" for="autoplay-toggle">
            <input type="checkbox" id="autoplay-toggle" ${appState.autoPlay ? 'checked' : ''} />
            <span class="switch-track" aria-hidden="true"></span>
            <span class="switch-label">Otomatik Oynat</span>
          </label>
        </div>

        <div class="audio-stage">
          <div class="audio-wave" id="audio-wave-indicator" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
          <p class="shadowing-hint" id="shadowing-status">
            ${appState.autoPlay ? 'Otomatik oynat açık: dinle ve yüksek sesle tekrarla' : 'Kulaklıkla dinle, sonra yüksek sesle tekrarla'}
          </p>

          <div class="audio-btn-row">
            <button type="button" class="btn btn-audio-main" id="phrase-play-normal" data-speak-btn="normal">
              <svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="6,4 20,12 6,20"/></svg>
              <span>Normal (1.0x)</span>
            </button>
            <button type="button" class="btn btn-audio-slow" id="phrase-play-slow" data-speak-btn="slow">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              <span>Yavaş (0.75x)</span>
            </button>
          </div>
        </div>

        <div class="phrase-reveal-area">
          ${
            appState.revealed
              ? `
                <div class="revealed-block">
                  <p class="card-es-text" lang="es">${escapeHTML(item.es)}</p>
                  <div class="meaning-stack">
                    <div class="meaning-row">
                      <span class="lang-tag">TR</span>
                      <span class="meaning-text">${escapeHTML(item.tr)}</span>
                    </div>
                    <div class="meaning-row">
                      <span class="lang-tag">EN</span>
                      <span class="meaning-text meaning-en">${escapeHTML(item.en)}</span>
                    </div>
                  </div>
                  ${
                    item.note
                      ? `<div class="note-box"><span class="note-label">İpucu</span><p>${escapeHTML(item.note)}</p></div>`
                      : ''
                  }
                </div>
                <button type="button" class="btn btn-ghost btn-block" id="toggle-text-btn">
                  Metni Gizle
                </button>
              `
              : `
                <button type="button" class="btn btn-secondary btn-block btn-reveal" id="toggle-text-btn">
                  Metni Göster
                </button>
              `
          }
        </div>
      </article>
    `;

    el.studyFooterSlot.innerHTML = `
      <div class="nav-controls">
        <button type="button" class="btn btn-secondary" id="prev-card-btn" ${appState.index === 0 ? 'disabled' : ''}>
          ← Önceki
        </button>
        <button type="button" class="btn btn-check ${isMastered ? 'is-done' : ''}" id="mark-phrase-btn" title="Çalışıldı olarak işaretle">
          ${isMastered ? '✓ Çalışıldı' : 'Çalıştım'}
        </button>
        <button type="button" class="btn btn-primary" id="next-card-btn">
          ${appState.index === appState.queue.length - 1 ? 'Bitir ✓' : 'Sonraki →'}
        </button>
      </div>
      <p class="keyboard-hint">Klavye: <kbd>Boşluk</kbd> dinle · <kbd>Enter</kbd> metin · <kbd>←</kbd> <kbd>→</kbd> gezin</p>
    `;

    document.getElementById('phrase-play-normal').addEventListener('click', () => {
      appState.lastPhraseRate = 'normal';
      appState.phraseListenedCurrent = true;
      clearAutoPlayTimer();
      speakSpanish(item.es, storage.getPrefs().rate, { speedKey: 'normal' });
    });

    document.getElementById('phrase-play-slow').addEventListener('click', () => {
      appState.lastPhraseRate = 'slow';
      appState.phraseListenedCurrent = true;
      clearAutoPlayTimer();
      speakSpanish(item.es, storage.getPrefs().slowRate, { speedKey: 'slow' });
    });

    document.getElementById('autoplay-toggle').addEventListener('change', (e) => {
      appState.autoPlay = e.target.checked;
      if (appState.autoPlay) {
        runPhraseAutoPlay();
      } else {
        stopSpeech(true);
        clearAutoPlayTimer();
      }
    });

    document.getElementById('toggle-text-btn').addEventListener('click', () => {
      appState.revealed = !appState.revealed;
      renderPhraseCard(item);
    });

    document.getElementById('mark-phrase-btn').addEventListener('click', () => {
      storage.recordPhrasePractice(item.id, !isMastered);
      renderPhraseCard(item);
    });

    document.getElementById('prev-card-btn').addEventListener('click', () => navigatePhrase(-1));
    document.getElementById('next-card-btn').addEventListener('click', () => navigatePhrase(1));
  }

  function navigatePhrase(delta) {
    const currentItem = appState.queue[appState.index];
    if (delta > 0 && currentItem && appState.phraseListenedCurrent) {
      storage.recordPhrasePractice(currentItem.id, true);
    }

    stopSpeech(true);
    const nextIdx = appState.index + delta;
    if (nextIdx < 0) return;
    if (nextIdx >= appState.queue.length) {
      appState.autoPlay = false;
      appState.sessionCompleted = true;
      renderStudyScreen();
      return;
    }

    appState.index = nextIdx;
    appState.revealed = false;
    appState.phraseListenedCurrent = false;
    renderStudyScreen();
    if (appState.autoPlay) {
      runPhraseAutoPlay();
    }
  }

  /* ---------- 2. Hızlı Kelime Modu Kartı ---------- */
  function renderWordCard(item) {
    const prev = storage.getItemProgress(item.id);
    const nextGoodDays = (prev?.reps || 0) >= 1 ? 4 : 3;

    el.studyCardSlot.innerHTML = `
      <article class="study-card word-card">
        <div class="card-top-row">
          <span class="card-pill">Kelime</span>
          <span class="card-pill card-pill-muted">${prev?.reps ? `${prev.reps}. tekrar` : 'Yeni'}</span>
        </div>

        <div class="word-front-block">
          <p class="word-es-text" lang="es">${escapeHTML(item.es)}</p>
          <div class="word-audio-row">
            <button type="button" class="btn btn-audio-main" id="word-speak-btn" data-speak-btn="normal">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>
              <span>Dinle</span>
            </button>
            <button type="button" class="btn btn-audio-slow btn-compact" id="word-speak-slow-btn" data-speak-btn="slow">
              0.75x
            </button>
          </div>
        </div>

        ${
          appState.revealed
            ? `
              <div class="word-back-block revealed-block">
                <div class="meaning-stack">
                  <div class="meaning-row">
                    <span class="lang-tag">TR</span>
                    <span class="meaning-text meaning-large">${escapeHTML(item.tr)}</span>
                  </div>
                  <div class="meaning-row">
                    <span class="lang-tag">EN</span>
                    <span class="meaning-text meaning-en">${escapeHTML(item.en)}</span>
                  </div>
                </div>
                ${
                  item.note
                    ? `<div class="note-box"><span class="note-label">Ortak Kök & İpucu</span><p>${escapeHTML(item.note)}</p></div>`
                    : ''
                }
              </div>
            `
            : `
              <div class="word-reveal-prompt">
                <button type="button" class="btn btn-primary btn-block btn-reveal" id="word-flip-btn">
                  Anlamı Göster
                </button>
              </div>
            `
        }
      </article>
    `;

    if (appState.revealed) {
      el.studyFooterSlot.innerHTML = `
        <div class="srs-grid" role="group" aria-label="Aralıklı tekrar değerlendirmesi">
          <button type="button" class="btn srs-btn srs-again" data-srs="again">
            <span class="srs-title">Bilmedim</span>
            <span class="srs-sub">Aynı gün</span>
          </button>
          <button type="button" class="btn srs-btn srs-hard" data-srs="hard">
            <span class="srs-title">Zorlandım</span>
            <span class="srs-sub">1 gün sonra</span>
          </button>
          <button type="button" class="btn srs-btn srs-good" data-srs="good">
            <span class="srs-title">Biliyorum</span>
            <span class="srs-sub">${nextGoodDays} gün sonra</span>
          </button>
        </div>
        <p class="keyboard-hint">Klavye: <kbd>1</kbd> Bilmedim · <kbd>2</kbd> Zorlandım · <kbd>3</kbd> Biliyorum · <kbd>R</kbd> Ses</p>
      `;

      el.studyFooterSlot.querySelectorAll('[data-srs]').forEach((btn) => {
        btn.addEventListener('click', () => handleWordRating(btn.dataset.srs));
      });
    } else {
      el.studyFooterSlot.innerHTML = `
        <p class="keyboard-hint">Klavye: <kbd>Boşluk</kbd> Anlamı göster · <kbd>R</kbd> Dinle · <kbd>→</kbd> Atla</p>
      `;
    }

    document.getElementById('word-speak-btn').addEventListener('click', () => {
      speakSpanish(item.es, storage.getPrefs().rate, { speedKey: 'normal' });
    });
    document.getElementById('word-speak-slow-btn').addEventListener('click', () => {
      speakSpanish(item.es, storage.getPrefs().slowRate, { speedKey: 'slow' });
    });
    document.getElementById('word-flip-btn')?.addEventListener('click', () => {
      appState.revealed = true;
      renderWordCard(item);
    });
  }

  function handleWordRating(rating) {
    const item = appState.queue[appState.index];
    if (!item) return;

    stopSpeech(true);
    storage.recordWordSRS(item.id, rating);

    // "Bilmedim" seçilen kelimeyi aynı oturumda birkaç kart sonra tekrar sor
    if (rating === 'again') {
      const insertAt = Math.min(appState.queue.length, appState.index + 4);
      appState.queue.splice(insertAt, 0, item);
      showToast('Aynı gün tekrarı için sıraya eklendi');
    }

    if (appState.index < appState.queue.length - 1) {
      appState.index += 1;
      appState.revealed = false;
      renderStudyScreen();
    } else {
      appState.sessionCompleted = true;
      renderStudyScreen();
    }
  }

  /* ---------- 3. Mini Gramer Modu Kartı ---------- */
  function parseGrammarPrompt(esText) {
    const idx = esText.indexOf(': ');
    if (idx > 0 && idx < esText.length - 2) {
      return {
        ruleTitle: esText.slice(0, idx).trim(),
        sentence: esText.slice(idx + 2).trim()
      };
    }
    return { ruleTitle: 'Gramer Kuralı', sentence: esText };
  }

  function buildFilledSentence(sentence, answer) {
    if (!sentence.includes('___')) return sentence;
    const parts = answer.includes(' / ') ? answer.split(' / ') : [answer];
    let i = 0;
    return sentence.replace(/___/g, () => {
      const replacement = parts[Math.min(i, parts.length - 1)];
      i += 1;
      return replacement;
    });
  }

  function cleanSentenceForSpeech(sentence) {
    // Parantez içi mastar veya Türkçe ipuçlarını sesli okumadan çıkar: "(hablar)", "(soğuk)"
    return sentence.replace(/\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim();
  }

  function renderGrammarCard(item) {
    const { ruleTitle, sentence } = parseGrammarPrompt(item.es);
    const filledSentence = buildFilledSentence(sentence, item.answer);
    const displaySentenceHTML = appState.grammarAnswered
      ? escapeHTML(filledSentence)
      : escapeHTML(sentence).replace(/___/g, '<span class="grammar-blank">___</span>');

    const letters = ['A', 'B', 'C', 'D'];
    const optionsHTML = (item.options || [])
      .map((opt, idx) => {
        let stateClass = '';
        if (appState.grammarAnswered) {
          if (opt === item.answer) {
            stateClass = 'is-correct';
          } else if (opt === appState.grammarSelectedOption) {
            stateClass = 'is-wrong';
          } else {
            stateClass = 'is-dimmed';
          }
        }
        return `
          <button
            type="button"
            class="option-btn ${stateClass}"
            data-option-index="${idx}"
            ${appState.grammarAnswered ? 'disabled' : ''}
          >
            <span class="option-key">${letters[idx] || idx + 1}</span>
            <span class="option-text" lang="es">${escapeHTML(opt)}</span>
          </button>
        `;
      })
      .join('');

    const isRight = appState.grammarAnswered && appState.grammarSelectedOption === item.answer;

    el.studyCardSlot.innerHTML = `
      <article class="study-card grammar-card">
        <div class="card-top-row">
          <span class="card-pill card-pill-accent">${escapeHTML(ruleTitle)}</span>
        </div>

        <p class="grammar-sentence" lang="es">${displaySentenceHTML}</p>

        ${
          item.note
            ? `<div class="note-box"><span class="note-label">Kural İpucu</span><p>${escapeHTML(item.note)}</p></div>`
            : ''
        }

        <div class="options-grid" role="group" aria-label="Cevap seçenekleri">
          ${optionsHTML}
        </div>

        ${
          appState.grammarAnswered
            ? `
              <div class="grammar-feedback ${isRight ? 'is-correct' : 'is-wrong'}" role="status" aria-live="polite">
                <div class="feedback-head">
                  <strong>${isRight ? '✓ Doğru!' : `✕ Doğru cevap: ${escapeHTML(item.answer)}`}</strong>
                  <button type="button" class="btn btn-audio-slow btn-compact" id="grammar-speak-btn" data-speak-btn="normal">
                    Dinle
                  </button>
                </div>
                <p class="feedback-tr">${escapeHTML(item.tr)}</p>
                <p class="feedback-en">${escapeHTML(item.en)}</p>
              </div>
            `
            : ''
        }
      </article>
    `;

    el.studyFooterSlot.innerHTML = `
      <div class="nav-controls">
        <button type="button" class="btn btn-secondary" id="prev-grammar-btn" ${appState.index === 0 ? 'disabled' : ''}>
          ← Önceki
        </button>
        <button type="button" class="btn btn-primary" id="next-grammar-btn">
          ${appState.index === appState.queue.length - 1 ? 'Bitir ✓' : 'Sonraki →'}
        </button>
      </div>
      <p class="keyboard-hint">Klavye: <kbd>1</kbd>–<kbd>4</kbd> şık seç · <kbd>←</kbd> <kbd>→</kbd> gezin</p>
    `;

    el.studyCardSlot.querySelectorAll('[data-option-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.optionIndex);
        handleGrammarSelect(item.options[idx]);
      });
    });

    document.getElementById('grammar-speak-btn')?.addEventListener('click', () => {
      speakSpanish(cleanSentenceForSpeech(filledSentence), storage.getPrefs().rate, { speedKey: 'normal' });
    });

    document.getElementById('prev-grammar-btn').addEventListener('click', () => navigateGrammar(-1));
    document.getElementById('next-grammar-btn').addEventListener('click', () => navigateGrammar(1));
  }

  function handleGrammarSelect(selectedOption) {
    if (appState.grammarAnswered) return;
    const item = appState.queue[appState.index];
    if (!item) return;

    const isCorrect = selectedOption === item.answer;
    appState.grammarAnswered = true;
    appState.grammarSelectedOption = selectedOption;

    storage.recordGrammarResult(item.id, isCorrect);
    playFeedbackSound(isCorrect);
    renderGrammarCard(item);

    // Doğru cümleyi kısa gecikmeyle sesli oku
    const { sentence } = parseGrammarPrompt(item.es);
    const spoken = cleanSentenceForSpeech(buildFilledSentence(sentence, item.answer));
    setTimeout(() => {
      if (appState.view === 'study' && appState.mode === 'grammar') {
        speakSpanish(spoken, storage.getPrefs().rate, { speedKey: 'normal' });
      }
    }, 320);
  }

  function navigateGrammar(delta) {
    stopSpeech(true);
    const nextIdx = appState.index + delta;
    if (nextIdx < 0) return;
    if (nextIdx >= appState.queue.length) {
      appState.sessionCompleted = true;
      renderStudyScreen();
      return;
    }
    appState.index = nextIdx;
    appState.grammarAnswered = false;
    appState.grammarSelectedOption = null;
    renderStudyScreen();
  }

  /* -------------------- Ayarlar Modalı -------------------- */
  function syncSettingsUI() {
    const prefs = storage.getPrefs();
    document.querySelectorAll('#accent-group [data-value]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === prefs.accent);
    });
    document.querySelectorAll('#pause-group [data-value]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.value) === Number(prefs.autoPlayPauseMs));
    });
    document.querySelectorAll('#font-group [data-value]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === prefs.font);
    });
    document.querySelectorAll('#theme-group [data-value]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === prefs.theme);
    });
    if (el.sfxToggle) {
      el.sfxToggle.checked = Boolean(prefs.soundEffects);
    }
    updateVoiceStatusText();
    updateInstallUI();
  }

  function openSettings() {
    appState.resetConfirmArmed = false;
    if (el.resetProgressBtn) {
      el.resetProgressBtn.textContent = 'İlerlemeyi Sıfırla';
      el.resetProgressBtn.classList.remove('is-armed');
    }
    syncSettingsUI();
    el.settingsModal.hidden = false;
    el.settingsCloseBtn?.focus();
  }

  function closeSettings() {
    el.settingsModal.hidden = true;
  }

  function exportProgress() {
    const json = storage.exportJSON();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `esp-ilerleme-${window.EspStorageLib.getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('İlerleme JSON olarak dışa aktarıldı.');
  }

  function importProgressFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        storage.importJSON(String(reader.result || ''));
        appState.selectedStage = storage.getPrefs().selectedStage || 1;
        applyPreferences();
        if (appState.view === 'home') {
          renderHome();
        } else {
          renderStudyScreen();
        }
        showToast('İlerleme başarıyla içe aktarıldı!');
      } catch (err) {
        showToast(err.message || 'Dosya içe aktarılamadı.');
      }
    };
    reader.readAsText(file);
  }

  /* -------------------- PWA Kurulum (beforeinstallprompt) -------------------- */
  function isRunningStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallUI() {
    const canInstall = Boolean(appState.deferredInstallPrompt);
    const installed = isRunningStandalone();

    if (el.installBtn) {
      el.installBtn.hidden = !canInstall || installed;
    }
    if (el.settingsInstallBtn) {
      el.settingsInstallBtn.hidden = !canInstall || installed;
    }
    if (el.installHint) {
      if (installed) {
        el.installHint.textContent = 'Uygulama şu an kurulu (bağımsız pencere) modda çalışıyor.';
      } else if (canInstall) {
        el.installHint.textContent = 'Tek tıkla masaüstü veya mobil uygulama olarak kurabilirsin.';
      } else {
        el.installHint.textContent = 'Chrome adres çubuğundaki yükleme simgesinden veya menü → "Uygulamayı yükle" seçeneğinden kurabilirsin.';
      }
    }
  }

  async function triggerInstall() {
    const promptEvent = appState.deferredInstallPrompt;
    if (!promptEvent) return;
    promptEvent.prompt();
    try {
      const result = await promptEvent.userChoice;
      if (result.outcome === 'accepted') {
        showToast('Uygulama yükleniyor...');
      }
    } catch (_) {}
    appState.deferredInstallPrompt = null;
    updateInstallUI();
  }

  /* -------------------- Klavye Kısayolları -------------------- */
  function handleKeydown(e) {
    if (!el.settingsModal.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
      return;
    }

    if (appState.view !== 'study' || appState.sessionCompleted) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    const item = appState.queue[appState.index];
    if (!item) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      exitStudy();
      return;
    }

    if (appState.mode === 'phrase') {
      if (e.code === 'Space') {
        e.preventDefault();
        appState.phraseListenedCurrent = true;
        speakSpanish(item.es, storage.getPrefs().rate, { speedKey: 'normal' });
      } else if (e.key === 'Enter' || e.key.toLowerCase() === 't') {
        e.preventDefault();
        appState.revealed = !appState.revealed;
        renderPhraseCard(item);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        appState.phraseListenedCurrent = true;
        speakSpanish(item.es, storage.getPrefs().slowRate, { speedKey: 'slow' });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigatePhrase(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigatePhrase(-1);
      }
    } else if (appState.mode === 'word') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!appState.revealed) {
          appState.revealed = true;
          renderWordCard(item);
        } else {
          speakSpanish(item.es, storage.getPrefs().rate, { speedKey: 'normal' });
        }
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        speakSpanish(item.es, storage.getPrefs().rate, { speedKey: 'normal' });
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        speakSpanish(item.es, storage.getPrefs().slowRate, { speedKey: 'slow' });
      } else if (appState.revealed && e.key === '1') {
        e.preventDefault();
        handleWordRating('again');
      } else if (appState.revealed && e.key === '2') {
        e.preventDefault();
        handleWordRating('hard');
      } else if (appState.revealed && e.key === '3') {
        e.preventDefault();
        handleWordRating('good');
      } else if (e.key === 'ArrowRight' && !appState.revealed) {
        e.preventDefault();
        if (appState.index < appState.queue.length - 1) {
          appState.index += 1;
          renderStudyScreen();
        }
      } else if (e.key === 'ArrowLeft' && appState.index > 0) {
        e.preventDefault();
        appState.index -= 1;
        appState.revealed = false;
        renderStudyScreen();
      }
    } else if (appState.mode === 'grammar') {
      if (!appState.grammarAnswered && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (item.options && item.options[idx] !== undefined) {
          e.preventDefault();
          handleGrammarSelect(item.options[idx]);
        }
      } else if (e.key === 'ArrowRight' || (appState.grammarAnswered && (e.code === 'Space' || e.key === 'Enter'))) {
        e.preventDefault();
        navigateGrammar(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateGrammar(-1);
      }
    }
  }

  /* -------------------- Olay Bağlantıları -------------------- */
  function bindEvents() {
    el.themeToggleBtn.addEventListener('click', () => {
      const next = storage.getPrefs().theme === 'light' ? 'dark' : 'light';
      storage.setPref('theme', next);
      applyPreferences();
    });

    el.settingsBtn.addEventListener('click', openSettings);
    el.settingsCloseBtn.addEventListener('click', closeSettings);
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettings();
    });

    el.installBtn.addEventListener('click', triggerInstall);
    el.settingsInstallBtn.addEventListener('click', triggerInstall);

    el.stageSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stage]');
      if (!btn) return;
      const stage = Number(btn.dataset.stage);
      if (stage >= 1 && stage <= 6) {
        appState.selectedStage = stage;
        storage.setPref('selectedStage', stage);
        renderHome();
      }
    });

    el.modeCards.addEventListener('click', (e) => {
      const card = e.target.closest('[data-mode]');
      if (!card) return;
      startMode(card.dataset.mode);
    });

    el.studyBackBtn.addEventListener('click', exitStudy);

    el.accentGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-value]');
      if (!btn) return;
      storage.setPref('accent', btn.dataset.value);
      syncSettingsUI();
      if (appState.view === 'study' && appState.mode === 'phrase') {
        renderStudyScreen();
      }
    });

    el.testVoiceBtn.addEventListener('click', () => {
      speakSpanish('Hola, vamos a practicar español hoy.', storage.getPrefs().rate);
    });

    el.pauseGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-value]');
      if (!btn) return;
      storage.setPref('autoPlayPauseMs', Number(btn.dataset.value));
      syncSettingsUI();
    });

    el.fontGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-value]');
      if (!btn) return;
      storage.setPref('font', btn.dataset.value);
      applyPreferences();
    });

    el.themeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-value]');
      if (!btn) return;
      storage.setPref('theme', btn.dataset.value);
      applyPreferences();
    });

    el.sfxToggle.addEventListener('change', (e) => {
      storage.setPref('soundEffects', e.target.checked);
    });

    el.exportBtn.addEventListener('click', exportProgress);

    el.importInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        importProgressFile(file);
        e.target.value = '';
      }
    });

    el.resetProgressBtn.addEventListener('click', () => {
      if (!appState.resetConfirmArmed) {
        appState.resetConfirmArmed = true;
        el.resetProgressBtn.textContent = 'Emin misin? Tekrar tıkla';
        el.resetProgressBtn.classList.add('is-armed');
        return;
      }
      storage.resetProgress();
      appState.resetConfirmArmed = false;
      el.resetProgressBtn.textContent = 'İlerlemeyi Sıfırla';
      el.resetProgressBtn.classList.remove('is-armed');
      renderHome();
      showToast('İlerleme sıfırlandı.');
    });

    document.addEventListener('keydown', handleKeydown);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      appState.deferredInstallPrompt = e;
      updateInstallUI();
    });

    window.addEventListener('appinstalled', () => {
      appState.deferredInstallPrompt = null;
      updateInstallUI();
      showToast('ESP uygulaması cihazına kuruldu!');
    });

    if ('speechSynthesis' in window) {
      loadVoices();
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }
  }

  /* -------------------- Service Worker Kaydı -------------------- */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
        console.warn('[ESP SW] Kayıt hatası:', err);
      });
    });
  }

  /* -------------------- Başlatma -------------------- */
  async function init() {
    applyPreferences();
    bindEvents();
    registerServiceWorker();

    try {
      const response = await fetch('./data.json');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('Veri seti boş.');
      }
      appState.items = data;
      renderHome();
    } catch (err) {
      console.error('[ESP] Veri yükleme hatası:', err);
      el.modeCards.innerHTML = `
        <div class="error-box">
          <h3>Veri yüklenemedi</h3>
          <p><code>./data.json</code> dosyası okunamadı. Uygulamayı yerel bir HTTP sunucusu veya GitHub Pages üzerinden açtığından emin ol.</p>
        </div>
      `;
    }
  }

  init();
})();
