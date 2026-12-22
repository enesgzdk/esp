/**
 * ESP A1-A2 Storage Layer (storage.js)
 * ------------------------------------------------------------
 * LocalStorage tabanlı durum ve SRS (Aralıklı Tekrar) yöneticisi.
 * İleride Supabase gibi bir bulut veritabanına geçişi kolaylaştırmak için
 * temiz bir Adapter arayüzüyle soyutlanmıştır.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'esp_a1a2_state_v1';
  const SCHEMA_VERSION = 1;

  const DEFAULT_PREFS = {
    theme: 'dark',          // 'dark' | 'light'
    accent: 'es-ES',        // 'es-ES' | 'es-MX'
    rate: 1.0,              // Varsayılan normal okuma hızı (1.0)
    slowRate: 0.75,         // Yavaş okuma hızı (0.75)
    autoPlayPauseMs: 2600,  // Shadowing için cümle arası bekleme (ms)
    font: 'lexend',         // 'lexend' | 'atkinson'
    soundEffects: true,     // Gramer modunda anlık sesli geri bildirim
    selectedStage: 1        // 1..6
  };

  function getTodayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(dateKey, days) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return getTodayKey(dt);
  }

  function diffDays(fromKey, toKey) {
    if (!fromKey || !toKey) return Infinity;
    const [y1, m1, d1] = fromKey.split('-').map(Number);
    const [y2, m2, d2] = toKey.split('-').map(Number);
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    return Math.round((t2 - t1) / 86400000);
  }

  function createEmptyState() {
    return {
      version: SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      prefs: { ...DEFAULT_PREFS },
      streak: {
        current: 0,
        best: 0,
        lastActiveDate: null
      },
      /**
       * progress[itemId] = {
       *   status: 'new' | 'learning' | 'mastered',
       *   rating: 'again' | 'hard' | 'good' | 'correct' | 'wrong' | 'listened',
       *   reps: number,
       *   intervalDays: number,
       *   dueDate: 'YYYY-MM-DD',
       *   lastReviewedAt: ISOString
       * }
       */
      progress: {}
    };
  }

  /**
   * LocalStorageAdapter:
   * Gelecekte SupabaseAdapter({ client, userId }) ile değiştirilebilir.
   * Gerekli arayüz metotları: load(), save(state), clear()
   */
  class LocalStorageAdapter {
    constructor(key = STORAGE_KEY) {
      this.key = key;
    }

    load() {
      try {
        const raw = global.localStorage.getItem(this.key);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (err) {
        console.warn('[ESP Storage] Okuma hatası:', err);
        return null;
      }
    }

    save(state) {
      try {
        global.localStorage.setItem(this.key, JSON.stringify(state));
        return true;
      } catch (err) {
        console.warn('[ESP Storage] Yazma hatası:', err);
        return false;
      }
    }

    clear() {
      try {
        global.localStorage.removeItem(this.key);
      } catch (err) {
        console.warn('[ESP Storage] Silme hatası:', err);
      }
    }
  }

  class EspStorage {
    constructor(adapter = new LocalStorageAdapter()) {
      this.adapter = adapter;
      this.state = this._hydrate(this.adapter.load());
      this._listeners = new Set();
    }

    _hydrate(raw) {
      const base = createEmptyState();
      if (!raw || typeof raw !== 'object') return base;

      return {
        version: SCHEMA_VERSION,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
        prefs: {
          ...DEFAULT_PREFS,
          ...(raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {})
        },
        streak: {
          current: Number(raw.streak?.current) || 0,
          best: Number(raw.streak?.best) || 0,
          lastActiveDate: typeof raw.streak?.lastActiveDate === 'string' ? raw.streak.lastActiveDate : null
        },
        progress: raw.progress && typeof raw.progress === 'object' ? { ...raw.progress } : {}
      };
    }

    _commit() {
      this.state.updatedAt = new Date().toISOString();
      this.adapter.save(this.state);
      this._listeners.forEach((fn) => {
        try {
          fn(this.state);
        } catch (err) {
          console.error('[ESP Storage] Listener hatası:', err);
        }
      });
    }

    subscribe(fn) {
      this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    getPrefs() {
      return { ...this.state.prefs };
    }

    setPref(key, value) {
      if (!(key in DEFAULT_PREFS)) return;
      this.state.prefs[key] = value;
      this._commit();
    }

    /**
     * Güncel günlük seriyi hesaplar (dün veya bugün aktif değilse 0 döner).
     */
    getStreak() {
      const today = getTodayKey();
      const { current, best, lastActiveDate } = this.state.streak;
      if (!lastActiveDate) {
        return { current: 0, best, lastActiveDate: null, activeToday: false };
      }
      const gap = diffDays(lastActiveDate, today);
      if (gap === 0) {
        return { current, best, lastActiveDate, activeToday: true };
      }
      if (gap === 1) {
        return { current, best, lastActiveDate, activeToday: false };
      }
      return { current: 0, best, lastActiveDate, activeToday: false };
    }

    _touchStreak() {
      const today = getTodayKey();
      const last = this.state.streak.lastActiveDate;
      if (last === today) return;

      const gap = diffDays(last, today);
      if (gap === 1) {
        this.state.streak.current += 1;
      } else {
        this.state.streak.current = 1;
      }
      if (this.state.streak.current > this.state.streak.best) {
        this.state.streak.best = this.state.streak.current;
      }
      this.state.streak.lastActiveDate = today;
    }

    getItemProgress(itemId) {
      return this.state.progress[itemId] || null;
    }

    isDue(itemId, today = getTodayKey()) {
      const entry = this.state.progress[itemId];
      if (!entry || !entry.dueDate) return true;
      return entry.dueDate <= today;
    }

    /**
     * Kelime modu SRS değerlendirmesi:
     * - 'again' (Bilmedim): aynı gün (0 gün)
     * - 'hard'  (Zorlandım): 1 gün sonra
     * - 'good'  (Biliyorum): ilk seferde 3 gün, sonraki tekrarlarda 4+ gün
     */
    recordWordSRS(itemId, rating) {
      const today = getTodayKey();
      const prev = this.state.progress[itemId] || { reps: 0, intervalDays: 0 };
      let intervalDays = 0;
      let reps = prev.reps || 0;
      let status = 'learning';

      if (rating === 'again') {
        intervalDays = 0;
        reps = 0;
        status = 'learning';
      } else if (rating === 'hard') {
        intervalDays = 1;
        reps = Math.max(1, reps);
        status = 'learning';
      } else if (rating === 'good') {
        reps += 1;
        intervalDays = reps === 1 ? 3 : 4;
        status = 'mastered';
      }

      this.state.progress[itemId] = {
        status,
        rating,
        reps,
        intervalDays,
        dueDate: addDays(today, intervalDays),
        lastReviewedAt: new Date().toISOString()
      };

      this._touchStreak();
      this._commit();
      return this.state.progress[itemId];
    }

    /**
     * Sesli / Kalıp modu pratiği kaydı.
     */
    recordPhrasePractice(itemId, mastered = true) {
      const today = getTodayKey();
      const prev = this.state.progress[itemId] || { reps: 0 };
      const reps = (prev.reps || 0) + 1;

      this.state.progress[itemId] = {
        status: mastered ? 'mastered' : 'learning',
        rating: mastered ? 'listened' : 'again',
        reps,
        intervalDays: mastered ? 3 : 0,
        dueDate: addDays(today, mastered ? 3 : 0),
        lastReviewedAt: new Date().toISOString()
      };

      this._touchStreak();
      this._commit();
      return this.state.progress[itemId];
    }

    /**
     * Mini Gramer modu cevap kaydı.
     */
    recordGrammarResult(itemId, isCorrect) {
      const today = getTodayKey();
      const prev = this.state.progress[itemId] || { reps: 0 };
      const reps = isCorrect ? (prev.reps || 0) + 1 : 0;

      this.state.progress[itemId] = {
        status: isCorrect ? 'mastered' : 'learning',
        rating: isCorrect ? 'correct' : 'wrong',
        reps,
        intervalDays: isCorrect ? 4 : 0,
        dueDate: addDays(today, isCorrect ? 4 : 0),
        lastReviewedAt: new Date().toISOString()
      };

      this._touchStreak();
      this._commit();
      return this.state.progress[itemId];
    }

    /**
     * Genel ve aşama bazlı ilerleme istatistiklerini hesaplar.
     */
    getStats(items, stageFilter = null) {
      const today = getTodayKey();
      const list = stageFilter ? items.filter((it) => it.stage === stageFilter) : items;
      let mastered = 0;
      let learning = 0;
      let dueWords = 0;

      const byType = {
        phrase: { total: 0, mastered: 0, due: 0 },
        word: { total: 0, mastered: 0, due: 0 },
        grammar: { total: 0, mastered: 0, due: 0 }
      };

      for (const item of list) {
        const bucket = byType[item.type];
        if (bucket) bucket.total += 1;

        const entry = this.state.progress[item.id];
        if (entry?.status === 'mastered') {
          mastered += 1;
          if (bucket) bucket.mastered += 1;
        } else if (entry?.status === 'learning') {
          learning += 1;
        }

        if (!entry || !entry.dueDate || entry.dueDate <= today) {
          if (bucket) bucket.due += 1;
          if (item.type === 'word') dueWords += 1;
        }
      }

      const total = list.length;
      const percent = total ? Math.round((mastered / total) * 100) : 0;

      return {
        total,
        mastered,
        learning,
        dueWords,
        percent,
        byType
      };
    }

    exportJSON() {
      return JSON.stringify(
        {
          app: 'esp-a1-a2',
          exportedAt: new Date().toISOString(),
          ...this.state
        },
        null,
        2
      );
    }

    importJSON(jsonText) {
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (err) {
        throw new Error('Geçersiz JSON dosyası.');
      }

      if (!parsed || typeof parsed !== 'object' || typeof parsed.progress !== 'object') {
        throw new Error('Bu dosya geçerli bir ESP ilerleme yedeği değil.');
      }

      this.state = this._hydrate(parsed);
      this._commit();
      return this.state;
    }

    resetProgress() {
      const savedPrefs = { ...this.state.prefs };
      this.state = createEmptyState();
      this.state.prefs = savedPrefs;
      this._commit();
    }
  }

  global.EspStorageLib = {
    LocalStorageAdapter,
    EspStorage,
    DEFAULT_PREFS,
    getTodayKey
  };
})(window);
