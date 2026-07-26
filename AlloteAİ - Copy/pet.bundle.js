/* =========================================================
   ALLOTE AI — PET.HTML üçün yığcam bundle
   ---------------------------------------------------------
   Bu fayl yalnız pet.html səhifəsi üçündür. Əsas app.bundle.js
   ilə eyni modullardan (auth/sound/notifications/market/pet)
   ibarətdir ki, Alloteium balansı, hesab (login) namespace-i və
   tema kimi bütün yaddaş açarları index.html ilə TAM eyni qalsın.
   ========================================================= */

/* ===== auth.js ===== */
/* =========================================================
   ALLOTE AI — HESAB SİSTEMİ (local, brauzer-daxili)
   Qeyd: Bu server-əsaslı deyil — bu CİHAZ/brauzerdə profilləri
   ayırır ki, tema/yaddaş/söhbətlər hesaba bağlı qalıb silinməsin.
   Fərqli cihaz və ya brauzerdə eyni hesabı görməzsən (cloud sync yoxdur).
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_ACCOUNTS = "allote_accounts_v1";
  const STORAGE_SESSION  = "allote_session_v1";

  /* ---------------- CRYPTO HELPERS ---------------- */
  async function sha256(str) {
    const enc = new TextEncoder().encode(str);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function randomSalt() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  /* ---------------- STORAGE ---------------- */
  function loadAccounts() {
    try { return JSON.parse(localStorage.getItem(STORAGE_ACCOUNTS) || "{}"); } catch (_) { return {}; }
  }
  function saveAccounts(a) {
    try { localStorage.setItem(STORAGE_ACCOUNTS, JSON.stringify(a)); } catch (_) {}
  }
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(STORAGE_SESSION) || "null"); } catch (_) { return null; }
  }
  function saveSession(username) {
    try { localStorage.setItem(STORAGE_SESSION, JSON.stringify(username)); } catch (_) {}
  }

  function currentUsername() { return loadSession(); }
  function namespace() {
    const u = currentUsername();
    return u ? `acc_${u}__` : "";
  }
  function isLoggedIn() { return !!currentUsername(); }

  /* ---------------- ACTIONS ---------------- */
  async function register(username, password) {
    username = (username || "").trim().toLowerCase();
    if (username.length < 3) return { ok: false, error: "İstifadəçi adı ən azı 3 simvol olmalıdır." };
    if (!/^[a-z0-9_.]+$/.test(username)) return { ok: false, error: "Yalnız hərf, rəqəm, _ və . istifadə et." };
    if ((password || "").length < 4) return { ok: false, error: "Şifrə ən azı 4 simvol olmalıdır." };

    const accounts = loadAccounts();
    if (accounts[username]) return { ok: false, error: "Bu istifadəçi adı artıq mövcuddur." };

    const salt = randomSalt();
    const hash = await sha256(password + salt);
    accounts[username] = { hash, salt, createdAt: Date.now() };
    saveAccounts(accounts);
    saveSession(username);
    return { ok: true };
  }

  async function login(username, password) {
    username = (username || "").trim().toLowerCase();
    const accounts = loadAccounts();
    const acc = accounts[username];
    if (!acc) return { ok: false, error: "Belə istifadəçi tapılmadı." };
    const hash = await sha256(password + acc.salt);
    if (hash !== acc.hash) return { ok: false, error: "Şifrə yanlışdır." };
    saveSession(username);
    return { ok: true };
  }

  function logout() {
    saveSession(null);
  }

  function deleteCurrentAccount() {
    const u = currentUsername();
    if (!u) return;
    const accounts = loadAccounts();
    delete accounts[u];
    saveAccounts(accounts);
    // hesabın öz məlumatlarını da (söhbət/tema/yaddaş) təmizlə
    const prefix = `acc_${u}__`;
    Object.keys(localStorage)
      .filter(k => k.startsWith(prefix))
      .forEach(k => localStorage.removeItem(k));
    logout();
  }

  /* ================================================================
     UI
     ================================================================ */
  let mode = "login"; // login | register

  function renderAccountBar() {
    const el = document.getElementById("sidebarAccount");
    if (!el) return;
    const user = currentUsername();
    if (user) {
      el.innerHTML = `
        <div class="acct-bar">
          <div class="acct-bar__avatar">${escapeHtml(user[0].toUpperCase())}</div>
          <div class="acct-bar__info">
            <span class="acct-bar__name">${escapeHtml(user)}</span>
            <span class="acct-bar__tag">Hesaba bağlı</span>
          </div>
          <button class="acct-bar__btn" id="acctLogoutBtn" title="Çıxış">
            <svg viewBox="0 0 24 24" fill="none"><path d="M9 6V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2v-1M15 12H3m0 0 3.5-3.5M3 12l3.5 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      `;
      document.getElementById("acctLogoutBtn").addEventListener("click", () => {
        if (confirm("Hesabdan çıxmaq istəyirsən? Tema/yaddaş/söhbətlər hesabında saxlanılacaq.")) {
          logout();
          location.reload();
        }
      });
    } else {
      el.innerHTML = `
        <button class="acct-bar acct-bar--guest" id="acctLoginBtn">
          <div class="acct-bar__avatar acct-bar__avatar--ghost">
            <svg viewBox="0 0 24 24" fill="none"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          </div>
          <div class="acct-bar__info">
            <span class="acct-bar__name">Qonaq</span>
            <span class="acct-bar__tag">Hesab yarat / Giriş et</span>
          </div>
        </button>
      `;
      document.getElementById("acctLoginBtn").addEventListener("click", openAuthModal);
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function setMode(newMode) {
    mode = newMode;
    const tabLogin = document.getElementById("authTabLogin");
    const tabRegister = document.getElementById("authTabRegister");
    const submitBtn = document.getElementById("authSubmitBtn");
    const errorEl = document.getElementById("authError");
    errorEl.textContent = "";
    tabLogin.classList.toggle("is-active", mode === "login");
    tabRegister.classList.toggle("is-active", mode === "register");
    submitBtn.textContent = mode === "login" ? "Daxil ol" : "Hesab yarat";
  }

  function openAuthModal() {
    const overlay = document.getElementById("authOverlay");
    if (!overlay) return;
    document.getElementById("authError").textContent = "";
    document.getElementById("authUsername").value = "";
    document.getElementById("authPassword").value = "";
    setMode("login");
    overlay.classList.add("is-open");
    setTimeout(() => document.getElementById("authUsername").focus(), 150);
  }
  function closeAuthModal() {
    const overlay = document.getElementById("authOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  function bindUI() {
    const overlay = document.getElementById("authOverlay");
    if (!overlay) return;

    document.getElementById("closeAuth").addEventListener("click", closeAuthModal);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeAuthModal(); });
    document.getElementById("authTabLogin").addEventListener("click", () => setMode("login"));
    document.getElementById("authTabRegister").addEventListener("click", () => setMode("register"));
    document.getElementById("authGuestBtn").addEventListener("click", closeAuthModal);

    const form = document.getElementById("authForm");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("authUsername").value;
      const password = document.getElementById("authPassword").value;
      const errorEl = document.getElementById("authError");
      const submitBtn = document.getElementById("authSubmitBtn");
      errorEl.textContent = "";
      submitBtn.disabled = true;
      const result = mode === "login" ? await login(username, password) : await register(username, password);
      submitBtn.disabled = false;
      if (result.ok) {
        location.reload();
      } else {
        errorEl.textContent = result.error;
      }
    });

    const memoryBtnAcct = document.getElementById("acctOpenFromMemory");
    if (memoryBtnAcct) memoryBtnAcct.addEventListener("click", openAuthModal);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAuthModal();
  });

  function init() {
    // pet.html-də Hesab modalı yoxdur — hesab yoxdursa Qonaq kimi istifadəyə
    // icazə vermək əvəzinə birbaşa hesab yaratma/giriş səhifəsinə yönləndir.
    if (!isLoggedIn()) {
      window.location.replace("index.html");
      return;
    }
    renderAccountBar();
    bindUI();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AllotteAuth = {
    namespace,
    currentUsername,
    isLoggedIn,
    openAuthModal,
    logout,
    deleteCurrentAccount,
  };
})();

/* ===== sound.js ===== */
/* =========================================================
   ALLOTE AI — SƏS EFFEKTLƏRİ (music/ qovluğu)
   ---------------------------------------------------------
   Fayl adlarına uyğun olaraq hər səs müəyyən hadisəyə bağlanıb:
     - İstifadəçi mesaj göndərir.mp3   → istifadəçi mesaj göndərəndə
     - Mesaj qəbul olunur.mp3          → Allote-dan cavab gələndə
     - Yapay zeka Loading.mp3          → cavab gözlənilərkən (dövr edir)
     - Uğurlu əməliyyat.mp3            → uğurlu əməliyyat (şəkil/kod
                                          hazır olanda, alış/promokod
                                          uğurlu olanda)
     - Bir şey səf olduğda (Erorr).mp3 → hər hansı xəta baş verəndə
     - Bildirim_sesi.mp3               → bildiriş çubuğuna yeni bildiriş
                                          gələndə (bax: notifications.js)
     - Button_tıklama.mp3              → istənilən düymə klikləndə.
                                          "click" səsi HƏMİŞƏ ən aşağı
                                          prioritetlidir: əgər klikin
                                          nəticəsində eyni anda başqa
                                          (vəzifəli) bir səs də çalınmalı
                                          olsa — məs. Göndər düyməsi həm
                                          klik, həm "istifadəçi göndərdi"
                                          səsini tələb edirsə — yalnız
                                          vəzifəli səs dərhal çalınır,
                                          klik səsi 2 saniyə sonraya
                                          təxirə salınır (çakışma olmasın
                                          deyə). Əksinə, klik səsi artıq
                                          çalınırkən vəzifəli səs tələb
                                          olunsa, klik səsi dərhal kəsilir,
                                          vəzifəli səs çalınır və klik
                                          səsi 2 saniyə sonra yenidən
                                          eşidilir.
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_MUTE = "allote_sound_muted";
  const CLICK_KEY = "click";
  const CLICK_REPLAY_DELAY_MS = 2000;

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  const FILES = {
    userSend: "music/İstifadəçi mesaj göndərir.mp3",
    received: "music/Mesaj qəbul olunur.mp3",
    success:  "music/Uğurlu əməliyyat.mp3",
    loading:  "music/Yapay zeka Loading.mp3",
    error:    "music/Bir şey səf olduğda (Erorr).mp3",
    notify:   "music/Bildirim_sesi.mp3",
    click:    "music/Button_tıklama.mp3",
  };

  const cache = {};

  function getBaseAudio(key) {
    const path = FILES[key];
    if (!path) return null;
    if (!cache[key]) {
      try {
        const a = new Audio(encodeURI(path));
        a.preload = "auto";
        cache[key] = a;
      } catch (_) {
        return null;
      }
    }
    return cache[key];
  }

  function isMuted() {
    try { return localStorage.getItem(nsKey(STORAGE_MUTE)) === "1"; } catch (_) { return false; }
  }

  function setMuted(muted) {
    try { localStorage.setItem(nsKey(STORAGE_MUTE), muted ? "1" : "0"); } catch (_) {}
    if (muted) {
      stopLoading();
      stopAllClickNodes();
      if (clickReplayTimer) { clearTimeout(clickReplayTimer); clickReplayTimer = null; }
    }
    document.dispatchEvent(new CustomEvent("allote:sound-mute-changed", { detail: { muted } }));
  }

  let loadingNode = null;

  // "Vəzifəli" (duty) səslər — click xaricindəki hər şey. Hazırda çalınmaqda olan
  // vəzifəli node-ları izləyirik ki, klik səsi ilə toqquşma olub-olmadığını bilək.
  const dutyActiveNodes = new Set();
  // Hazırda çalınmaqda olan klik səsi node-ları — vəzifəli səs gələndə bunları kəsirik.
  const clickActiveNodes = new Set();
  let clickReplayTimer = null;

  function isDutyActive() {
    return dutyActiveNodes.size > 0 || !!loadingNode;
  }

  function stopAllClickNodes() {
    clickActiveNodes.forEach((n) => {
      try { n.pause(); n.currentTime = 0; } catch (_) {}
    });
    clickActiveNodes.clear();
  }

  // Klik səsi toqquşma səbəbiylə çala bilmədisə — 2 saniyə sonra yenidən cəhd edir.
  function scheduleClickReplay() {
    if (clickReplayTimer) return; // artıq növbədədir
    clickReplayTimer = setTimeout(() => {
      clickReplayTimer = null;
      playClick(0.5);
    }, CLICK_REPLAY_DELAY_MS);
  }

  function playClick(volume) {
    if (isMuted()) return null;
    const base = getBaseAudio(CLICK_KEY);
    if (!base) return null;
    if (isDutyActive()) {
      scheduleClickReplay();
      return null;
    }
    let node;
    try { node = base.cloneNode(true); } catch (_) { node = base; }
    node.loop = false;
    node.volume = volume;
    try { node.currentTime = 0; } catch (_) {}
    const p = node.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
    clickActiveNodes.add(node);
    node.addEventListener("ended", () => clickActiveNodes.delete(node), { once: true });
    return node;
  }

  // key: FILES obyektindəki açar. loop=true olanda (loading səsi) sonra stopLoading()
  // ilə saxlanmalıdır. loop=false olanda səs klonlanır ki, üst-üstə düşən mesajlarda
  // əvvəlki səs kəsilmədən yenisi çala bilsin.
  function play(key, { loop = false, volume = 0.55 } = {}) {
    if (isMuted()) return null;
    if (key === CLICK_KEY) return playClick(volume);

    // Vəzifəli səs həmişə üstünlük təşkil edir — çalınan klik səsi varsa kəsirik
    // və klik səsini 2 saniyə sonraya təxirə salırıq ki, çakışma olmasın.
    if (clickActiveNodes.size > 0) {
      stopAllClickNodes();
      scheduleClickReplay();
    }

    const base = getBaseAudio(key);
    if (!base) return null;

    let node = base;
    if (!loop) {
      try { node = base.cloneNode(true); } catch (_) { node = base; }
    } else {
      stopLoading();
    }

    node.loop = loop;
    node.volume = volume;
    try { node.currentTime = 0; } catch (_) {}
    const p = node.play();
    if (p && typeof p.catch === "function") p.catch(() => {});

    if (loop) {
      loadingNode = node;
    } else {
      dutyActiveNodes.add(node);
      node.addEventListener("ended", () => dutyActiveNodes.delete(node), { once: true });
    }
    return node;
  }

  function stopLoading() {
    if (loadingNode) {
      try { loadingNode.pause(); loadingNode.currentTime = 0; } catch (_) {}
      loadingNode = null;
    }
  }

  function stop(node) {
    if (!node) return;
    try { node.pause(); node.currentTime = 0; } catch (_) {}
  }

  /* ================================================================
     HƏR DÜYMƏ KLİKİNDƏ SƏS — qlobal, delegasiya edilmiş dinləyici
     ---------------------------------------------------------------
     Tətbiqdəki demək olar bütün interaktiv elementlər <button> (və ya
     [role=button]/submit) olduğu üçün tək bir document-səviyyəli
     dinləyici kifayətdir — hər düymədə əl ilə bağlamağa ehtiyac yoxdur.
     Yalnız HƏQİQİ (istifadəçi) kliklərini sayırıq (e.isTrusted) ki,
     kodun öz daxilində .click() ilə edilən proqramlı "sintetik"
     klikləri (məs. mobil Ayarlar > Alətlər düymələri) təkrar səs
     yaratmasın.
     ================================================================ */
  function bindGlobalClickSound() {
    document.addEventListener("click", (e) => {
      if (!e.isTrusted) return;
      const target = e.target.closest('button, [role="button"], input[type="submit"], input[type="button"]');
      if (!target || target.disabled) return;
      play(CLICK_KEY);
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindGlobalClickSound);
  } else {
    bindGlobalClickSound();
  }

  /* ================================================================
     BƏXT ÇARXI — FIRLANMA SƏSİ
     Bunun üçün ayrıca mp3 faylı yoxdur, ona görə Web Audio API ilə
     "tık-tık" (mexaniki çarx) səsi canlı sintez olunur: əvvəldə tez-tez,
     çarx yavaşladıqca get-gedə seyrək. play(key) sistemi ilə uzlaşan,
     müstəqil bir funksiya kimi işləyir və mute vəziyyətinə hörmət edir.
     Qaytarılan funksiya çağırılanda səs dərhal dayandırılır.
     ================================================================ */
  function playWheelSpin(durationMs = 4500) {
    if (isMuted()) return () => {};
    let ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return () => {};
      ctx = new Ctx();
    } catch (_) { return () => {}; }

    let stopped = false;
    const totalSec = durationMs / 1000;
    let elapsedSec = 0;
    let timerId = null;

    function tick(vol) {
      if (stopped || ctx.state === "closed") return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = 1250 + Math.random() * 220;
        const t = ctx.currentTime;
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.05);
      } catch (_) {}
    }

    function scheduleNext() {
      if (stopped || elapsedSec >= totalSec) { closeCtx(); return; }
      const progress = elapsedSec / totalSec; // 0 → 1 (çarxın yolu)
      // interval get-gedə böyüyür = tık-lar seyrəkləşir (real çarx kimi yavaşlama)
      const interval = 0.045 + Math.pow(progress, 2.3) * 0.3;
      tick(0.16 * (1 - progress * 0.55));
      elapsedSec += interval;
      timerId = setTimeout(scheduleNext, interval * 1000);
    }

    function closeCtx() {
      if (timerId) { clearTimeout(timerId); timerId = null; }
      try { if (ctx.state !== "closed") ctx.close(); } catch (_) {}
    }

    scheduleNext();
    return () => { stopped = true; closeCtx(); };
  }

  window.AllotteSound = {
    play,
    stop,
    stopLoading,
    playWheelSpin,
    isMuted,
    setMuted,
    toggle() {
      const next = !isMuted();
      setMuted(next);
      return next;
    },
  };
})();

/* ===== notifications.js ===== */
/* =========================================================
   ALLOTE AI — BİLDİRİŞ ÇUBUĞU MODULU
   ---------------------------------------------------------
   Navbardakı zəng ikonu: yeni bildiriş gələndə üst-sağ küncdə
   ədəd (badge) göstərir və zəng hər 1-2 saniyədə bir yırğalanır
   (oxunmamış bildiriş qaldığı müddətcə). Klikləyəndə açılan
   panel bütün bildirişləri (və vaxtını) göstərir, açılanda
   avtomatik "oxunmuş" sayılır.

   Digər modullar (market.js / pet.js / plans.js) bu API-ni
   çağırır:
     window.AllotteNotify.notifyAlloteium(amount, source)
     window.AllotteNotify.push(message)   // ümumi bildiriş
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "allote_notifications_v1";
  const MAX_ITEMS = 60;
  const WIGGLE_INTERVAL_MS = 1600;

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  /* ---------------- STORAGE ---------------- */
  function loadItems() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_KEY));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }
  function saveItems(items) {
    try { localStorage.setItem(nsKey(STORAGE_KEY), JSON.stringify(items.slice(0, MAX_ITEMS))); } catch (_) {}
  }
  function unreadCount() {
    return loadItems().filter(it => !it.read).length;
  }

  /* ---------------- ADD / READ ---------------- */
  function addItem(message) {
    const items = loadItems();
    items.unshift({ id: `n${Date.now()}${Math.floor(Math.random() * 1000)}`, message, ts: Date.now(), read: false });
    saveItems(items);
    renderBadge();
    renderList();
    triggerWiggle();
    startWiggleLoop();
  }

  function markAllRead() {
    const items = loadItems();
    let changed = false;
    items.forEach(it => { if (!it.read) { it.read = true; changed = true; } });
    if (changed) saveItems(items);
    renderBadge();
    renderList();
    stopWiggleLoop();
  }

  function clearAll() {
    saveItems([]);
    renderBadge();
    renderList();
    stopWiggleLoop();
  }

  /* ---------------- PUBLIC: ALLOTEIUM MƏLUMATLANDIRMASI ---------------- */
  const SOURCE_TEXT = {
    pet: (n) => `🐾 Pet-dən <strong>+${n} Alloteium</strong> qazandın!`,
    wheel: (n) => `🎡 Bəxt Çarxından <strong>+${n} Alloteium</strong> qazandın!`,
    daily: (n) => `🎁 Gündəlik hədiyyədən <strong>+${n} Alloteium</strong> qazandın!`,
    general: (n) => `◈ <strong>+${n} Alloteium</strong> qazandın!`,
  };

  function notifyAlloteium(amount, source) {
    const n = Math.round(amount);
    if (!n || n <= 0) return;
    const build = SOURCE_TEXT[source] || SOURCE_TEXT.general;
    addItem(build(n));
    try { if (window.AllotteSound) window.AllotteSound.play("notify"); } catch (_) {}
  }

  function push(message) {
    if (!message) return;
    addItem(String(message));
  }

  /* ---------------- ZƏNG YIRĞALANMASI ---------------- */
  let wiggleTimer = null;
  function triggerWiggle() {
    const btn = document.getElementById("notifBellBtn");
    if (!btn) return;
    btn.classList.remove("is-shaking");
    void btn.offsetWidth; // reflow — animasiyanı yenidən başlat
    btn.classList.add("is-shaking");
  }
  function startWiggleLoop() {
    if (wiggleTimer) return;
    if (unreadCount() <= 0) return;
    wiggleTimer = setInterval(() => {
      if (unreadCount() <= 0) { stopWiggleLoop(); return; }
      triggerWiggle();
    }, WIGGLE_INTERVAL_MS);
  }
  function stopWiggleLoop() {
    if (wiggleTimer) { clearInterval(wiggleTimer); wiggleTimer = null; }
    const btn = document.getElementById("notifBellBtn");
    if (btn) btn.classList.remove("is-shaking");
  }

  /* ---------------- UI ---------------- */
  function relTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 5) return "indicə";
    if (diffSec < 60) return `${diffSec} saniyə əvvəl`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} dəq əvvəl`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} saat əvvəl`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay} gün əvvəl`;
    return new Date(ts).toLocaleDateString("az-AZ");
  }

  function renderBadge() {
    const badge = document.getElementById("notifBellBadge");
    if (!badge) return;
    const n = unreadCount();
    if (n > 0) {
      badge.style.display = "";
      badge.textContent = n > 99 ? "99+" : String(n);
    } else {
      badge.style.display = "none";
    }
  }

  function renderList() {
    const listEl = document.getElementById("notifList");
    const emptyEl = document.getElementById("notifEmpty");
    if (!listEl) return;
    const items = loadItems();
    if (!items.length) {
      listEl.innerHTML = "";
      if (emptyEl) emptyEl.style.display = "";
      return;
    }
    if (emptyEl) emptyEl.style.display = "none";
    // qeyd: message dəyərləri özümüzün daxili şablonlarımızdır (istifadəçi mətni deyil),
    // ona görə birbaşa innerHTML-ə yerləşdirilir; vaxt hissəsi escape olunur.
    listEl.innerHTML = items.map(it => `
      <div class="notif-item ${it.read ? "" : "notif-item--unread"}">
        <div class="notif-item__msg">${it.message}</div>
        <div class="notif-item__time">${escapeHtml(relTime(it.ts))}</div>
      </div>
    `).join("");
  }

  /* ---------------- PANEL AÇ/BAĞLA ---------------- */
  function openPanel() {
    const wrap = document.getElementById("notifWrap");
    if (!wrap) return;
    renderList();
    wrap.classList.add("is-open");
    markAllRead();
  }
  function closePanel() {
    const wrap = document.getElementById("notifWrap");
    if (wrap) wrap.classList.remove("is-open");
  }
  function togglePanel() {
    const wrap = document.getElementById("notifWrap");
    if (!wrap) return;
    if (wrap.classList.contains("is-open")) closePanel();
    else openPanel();
  }

  function bindUI() {
    const bellBtn = document.getElementById("notifBellBtn");
    const wrap = document.getElementById("notifWrap");
    const clearBtn = document.getElementById("notifClearAll");
    if (!bellBtn || !wrap) return;

    bellBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePanel();
    });
    if (clearBtn) {
      clearBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        clearAll();
      });
    }
    document.addEventListener("click", (e) => {
      if (wrap.classList.contains("is-open") && !wrap.contains(e.target)) closePanel();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePanel();
    });

    renderBadge();
    renderList();
    if (unreadCount() > 0) startWiggleLoop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }

  window.AllotteNotify = {
    push,
    notifyAlloteium,
    clearAll,
  };
})();

/* ===== market.js ===== */
/* =========================================================
   ALLOTE AI — MARKET + ALLOTEIUM MODULU
   ---------------------------------------------------------
   Alloteium — Allote AI-nin özəl virtual valyutasıdır (özünə
   xas SVG ikonu ilə). İstifadəçi gündəlik hədiyyə ilə Alloteium
   qazanır və market-də bu valyuta qarşılığında paketlər ala bilər.
   Paketlər alınanda plans.js-in idarə etdiyi rejim (Rosh/BVERO/
   Limitsiz) müvəqqəti olaraq aktivləşir — Bəxt Çarxına alternativ
   bir yoldur.
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_BALANCE = "allote_alloteium_balance_v1";
  const STORAGE_DAILY = "allote_alloteium_daily_v1";
  const STORAGE_PLAN_STATE = "allote_plan_state_v1"; // plans.js ilə EYNİ açar

  const STARTER_BALANCE = 250;
  const DAILY_MIN = 30;
  const DAILY_MAX = 80;

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }
  function todayStr() { return new Date().toISOString().slice(0, 10); }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  /* ================================================================
     ALLOTEIUM ÖZƏL İKONU (SVG, xarici şəkil deyil — tamamilə unikal)
     Altıbucaqlı "token" forması + ortada stilizə olunmuş "A" işığı.
     ================================================================ */
  let iconSeq = 0;
  function alloteiumIcon(size = 22) {
    iconSeq++;
    const gid = `alloteiumGrad${iconSeq}`;
    return `
      <svg viewBox="0 0 48 48" width="${size}" height="${size}" class="alloteium-coin" aria-hidden="true">
        <defs>
          <linearGradient id="${gid}" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#ff8a3d"/>
            <stop offset="1" stop-color="#12c26a"/>
          </linearGradient>
        </defs>
        <path d="M24 2.5 43.5 13v22L24 45.5 4.5 35V13Z" fill="url(#${gid})" stroke="rgba(255,255,255,.4)" stroke-width="1.3"/>
        <path d="M24 8.7 38.4 17v14L24 39.3 9.6 31V17Z" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1"/>
        <path d="M24 13.5 32.4 31.5H26.7L24.7 26.6H23.3L21.3 31.5H15.6Z" fill="#fff" opacity=".95"/>
      </svg>`;
  }

  /* ---------------- BALANCE ---------------- */
  function getBalance() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_BALANCE));
      if (raw === null) {
        setBalance(STARTER_BALANCE);
        return STARTER_BALANCE;
      }
      const n = parseInt(raw, 10);
      return Number.isFinite(n) ? n : 0;
    } catch (_) { return 0; }
  }
  function setBalance(n) {
    try { localStorage.setItem(nsKey(STORAGE_BALANCE), String(Math.max(0, Math.round(n)))); } catch (_) {}
  }
  // source: "pet" | "wheel" | "daily" | undefined (ümumi) — bildiriş mətnini
  // müəyyən etmək üçün notifications.js-ə ötürülür. Balans azalanda (mənfi n,
  // paket alışı kimi) bildiriş göndərilmir — yalnız qazanc zamanı.
  function addBalance(n, source) {
    setBalance(getBalance() + n);
    try { document.dispatchEvent(new CustomEvent("allote:alloteium-changed")); } catch (_) {}
    if (n > 0) {
      try {
        if (window.AllotteNotify && typeof window.AllotteNotify.notifyAlloteium === "function") {
          window.AllotteNotify.notifyAlloteium(n, source);
        }
      } catch (_) {}
    }
  }

  /* ---------------- GÜNDƏLİK HƏDİYYƏ ---------------- */
  function canClaimDaily() {
    try { return localStorage.getItem(nsKey(STORAGE_DAILY)) !== todayStr(); } catch (_) { return true; }
  }
  function claimDaily() {
    if (!canClaimDaily()) return { ok: false, amount: 0 };
    const amount = Math.floor(Math.random() * (DAILY_MAX - DAILY_MIN + 1)) + DAILY_MIN;
    addBalance(amount, "daily");
    try { localStorage.setItem(nsKey(STORAGE_DAILY), todayStr()); } catch (_) {}
    return { ok: true, amount };
  }

  /* ================================================================
     PAKETLƏR (Alloteium qarşılığında)
     ================================================================ */
  const MARKET_PACKAGES = [
    {
      id: "speed",
      name: "Sürət Paketi",
      subtitle: "Allote Rosh — 3 gün",
      desc: "Kod yazarkən Allote Rosh (PRO) rejimini 3 gün ərzində, gündə 5 istifadə hüququ ilə açır.",
      price: 350,
      grantTier: "rosh",
      days: 3,
      color: "#5b6df8",
    },
    {
      id: "power",
      name: "Güc Paketi",
      subtitle: "Allote BVERO — 2 gün",
      desc: "Ən güclü kod rejimi Allote BVERO-nu 2 gün ərzində, gündə 3 istifadə hüququ ilə aktivləşdirir.",
      price: 650,
      grantTier: "bvero",
      days: 2,
      color: "#12c2a6",
    },
    {
      id: "vip",
      name: "VIP Limitsiz Paket",
      subtitle: "Tam limitsiz — 1 gün",
      desc: "1 gün ərzində gündəlik limit olmadan, ən yüksək keyfiyyətli kod cavabları — tam limitsiz giriş.",
      price: 1000,
      grantTier: "unlimited",
      days: 1,
      color: "#ffb020",
    },
  ];

  /* ---------------- PLAN STATE-Ə YAZMAQ (plans.js ilə uzlaşan) ---------------- */
  function loadPlanState() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_PLAN_STATE));
      if (!raw) return { tier: "okush", expiresAt: null, usage: { date: todayStr(), count: 0 }, lastCode: null };
      return { tier: "okush", expiresAt: null, usage: { date: todayStr(), count: 0 }, lastCode: null, ...JSON.parse(raw) };
    } catch (_) { return { tier: "okush", expiresAt: null, usage: { date: todayStr(), count: 0 }, lastCode: null }; }
  }
  function savePlanState(state) {
    try { localStorage.setItem(nsKey(STORAGE_PLAN_STATE), JSON.stringify(state)); } catch (_) {}
  }
  function grantTier(tierId, days) {
    const state = loadPlanState();
    state.tier = tierId;
    state.expiresAt = Date.now() + days * 24 * 60 * 60 * 1000;
    state.usage = { date: todayStr(), count: 0 };
    savePlanState(state);
    if (window.AllottePlans && typeof window.AllottePlans.renderPlanBadge === "function") {
      window.AllottePlans.renderPlanBadge();
    }
  }
  function currentTierInfo() {
    const state = loadPlanState();
    const now = Date.now();
    if (state.tier !== "okush" && state.expiresAt && now > state.expiresAt) return { tier: "okush", expiresAt: null };
    return { tier: state.tier, expiresAt: state.expiresAt };
  }

  function buyPackage(id) {
    const pkg = MARKET_PACKAGES.find(p => p.id === id);
    if (!pkg) return { ok: false, error: "Paket tapılmadı." };
    const bal = getBalance();
    if (bal < pkg.price) {
      return { ok: false, error: `Kifayət qədər Alloteium yoxdur (${pkg.price - bal} çatmır).` };
    }
    setBalance(bal - pkg.price);
    grantTier(pkg.grantTier, pkg.days);
    return { ok: true, pkg };
  }

  /* ================================================================
     UI
     ================================================================ */
  function fmt(n) { return n.toLocaleString("az-AZ"); }

  function renderBadge() {
    const iconWrap = document.getElementById("alloteiumBadgeIcon");
    const textEl = document.getElementById("alloteiumBadgeText");
    if (iconWrap) iconWrap.innerHTML = alloteiumIcon(18);
    if (textEl) textEl.textContent = fmt(getBalance());
  }

  function renderMarketBalance() {
    const iconWrap = document.getElementById("marketBalanceIcon");
    const textEl = document.getElementById("marketBalanceNum");
    const claimBtn = document.getElementById("marketDailyBtn");
    if (iconWrap) iconWrap.innerHTML = alloteiumIcon(30);
    if (textEl) textEl.textContent = fmt(getBalance());
    if (claimBtn) {
      const can = canClaimDaily();
      claimBtn.disabled = !can;
      claimBtn.textContent = can ? "🎁 Gündəlik hədiyyəni al" : "✅ Bu günkü hədiyyə alınıb";
    }
  }

  function renderMarketGrid() {
    const grid = document.getElementById("marketGrid");
    if (!grid) return;
    const active = currentTierInfo();
    grid.innerHTML = MARKET_PACKAGES.map(pkg => {
      const isActive = active.tier === pkg.grantTier && active.expiresAt && Date.now() < active.expiresAt;
      let statusHtml;
      if (isActive) {
        const hrsLeft = Math.max(1, Math.ceil((active.expiresAt - Date.now()) / 3600000));
        statusHtml = `<div class="market-status market-status--active">✅ Aktivdir — ~${hrsLeft} saat qalıb</div>`;
      } else {
        statusHtml = `<div class="market-status">Aktiv deyil</div>`;
      }
      return `
        <div class="market-card" style="--plan-color:${pkg.color}">
          <div class="market-card__top">
            <span class="market-card__name">${escapeHtml(pkg.name)}</span>
            <span class="market-card__badge">${escapeHtml(pkg.subtitle)}</span>
          </div>
          <p class="market-card__desc">${escapeHtml(pkg.desc)}</p>
          ${statusHtml}
          <button type="button" class="new-chat-btn market-buy-btn" data-buy="${pkg.id}">
            ${alloteiumIcon(16)}<span>${fmt(pkg.price)} — Al</span>
          </button>
        </div>`;
    }).join("");

    grid.querySelectorAll("[data-buy]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.buy;
        const pkg = MARKET_PACKAGES.find(p => p.id === id);
        if (!pkg) return;
        if (!confirm(`${pkg.name} paketini ${fmt(pkg.price)} Alloteium qarşılığında almaq istəyirsən?`)) return;
        const res = buyPackage(id);
        const msgEl = document.getElementById("marketMsg");
        if (!res.ok) {
          if (msgEl) { msgEl.textContent = res.error; msgEl.className = "promo-msg promo-msg--error"; }
          try { if (window.AllotteSound) window.AllotteSound.play("error"); } catch (_) {}
          return;
        }
        if (msgEl) { msgEl.textContent = `✅ ${pkg.name} aktivləşdi!`; msgEl.className = "promo-msg promo-msg--ok"; }
        try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
        renderMarketBalance();
        renderMarketGrid();
        renderBadge();
      });
    });
  }

  function openMarketModal() {
    const overlay = document.getElementById("marketOverlay");
    if (!overlay) return;
    const msgEl = document.getElementById("marketMsg");
    if (msgEl) { msgEl.textContent = ""; msgEl.className = "promo-msg"; }
    renderMarketBalance();
    renderMarketGrid();
    overlay.classList.add("is-open");
  }
  function closeMarketModal() {
    const overlay = document.getElementById("marketOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  function bindUI() {
    const sidebarBtn = document.getElementById("sidebarMarketBtn");
    const badgeBtn = document.getElementById("alloteiumBadgeBtn");
    const settingsBtn = document.getElementById("settingsToolMarket");
    const closeBtn = document.getElementById("closeMarket");
    const overlay = document.getElementById("marketOverlay");
    const dailyBtn = document.getElementById("marketDailyBtn");

    if (sidebarBtn) sidebarBtn.addEventListener("click", openMarketModal);
    if (badgeBtn) badgeBtn.addEventListener("click", openMarketModal);
    if (settingsBtn) settingsBtn.addEventListener("click", () => {
      const settingsOverlay = document.getElementById("settingsOverlay");
      if (settingsOverlay) settingsOverlay.classList.remove("is-open");
      openMarketModal();
    });
    if (closeBtn) closeBtn.addEventListener("click", closeMarketModal);
    if (overlay) overlay.addEventListener("click", (e) => { if (e.target === overlay) closeMarketModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMarketModal(); });

    if (dailyBtn) {
      dailyBtn.addEventListener("click", () => {
        const res = claimDaily();
        const msgEl = document.getElementById("marketMsg");
        if (res.ok) {
          if (msgEl) { msgEl.textContent = `🎉 +${res.amount} Alloteium qazandın!`; msgEl.className = "promo-msg promo-msg--ok"; }
          try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
        } else {
          if (msgEl) {
            msgEl.textContent = "Bu günkü hədiyyəni artıq almısan — sabah yenidən gəl.";
            msgEl.className = "promo-msg promo-msg--error";
          }
          try { if (window.AllotteSound) window.AllotteSound.play("error"); } catch (_) {}
        }
        renderMarketBalance();
        renderBadge();
      });
    }
  }

  function init() {
    bindUI();
    renderBadge();
    document.addEventListener("allote:alloteium-changed", () => {
      renderBadge();
      const overlay = document.getElementById("marketOverlay");
      if (overlay && overlay.classList.contains("is-open")) {
        renderMarketBalance();
        renderMarketGrid();
      }
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AllotteMarket = {
    getBalance,
    addBalance,
    claimDaily,
    buyPackage,
    MARKET_PACKAGES,
    openMarketModal,
    alloteiumIcon,
  };
})();

/* ===== pet.js ===== */
/* =========================================================
   ALLOTE AI — PET (EV HEYVANI) MODULU
   ---------------------------------------------------------
   Sidebar-dakı "Pet" düyməsi ilə açılan tam funksional virtual
   ev heyvanı sistemi:
     - Növ seçimi (Pişik / Köpək / Dovşan) + ad qoyma
     - Yaş sistemi: 0 → 25 (yaş artdıqca sonrakı yaşa keçmək
       tədricən çətinləşir)
     - Yemək / Yatmaq / Çimmək / Qısa oyun — hamısı animasiyalı
     - Hər qulluq üçün dəyişkən miqdarda Alloteium (min 7),
       yaş artanda isə xüsusi mükafat (min 45) + uğur səsi
     - Bütün proqres localStorage-da saxlanılır (səhifə/kompüter
       yenidən açılanda heç nə itmir)
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_PET = "allote_pet_v1";
  const MAX_AGE = 25;
  const ACTION_ANIM_MS = 2100;

  /* ================================================================
     SƏVİYYƏ (LEVEL) SİSTEMİ
     ---------------------------------------------------------
     Mövcud xp/age sahələrindən törəyir — ayrıca yaddaş sahəsi
     lazım deyil. Yaş 0→MAX_AGE aralığı LEVEL_COUNT bərabər zolağa
     bölünür. Hər səviyyə keçəndə 3D modelə material/geometriya
     səviyyəsində kiçik vizual fərq gəlir: bədən bir az böyüyür,
     gözlərə emissive parlaqlıq əlavə olunur və bədənin ətrafında
     xəfif "glow" halosu güclənir — hamısı canlı three.js material
     xassələri ilə, əlavə fayl/şəkil yüklənmədən.
     ================================================================ */
  const LEVEL_COUNT = 5;
  function levelFromAge(age) {
    const frac = clamp(age / MAX_AGE, 0, 1);
    return Math.min(LEVEL_COUNT, 1 + Math.floor(frac * LEVEL_COUNT));
  }

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }
  function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  /* ================================================================
     NÖVLƏR — hər növün öz rəngi, qulaq/quyruq forması var, amma
     hamısı eyni animasiya sinifləri ilə işləyir.
     ================================================================ */
  const SPECIES = {
    cat: { label: "Pişik", emoji: "🐱", c1: "#ffb26b", c2: "#ff8a3d", whiskers: true },
    dog: { label: "Köpək", emoji: "🐶", c1: "#d8b48a", c2: "#a9713a", whiskers: false },
    rabbit: { label: "Dovşan", emoji: "🐰", c1: "#f3e6ff", c2: "#cfa6f2", whiskers: true },
  };

  const REDUCE_MOTION = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const HAS_THREE = () => typeof window.THREE !== "undefined";

  /* ---------------- emoji → texture sprite (props: bowl / zzz / bubbles / ball) ---------------- */
  function makeEmojiSprite(THREE, emoji, size = 128) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.font = `${Math.round(size * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(emoji, size / 2, size / 2 + size * 0.04);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
    return new THREE.Sprite(mat);
  }

  /* ---------------- procedural 3D pet model (no external files needed) ---------------- */
  function buildPetGroup(THREE, key) {
    const sp = SPECIES[key] || SPECIES.cat;
    // bodyMat has an emissive channel (starts off) so higher levels can add a
    // faint procedural "glow" sheen without any texture/file — pure material property.
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(sp.c1), roughness: 0.65, metalness: 0.04,
      emissive: new THREE.Color(sp.c2), emissiveIntensity: 0,
    });
    const earMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.c2), roughness: 0.6, metalness: 0.04 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2b38, roughness: 0.4 });
    // eyeMat is separate from darkMat (nose) so eye-only emissive "sparkle" can
    // be dialed up per level independently of the rest of the face.
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x2b2b38, roughness: 0.35,
      emissive: new THREE.Color(0x4fd1c5), emissiveIntensity: 0,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xffe3d2, roughness: 0.75 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

    const group = new THREE.Group();
    const parts = {};

    // body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), bodyMat);
    body.scale.set(1.15, 0.85, 1.05);
    body.position.set(0, -0.42, 0);
    group.add(body);

    // 4 stubby legs
    [[-0.36, -0.9, 0.3], [0.36, -0.9, 0.3], [-0.36, -0.9, -0.26], [0.36, -0.9, -0.26]].forEach(p => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.26, 8), bodyMat);
      leg.position.set(p[0], p[1], p[2]);
      group.add(leg);
    });

    // head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.42, 0.12);
    group.add(headGroup);
    parts.head = headGroup;

    headGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), bodyMat));

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), bodyMat);
    snout.scale.set(1, 0.8, 0.9);
    snout.position.set(0, -0.1, 0.42);
    headGroup.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), darkMat);
    nose.position.set(0, -0.06, 0.62);
    headGroup.add(nose);

    ["eyeL", "eyeR"].forEach((k, i) => {
      const sign = i === 0 ? -1 : 1;
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sign * 0.19, 0.06, 0.42);
      eyeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), eyeMat));
      const hi = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hi.position.set(sign * 0.02, 0.025, 0.06);
      eyeGroup.add(hi);
      headGroup.add(eyeGroup);
      parts[k] = eyeGroup;
    });
    parts.bodyMat = bodyMat;
    parts.eyeMat = eyeMat;

    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 12, Math.PI * 0.85), darkMat);
    mouth.position.set(0, -0.22, 0.5);
    mouth.rotation.set(Math.PI * 0.55, 0, Math.PI / 2);
    headGroup.add(mouth);
    parts.mouth = mouth;

    const earGroup = new THREE.Group();
    headGroup.add(earGroup);
    parts.earGroup = earGroup;

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.15, -0.55);
    group.add(tailPivot);
    parts.tail = tailPivot;

    if (key === "cat") {
      [-1, 1].forEach(sign => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), earMat);
        ear.position.set(sign * 0.26, 0.42, 0.05);
        ear.rotation.z = sign * -0.25;
        earGroup.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), innerEarMat);
        inner.rotation.copy(ear.rotation);
        inner.position.copy(ear.position).add(new THREE.Vector3(sign * 0.02, -0.02, 0.06));
        earGroup.add(inner);
      });
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.55, 8), earMat);
      seg1.position.set(0, 0.25, -0.05);
      seg1.rotation.x = -0.5;
      tailPivot.add(seg1);
      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.035, 0.4, 8), earMat);
      seg2.position.set(0, 0.55, -0.28);
      seg2.rotation.x = -1.3;
      tailPivot.add(seg2);
    } else if (key === "dog") {
      [-1, 1].forEach(sign => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), earMat);
        ear.scale.set(0.55, 1.1, 0.45);
        ear.position.set(sign * 0.42, 0.18, 0.08);
        ear.rotation.z = sign * 0.35;
        earGroup.add(ear);
      });
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.42, 8), earMat);
      seg.position.set(0, 0.14, -0.1);
      seg.rotation.x = -0.9;
      tailPivot.add(seg);
    } else {
      [-1, 1].forEach(sign => {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.66, 8), earMat);
        ear.position.set(sign * 0.16, 0.6, 0);
        ear.rotation.z = sign * 0.12;
        earGroup.add(ear);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), earMat);
        tip.position.set(sign * 0.16 + Math.sin(sign * 0.12) * 0.33, 0.6 + 0.33, 0);
        earGroup.add(tip);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.02), innerEarMat);
        inner.position.set(sign * 0.16, 0.58, 0.078);
        inner.rotation.z = sign * 0.12;
        earGroup.add(inner);
      });
      tailPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), whiteMat));
    }

    if (sp.whiskers) {
      const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
      [-1, 1].forEach(sign => {
        [0.06, 0].forEach((yOff, i) => {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 4), whiskerMat);
          w.position.set(sign * 0.42, -0.08 + yOff, 0.4 - i * 0.04);
          w.rotation.z = Math.PI / 2;
          w.rotation.y = sign * 0.35;
          headGroup.add(w);
        });
      });
    }

    // ---- level glow halo: a soft additive-blended radial-gradient sprite
    // behind the body. Built procedurally on a <canvas> (no external image),
    // starts fully transparent — applyLevelVisuals() fades it in per level.
    const haloCanvas = document.createElement("canvas");
    haloCanvas.width = haloCanvas.height = 256;
    const hctx = haloCanvas.getContext("2d");
    const hgrad = hctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    hgrad.addColorStop(0, "rgba(255,255,255,.9)");
    hgrad.addColorStop(0.35, sp.c2 + "cc");
    hgrad.addColorStop(1, "rgba(0,0,0,0)");
    hctx.fillStyle = hgrad;
    hctx.fillRect(0, 0, 256, 256);
    const haloTex = new THREE.CanvasTexture(haloCanvas);
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const glowHalo = new THREE.Sprite(haloMat);
    glowHalo.position.set(0, -0.2, -0.15);
    glowHalo.scale.set(2.1, 2.1, 2.1);
    group.add(glowHalo);
    parts.glowHalo = glowHalo;

    return { group, parts };
  }

  /* ---------------- scene lifecycle: create / resize / animate / dispose ---------------- */
  let petScene = null;
  let petLoopRunning = false;

  function disposeMaterial(mat) {
    if (Array.isArray(mat)) { mat.forEach(disposeMaterial); return; }
    if (!mat) return;
    if (mat.map) mat.map.dispose();
    mat.dispose();
  }
  function disposeObject3D(obj) {
    obj.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) disposeMaterial(node.material);
    });
  }

  function destroyPetScene() {
    if (!petScene) return;
    petLoopRunning = false;
    if (petScene.raf) cancelAnimationFrame(petScene.raf);
    if (petScene.ro) { try { petScene.ro.disconnect(); } catch (_) {} }
    else window.removeEventListener("resize", petScene.onWinResize);
    const canvas = petScene.renderer.domElement;
    canvas.removeEventListener("pointerdown", petScene.onDown);
    window.removeEventListener("pointermove", petScene.onMove);
    window.removeEventListener("pointerup", petScene.onUp);
    try { disposeObject3D(petScene.scene); } catch (_) {}
    try { petScene.renderer.dispose(); } catch (_) {}
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    petScene = null;
  }

  function sizePetScene() {
    if (!petScene) return;
    const { renderer, camera, container } = petScene;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.6 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* ---------------- level → visual material/geometry targets ----------------
     Level 1 is the baseline look. From level 2 up: body scales up slightly,
     eyes gain an emissive sparkle, and a soft additive glow halo behind the
     body fades in and strengthens — all achieved by animating existing
     three.js material properties (emissiveIntensity, sprite opacity/scale)
     and a uniform group scale multiplier, so no new geometry/assets are
     loaded, ever. animatePetScene() eases these targets in smoothly. */
  function applyLevelVisuals(level) {
    if (!petScene) return;
    const lv = clamp(level, 1, LEVEL_COUNT);
    petScene.levelScale = 1 + (lv - 1) * 0.045;
    petScene.haloTarget = lv <= 2 ? 0 : (lv - 2) / (LEVEL_COUNT - 2) * 0.55;
    const eyeGlow = (lv - 1) / (LEVEL_COUNT - 1) * 1.1;
    const bodyGlow = lv >= LEVEL_COUNT ? 0.16 : (lv >= LEVEL_COUNT - 1 ? 0.07 : 0);
    if (petScene.parts.eyeMat) petScene.parts.eyeMat.emissiveIntensity = eyeGlow;
    if (petScene.parts.bodyMat) petScene.parts.bodyMat.emissiveIntensity = bodyGlow;
    if (petScene.parts.glowHalo) {
      const s = 1.9 + (lv - 1) * 0.09;
      petScene.parts.glowHalo.scale.set(s, s, s);
    }
  }

  function initPetScene(container, speciesKey) {
    destroyPetScene();
    if (!container) return;
    if (!HAS_THREE()) {
      container.innerHTML = `<div class="pet-avatar-fallback">${(SPECIES[speciesKey] || SPECIES.cat).emoji}</div>`;
      return;
    }
    const THREE = window.THREE;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.35, 4.4);
    camera.lookAt(0, 0.15, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    renderer.domElement.className = "pet-canvas";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x33261a, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
    keyLight.position.set(2, 3, 3);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xbcd4ff, 0.35);
    fillLight.position.set(-3, 1, -2);
    scene.add(fillLight);

    const { group, parts } = buildPetGroup(THREE, speciesKey);
    group.rotation.y = 0.35;
    scene.add(group);

    // soft contact shadow blob under the pet
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext("2d");
    const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(0,0,0,.38)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -1.02;
    scene.add(shadowMesh);

    const props = {
      bowl: makeEmojiSprite(THREE, "🍖"),
      zzz: makeEmojiSprite(THREE, "💤"),
      bubbles: makeEmojiSprite(THREE, "🫧"),
      ball: makeEmojiSprite(THREE, "🎾"),
    };
    props.bowl.position.set(0, -0.95, 0.55); props.bowl.scale.set(0.55, 0.55, 0.55);
    props.zzz.position.set(0.5, 0.9, 0); props.zzz.scale.set(0.5, 0.5, 0.5);
    props.bubbles.position.set(0, 0.95, 0.2); props.bubbles.scale.set(0.5, 0.5, 0.5);
    props.ball.position.set(0.65, -0.6, 0.3); props.ball.scale.set(0.45, 0.45, 0.45);
    Object.values(props).forEach(p => group.add(p));

    petScene = {
      renderer, scene, camera, group, parts, props, container,
      state: "idle", t: 0,
      rotY: group.rotation.y, dragging: false, dragStartX: 0, dragStartRot: 0, autoRotate: true,
      levelScale: 1, haloOpacity: 0, haloTarget: 0, levelPulse: 0,
    };
    applyLevelVisuals(levelFromAge(PET.age));

    petScene.onDown = (e) => {
      petScene.dragging = true;
      petScene.autoRotate = false;
      petScene.dragStartX = e.clientX;
      petScene.dragStartRot = petScene.rotY;
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) {}
    };
    petScene.onMove = (e) => {
      if (!petScene || !petScene.dragging) return;
      const dx = e.clientX - petScene.dragStartX;
      petScene.rotY = petScene.dragStartRot + dx * 0.012;
    };
    petScene.onUp = () => { if (petScene) petScene.dragging = false; };
    renderer.domElement.addEventListener("pointerdown", petScene.onDown);
    window.addEventListener("pointermove", petScene.onMove);
    window.addEventListener("pointerup", petScene.onUp);

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => sizePetScene());
      ro.observe(container);
      petScene.ro = ro;
    } else {
      petScene.onWinResize = () => sizePetScene();
      window.addEventListener("resize", petScene.onWinResize);
    }
    sizePetScene();
    setPetState("idle");
    startPetLoop();
  }

  function setPetState(state) {
    if (!petScene) return;
    petScene.state = state;
    const { props } = petScene;
    Object.values(props).forEach(p => { p.material.opacity = 0; });
    if (state === "feed" && props.bowl) props.bowl.material.opacity = 1;
    if (state === "sleep" && props.zzz) props.zzz.material.opacity = 1;
    if (state === "bathe" && props.bubbles) props.bubbles.material.opacity = 1;
    if (state === "play" && props.ball) props.ball.material.opacity = 1;
  }

  function startPetLoop() {
    if (petLoopRunning || !petScene) return;
    petLoopRunning = true;
    let last = performance.now();
    function tick(now) {
      if (!petScene || !petLoopRunning) { petLoopRunning = false; return; }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      petScene.t += dt;
      animatePetScene(dt);
      petScene.renderer.render(petScene.scene, petScene.camera);
      petScene.raf = requestAnimationFrame(tick);
    }
    petScene.raf = requestAnimationFrame(tick);
  }
  function stopPetLoop() {
    petLoopRunning = false;
    if (petScene && petScene.raf) cancelAnimationFrame(petScene.raf);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPetLoop();
    else if (petScene && !petLoopRunning) startPetLoop();
  });

  function animatePetScene(dt) {
    const ps = petScene;
    const { parts, group, t, state } = ps;

    if (!ps.dragging && ps.autoRotate && !REDUCE_MOTION) ps.rotY += dt * 0.12;
    group.rotation.y += (ps.rotY - group.rotation.y) * Math.min(1, dt * 6);

    const breathe = (1 + Math.sin(t * (state === "play" ? 5 : 1.8)) * (REDUCE_MOTION ? 0.01 : 0.025)) * (ps.levelScale || 1);
    group.scale.set(breathe, breathe, breathe);

    if (state === "play" && !REDUCE_MOTION) {
      group.position.y = Math.abs(Math.sin(t * 6)) * 0.18;
      if (parts.tail) parts.tail.rotation.z = Math.sin(t * 14) * 0.5;
    } else {
      group.position.y += (0 - group.position.y) * Math.min(1, dt * 6);
      if (parts.tail) parts.tail.rotation.z = Math.sin(t * (state === "sleep" ? 0.8 : 2.2)) * (state === "sleep" ? 0.08 : 0.22);
    }

    if (state === "bathe" && !REDUCE_MOTION) {
      group.rotation.z = Math.sin(t * 7) * 0.09;
    } else {
      group.rotation.z += (0 - group.rotation.z) * Math.min(1, dt * 6);
    }

    if (parts.head) {
      const target = state === "sleep" ? 0.35 : Math.sin(t * 1.1) * 0.05;
      parts.head.rotation.x += (target - parts.head.rotation.x) * Math.min(1, dt * 4);
    }

    const blinkCycle = t % 4.2;
    const blinking = blinkCycle > 4.0 && blinkCycle < 4.12;
    const eyeScaleY = state === "sleep" ? 0.06 : (blinking ? 0.08 : 1);
    ["eyeL", "eyeR"].forEach(k => {
      const e = parts[k];
      if (e) e.scale.y += (eyeScaleY - e.scale.y) * Math.min(1, dt * 10);
    });

    if (parts.mouth) {
      if (state === "feed") {
        const chew = 1 + Math.abs(Math.sin(t * 10)) * 0.8;
        parts.mouth.scale.set(1, chew, 1);
      } else {
        parts.mouth.scale.set(1, 1, 1);
      }
    }

    if (parts.earGroup) parts.earGroup.rotation.z = Math.sin(t * 0.7) * 0.04;

    const bob = Math.sin(t * 3) * 0.08;
    if (ps.props.zzz) ps.props.zzz.position.y = 0.9 + bob;
    if (ps.props.bubbles) ps.props.bubbles.position.y = 0.95 + Math.abs(bob);
    if (ps.props.ball) ps.props.ball.position.y = -0.6 + Math.abs(Math.sin(t * 6)) * 0.3;

    // ---- level glow halo: ease opacity toward target, add a subtle living
    // pulse once it's visible, plus a brief brighter flash right after a
    // level-up (ps.levelPulse decays back to 0 over ~1.6s).
    if (parts.glowHalo) {
      ps.haloOpacity += ((ps.haloTarget || 0) - ps.haloOpacity) * Math.min(1, dt * 3);
      if (ps.levelPulse > 0) ps.levelPulse = Math.max(0, ps.levelPulse - dt * 0.7);
      const livingPulse = ps.haloOpacity > 0.01 && !REDUCE_MOTION ? Math.sin(t * 1.6) * 0.06 : 0;
      parts.glowHalo.material.opacity = clamp(ps.haloOpacity + livingPulse + ps.levelPulse, 0, 1);
    }
  }

  /* ================================================================
     PROQRES / ÇƏTİNLİK FORMULU
     ================================================================ */
  function xpToNext(age) {
    return Math.round(80 + age * 35 + Math.pow(age, 1.7) * 2.2);
  }

  /* ================================================================
     YADDAŞ (localStorage) — heç nə itmir
     ================================================================ */
  function defaultState() {
    return {
      exists: false,
      species: null,
      name: "",
      age: 0,
      xp: 0,
      stats: { hunger: 80, energy: 80, hygiene: 80, happiness: 80 },
      lastSeen: Date.now(),
      createdAt: null,
      totalCoins: 0,
    };
  }

  function applyDecay(state) {
    if (!state.exists || !state.createdAt) return state;
    const now = Date.now();
    const elapsedMin = Math.max(0, (now - state.lastSeen) / 60000);
    const drop = Math.min(elapsedMin * 0.35, 60);
    if (drop > 0) {
      ["hunger", "energy", "hygiene", "happiness"].forEach(k => {
        state.stats[k] = clamp(Math.round(state.stats[k] - drop), 8, 100);
      });
    }
    state.lastSeen = now;
    return state;
  }

  function loadState() {
    let state = defaultState();
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_PET));
      if (raw) {
        const parsed = JSON.parse(raw);
        state = Object.assign(defaultState(), parsed);
        state.stats = Object.assign(defaultState().stats, parsed.stats || {});
      }
    } catch (_) { /* korrupt olub — defolt ilə davam et */ }
    applyDecay(state);
    saveState(state);
    return state;
  }
  function saveState(state) {
    try { localStorage.setItem(nsKey(STORAGE_PET), JSON.stringify(state)); } catch (_) {}
  }

  let PET = loadState();
  let busy = false;
  let idleTimer = null;

  /* ================================================================
     SƏS — kiçik sintez "cliklər" (ayrıca mp3 tələb etmir),
     yaş artanda isə mövcud "uğurlu əməliyyat" səsi çalınır.
     ================================================================ */
  function tinyChime(freq = 720, dur = 0.12) {
    try {
      if (window.AllotteSound && window.AllotteSound.isMuted()) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      osc.onended = () => { try { ctx.close(); } catch (_) {} };
    } catch (_) {}
  }

  /* ================================================================
     DOM REFERANSLARI
     ================================================================ */
  let els = {};
  function cacheEls() {
    els = {
      overlay: document.getElementById("petOverlay"),
      close: document.getElementById("closePet"),
      create: document.getElementById("petCreate"),
      speciesGrid: document.getElementById("petSpeciesGrid"),
      nameInput: document.getElementById("petNameInput"),
      createBtn: document.getElementById("petCreateBtn"),
      main: document.getElementById("petMain"),
      nameLabel: document.getElementById("petNameLabel"),
      ageBadge: document.getElementById("petAgeBadge"),
      levelBadge: document.getElementById("petLevelBadge"),
      stage: document.getElementById("petStage"),
      avatar: document.getElementById("petAvatar"),
      rewardLayer: document.getElementById("petRewardLayer"),
      levelup: document.getElementById("petLevelup"),
      xpFill: document.getElementById("petXpFill"),
      xpLabel: document.getElementById("petXpLabel"),
      stats: document.getElementById("petStats"),
      msg: document.getElementById("petMsg"),
      actions: document.getElementById("petActions"),
      resetBtn: document.getElementById("petResetBtn"),
      minigame: document.getElementById("petMinigame"),
      minigameField: document.getElementById("petMinigameField"),
      minigameScore: document.getElementById("petMinigameScore"),
      minigameTimer: document.getElementById("petMinigameTimer"),
    };
  }

  const STAT_META = {
    hunger: { label: "Toxluq", icon: "🍗", color: "#ff8a3d" },
    energy: { label: "Enerji", icon: "⚡", color: "#ffd166" },
    hygiene: { label: "Təmizlik", icon: "🧼", color: "#4fd1c5" },
    happiness: { label: "Xoşbəxtlik", icon: "💖", color: "#ff5ca8" },
  };

  let selectedSpecies = null;

  function renderSpeciesGrid() {
    if (!els.speciesGrid) return;
    els.speciesGrid.innerHTML = Object.keys(SPECIES).map(key => {
      const sp = SPECIES[key];
      return `
        <button type="button" class="pet-species-card" data-species="${key}">
          <span class="pet-species-card__emoji">${sp.emoji}</span>
          <span class="pet-species-card__label">${sp.label}</span>
        </button>`;
    }).join("");
    els.speciesGrid.querySelectorAll(".pet-species-card").forEach(card => {
      card.addEventListener("click", () => {
        selectedSpecies = card.dataset.species;
        els.speciesGrid.querySelectorAll(".pet-species-card").forEach(c => c.classList.toggle("is-selected", c === card));
        updateCreateBtn();
      });
    });
  }
  function updateCreateBtn() {
    const nameOk = els.nameInput && els.nameInput.value.trim().length > 0;
    if (els.createBtn) els.createBtn.disabled = !(selectedSpecies && nameOk);
  }

  function createPet() {
    if (!selectedSpecies) return;
    const name = (els.nameInput.value || "").trim().slice(0, 16);
    if (!name) return;
    PET = defaultState();
    PET.exists = true;
    PET.species = selectedSpecies;
    PET.name = name;
    PET.createdAt = Date.now();
    PET.lastSeen = Date.now();
    saveState(PET);
    try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
    buildAvatarOnce();
    renderMain();
    switchView();
  }

  function switchView() {
    if (!els.create || !els.main) return;
    if (PET.exists) {
      els.create.style.display = "none";
      els.main.style.display = "";
    } else {
      els.create.style.display = "";
      els.main.style.display = "none";
      selectedSpecies = null;
      if (els.nameInput) els.nameInput.value = "";
      if (els.createBtn) els.createBtn.disabled = true;
      renderSpeciesGrid();
    }
  }

  function buildAvatarOnce() {
    if (!els.avatar || !PET.species) return;
    els.avatar.className = `pet-avatar species-${PET.species} state-idle`;
    initPetScene(els.avatar, PET.species);
  }

  function setAvatarState(state) {
    if (els.avatar) els.avatar.className = `pet-avatar species-${PET.species} state-${state}`;
    setPetState(state);
  }

  function renderMain() {
    if (!PET.exists) return;
    if (els.nameLabel) els.nameLabel.textContent = PET.name;
    if (els.ageBadge) els.ageBadge.textContent = PET.age >= MAX_AGE ? `${MAX_AGE} yaş — MAX` : `${PET.age} yaş`;
    if (els.levelBadge) els.levelBadge.textContent = `Səviyyə ${levelFromAge(PET.age)}/${LEVEL_COUNT}`;

    const need = xpToNext(PET.age);
    const atMax = PET.age >= MAX_AGE;
    if (els.xpFill) els.xpFill.style.width = atMax ? "100%" : `${clamp((PET.xp / need) * 100, 0, 100)}%`;
    if (els.xpLabel) els.xpLabel.textContent = atMax ? "Maksimum yaşa çatdı! 🏆" : `${PET.xp} / ${need} XP`;

    if (els.stats) {
      els.stats.innerHTML = Object.keys(STAT_META).map(k => {
        const meta = STAT_META[k];
        const v = clamp(Math.round(PET.stats[k]), 0, 100);
        return `
          <div class="pet-stat-row">
            <span class="pet-stat-row__label">${meta.icon} ${meta.label}</span>
            <div class="pet-stat-track"><div class="pet-stat-fill" style="width:${v}%; background:${meta.color}"></div></div>
            <span class="pet-stat-row__val">${v}</span>
          </div>`;
      }).join("");
    }
  }

  /* ================================================================
     MÜKAFAT POPUP + YAŞ ARTIMI EFFEKTİ
     ================================================================ */
  function showRewardPopup(amount) {
    if (!els.rewardLayer) return;
    const el = document.createElement("div");
    el.className = "pet-reward-pop";
    el.innerHTML = `+${amount} <span class="pet-reward-pop__coin">◈</span>`;
    el.style.left = `${44 + rand(-8, 8)}%`;
    els.rewardLayer.appendChild(el);
    setTimeout(() => el.remove(), 1450);
  }

  function spawnParticles() {
    if (!els.stage) return;
    for (let i = 0; i < 14; i++) {
      const p = document.createElement("span");
      p.className = "pet-particle";
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 70;
      p.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      p.style.setProperty("--dy", `${Math.sin(angle) * dist}px`);
      p.textContent = ["✨", "🎉", "⭐"][rand(0, 2)];
      els.stage.appendChild(p);
      setTimeout(() => p.remove(), 1100);
    }
  }

  function grantLevelUp(levelUppedToo) {
    const amount = 45 + rand(0, 20) + Math.floor(PET.age / 4) * 4;
    PET.totalCoins += amount;
    try { if (window.AllotteMarket) window.AllotteMarket.addBalance(amount, "pet"); } catch (_) {}
    try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
    spawnParticles();
    if (els.levelup) {
      els.levelup.textContent = levelUppedToo
        ? `✨ Yeni səviyyə: ${levelFromAge(PET.age)}! Yaş ${PET.age} — +${amount} Alloteium`
        : `🎉 Yeni yaş: ${PET.age}! +${amount} Alloteium`;
      els.levelup.classList.remove("is-anim");
      void els.levelup.offsetWidth;
      els.levelup.classList.add("is-anim");
    }
    if (levelUppedToo && els.stage) {
      els.stage.classList.remove("is-levelup-flash");
      void els.stage.offsetWidth;
      els.stage.classList.add("is-levelup-flash");
    }
  }

  function checkLevelUp() {
    let leveled = false;
    const levelBefore = levelFromAge(PET.age);
    while (PET.age < MAX_AGE && PET.xp >= xpToNext(PET.age)) {
      PET.xp -= xpToNext(PET.age);
      PET.age += 1;
      leveled = true;
      const levelNow = levelFromAge(PET.age);
      grantLevelUp(levelNow > levelBefore);
    }
    if (PET.age >= MAX_AGE) PET.xp = 0;
    const levelAfter = levelFromAge(PET.age);
    if (levelAfter !== levelBefore && petScene) {
      applyLevelVisuals(levelAfter);
      petScene.levelPulse = 1;
    }
    return leveled;
  }

  /* ================================================================
     ƏSAS HƏRƏKƏTLƏR (yemək / yatmaq / çimmək)
     ================================================================ */
  const STAT_GAIN = { feed: ["hunger", 35], sleep: ["energy", 40], bathe: ["hygiene", 38] };

  function runSimpleAction(action) {
    if (busy || !PET.exists) return;
    busy = true;
    if (els.msg) els.msg.textContent = "";
    setAvatarState(action);
    tinyChime(action === "sleep" ? 480 : action === "bathe" ? 620 : 700, 0.14);

    setTimeout(() => {
      const [statKey, gain] = STAT_GAIN[action];
      PET.stats[statKey] = clamp(PET.stats[statKey] + gain, 0, 100);
      PET.xp += rand(8, 14);
      const coins = rand(7, 18);
      PET.totalCoins += coins;
      try { if (window.AllotteMarket) window.AllotteMarket.addBalance(coins, "pet"); } catch (_) {}
      showRewardPopup(coins);
      checkLevelUp();
      PET.lastSeen = Date.now();
      saveState(PET);
      renderMain();
      setAvatarState("idle");
      busy = false;
    }, ACTION_ANIM_MS);
  }

  /* ================================================================
     MİNİ-OYUN — "Şirinlik ovu"
     ================================================================ */
  let mgInterval = null, mgTickInterval = null, mgScore = 0, mgTimeLeft = 10;
  const TREATS = ["🍬", "🍭", "🍪", "🧁", "🍓"];

  function openMinigame() {
    if (busy || !PET.exists) return;
    busy = true;
    mgScore = 0; mgTimeLeft = 10;
    if (els.minigame) els.minigame.style.display = "";
    if (els.actions) els.actions.style.opacity = ".35";
    if (els.minigameField) els.minigameField.innerHTML = "";
    updateMinigameHud();
    setAvatarState("play");

    const spawnMs = window.innerWidth < 480 ? 780 : 650;
    mgInterval = setInterval(spawnTreat, spawnMs);
    mgTickInterval = setInterval(() => {
      mgTimeLeft = Math.max(0, mgTimeLeft - 0.1);
      updateMinigameHud();
      if (mgTimeLeft <= 0) endMinigame();
    }, 100);
  }

  function updateMinigameHud() {
    if (els.minigameScore) els.minigameScore.textContent = `Xal: ${mgScore}`;
    if (els.minigameTimer) els.minigameTimer.textContent = `${mgTimeLeft.toFixed(1)}s`;
  }

  function spawnTreat() {
    if (!els.minigameField) return;
    const fieldW = els.minigameField.clientWidth || 300;
    const fieldH = els.minigameField.clientHeight || 170;
    const treatSize = window.innerWidth < 480 ? 48 : 44;

    const t = document.createElement("div");
    t.className = "pet-treat";
    t.textContent = TREATS[rand(0, TREATS.length - 1)];
    const left = rand(4, Math.max(4, fieldW - treatSize - 4));
    t.style.left = `${left}px`;
    t.style.setProperty("--fall-dist", `${fieldH + 50}px`);
    t.style.animationDuration = `${(1.6 + Math.random() * 0.8).toFixed(2)}s`;
    t.addEventListener("click", () => {
      mgScore++;
      tinyChime(880 + rand(-40, 60), 0.09);
      updateMinigameHud();
      t.remove();
    });
    t.addEventListener("animationend", () => t.remove());
    els.minigameField.appendChild(t);
  }

  function endMinigame() {
    clearInterval(mgInterval); mgInterval = null;
    clearInterval(mgTickInterval); mgTickInterval = null;
    if (els.minigameField) els.minigameField.innerHTML = "";
    if (els.minigame) els.minigame.style.display = "none";
    if (els.actions) els.actions.style.opacity = "";

    const xpGain = 10 + mgScore * 3;
    const coins = rand(7, 18) + Math.min(mgScore, 10);
    PET.stats.happiness = clamp(PET.stats.happiness + 20 + Math.min(mgScore, 10), 0, 100);
    PET.xp += xpGain;
    PET.totalCoins += coins;
    try { if (window.AllotteMarket) window.AllotteMarket.addBalance(coins, "pet"); } catch (_) {}
    showRewardPopup(coins);
    const leveled = checkLevelUp();
    PET.lastSeen = Date.now();
    saveState(PET);
    renderMain();
    setAvatarState("idle");
    if (els.msg && !leveled) {
      els.msg.textContent = `🎯 Nəticə: ${mgScore} tutuldu — +${xpGain} XP, +${coins} Alloteium!`;
      els.msg.className = "promo-msg promo-msg--ok";
    }
    busy = false;
  }

  /* ================================================================
     MODAL AÇ/BAĞLA
     ================================================================ */
  function openPetModal() {
    if (!els.overlay) return;
    PET = loadState();
    switchView();
    if (PET.exists) { buildAvatarOnce(); renderMain(); }
    els.overlay.classList.add("is-open");
  }
  function closePetModal() {
    if (mgInterval) endMinigame();
    if (els.overlay) els.overlay.classList.remove("is-open");
    destroyPetScene();
  }

  function resetPet() {
    const ok = window.confirm(`${PET.name || "Pet"}-i silib yeni ev heyvanı yaratmaq istəyirsən? Bu geri qaytarılmır.`);
    if (!ok) return;
    destroyPetScene();
    PET = defaultState();
    saveState(PET);
    switchView();
  }

  function bindUI() {
    cacheEls();
    renderSpeciesGrid();

    const sidebarBtn = document.getElementById("sidebarPetBtn");
    if (sidebarBtn) sidebarBtn.addEventListener("click", openPetModal);
    if (els.close) els.close.addEventListener("click", closePetModal);
    if (els.overlay) els.overlay.addEventListener("click", (e) => { if (e.target === els.overlay) closePetModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && els.overlay && els.overlay.classList.contains("is-open")) closePetModal(); });

    if (els.nameInput) els.nameInput.addEventListener("input", updateCreateBtn);
    if (els.createBtn) els.createBtn.addEventListener("click", createPet);
    if (els.resetBtn) els.resetBtn.addEventListener("click", resetPet);

    if (els.actions) {
      els.actions.addEventListener("click", (e) => {
        const btn = e.target.closest(".pet-action-btn");
        if (!btn) return;
        const action = btn.dataset.action;
        if (action === "play") openMinigame();
        else runSimpleAction(action);
      });
    }

    switchView();
    if (PET.exists) { buildAvatarOnce(); renderMain(); }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }

  window.AllottePet = {
    openPetModal,
    closePetModal,
    getState: () => PET,
    getLevel: () => levelFromAge(PET.age),
    LEVEL_COUNT,
  };
})();

