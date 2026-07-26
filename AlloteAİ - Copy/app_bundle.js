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

  /* ================================================================
     ADMIN GİRİŞİ (yalnız Allote komandası üçün — yeni güncəlləmələri
     test etmək məqsədilə bütün kod paketlərinə (Rosh/BVERO/Limitsiz)
     sərbəst, gündəlik limitsiz giriş verir). Normal istifadəçi qeydiyyatı
     bundan tamamilə asılı deyil və təsirlənmir.
     ================================================================ */
  const ADMIN_USERNAME = "admin";
  const ADMIN_PASSWORD = "Admin2026";
  const STORAGE_IS_ADMIN = "allote_is_admin_v1";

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
  // Yalnız "admin" hesabı ilə giriş edilibsə VƏ admin bayrağı aktivdirsə true qaytarır.
  function isAdmin() {
    try {
      return currentUsername() === ADMIN_USERNAME && localStorage.getItem(STORAGE_IS_ADMIN) === "1";
    } catch (_) { return false; }
  }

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
    try { localStorage.setItem(STORAGE_IS_ADMIN, "0"); } catch (_) {}
    saveSession(username);
    return { ok: true };
  }

  async function login(username, password) {
    const rawUsername = (username || "").trim();
    username = rawUsername.toLowerCase();

    // Admin qısayolu — hesab bazasından ASILI DEYİL, yalnız test məqsədilədir.
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      try { localStorage.setItem(STORAGE_IS_ADMIN, "1"); } catch (_) {}
      saveSession(username);
      return { ok: true };
    }

    try { localStorage.setItem(STORAGE_IS_ADMIN, "0"); } catch (_) {}
    const accounts = loadAccounts();
    const acc = accounts[username];
    if (!acc) return { ok: false, error: "Belə istifadəçi tapılmadı." };
    const hash = await sha256(password + acc.salt);
    if (hash !== acc.hash) return { ok: false, error: "Şifrə yanlışdır." };
    saveSession(username);
    return { ok: true };
  }

  function logout() {
    try { localStorage.setItem(STORAGE_IS_ADMIN, "0"); } catch (_) {}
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
  let authLocked = false; // true = hesab yoxdursa, modal MƏCBURİDİR, bağlanmır

  /* Hesabsız (və ya çıxış edilmiş) vəziyyətdə bütün səhifəni kilidləyir:
     heç bir düymə, mesaj sahəsi və s. işləməsin — yalnız Hesab modalı aktiv qalsın. */
  function applyAuthGate() {
    const shouldLock = !isLoggedIn();
    authLocked = shouldLock;
    document.documentElement.classList.toggle("auth-locked", shouldLock);
    document.body && document.body.classList.toggle("auth-locked", shouldLock);

    const overlay = document.getElementById("authOverlay");
    Array.from(document.body ? document.body.children : []).forEach(el => {
      if (el === overlay) return;
      if (shouldLock) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });

    if (shouldLock) {
      openAuthModal(true);
    } else if (overlay) {
      overlay.classList.remove("is-open");
    }
  }

  function renderAccountBar() {
    const el = document.getElementById("sidebarAccount");
    if (!el) return;
    const user = currentUsername();
    if (user) {
      const adminTag = isAdmin()
        ? `<span class="acct-bar__tag" style="color:#ffb020;">Admin · Limitsiz</span>`
        : `<span class="acct-bar__tag">Hesaba bağlı</span>`;
      el.innerHTML = `
        <div class="acct-bar">
          <div class="acct-bar__avatar">${escapeHtml(user[0].toUpperCase())}</div>
          <div class="acct-bar__info">
            <span class="acct-bar__name">${escapeHtml(user)}</span>
            ${adminTag}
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

  function openAuthModal(forced) {
    const overlay = document.getElementById("authOverlay");
    if (!overlay) return;
    if (forced === true) authLocked = true;
    overlay.classList.toggle("auth-overlay--forced", authLocked);
    const closeBtn = document.getElementById("closeAuth");
    if (closeBtn) closeBtn.hidden = authLocked;
    document.getElementById("authError").textContent = "";
    document.getElementById("authUsername").value = "";
    document.getElementById("authPassword").value = "";
    setMode("login");
    overlay.classList.add("is-open");
    overlay.removeAttribute("inert");
    setTimeout(() => document.getElementById("authUsername").focus(), 150);
  }
  function closeAuthModal() {
    if (authLocked) return; // hesab yaradılana/giriş edilənə qədər modal bağlanmır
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
    // Qeyd: "Qonaq kimi davam et" seçimi qəsdən yoxdur — hesab yaradılmadan/giriş edilmədən
    // modal bağlanmamalı və heç bir funksiya işləməməlidir.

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
    if (e.key === "Escape" && !authLocked) closeAuthModal();
  });

  function init() {
    renderAccountBar();
    bindUI();
    applyAuthGate();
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
    isAdmin,
    openAuthModal,
    logout,
    deleteCurrentAccount,
    applyAuthGate,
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

/* ===== version.js ===== */
/* =========================================================
   ALLOTE AI — VERSİYA / DƏYİŞİKLİK JURNALI (Changelog) MODULU
   ---------------------------------------------------------
   Məqsəd: layihəyə yeni funksiya əlavə olunanda, mövcud bir şey
   dəyişəndə və ya silinəndə — istifadəçi tətbiqi növbəti dəfə
   açanda bildiriş çubuğunda avtomatik "🚀 Yeni versiya X.X.X"
   bildirişi görsün, içində nə əlavə olundu / dəyişdi / silindi
   yazılsın. Bunun üçün heç bir əlavə iş görmək lazım deyil —
   sadəcə aşağıdakı CHANGELOG-a qeyd əlavə et, qalan hər şeyi bu
   fayl özü edir.

   ⚠️  AI / DEVELOPER TƏLİMATI — MÜTLƏQ OXU:
   ---------------------------------------------------------
   Bu layihədə (hər hansı .js/.html/.css faylında) YENİ BİR
   FUNKSİYA əlavə edəndə, mövcud funksionallığı DƏYİŞDİRƏNDƏ,
   bir BUG düzəldəndə və ya bir şeyi SİLƏNDƏ — cavabını
   tamamlamazdan əvvəl aşağıdakı CHANGELOG massivinin ƏN
   BAŞINA (index 0-a) yeni bir obyekt əlavə et:

     {
       version: "…",   // əvvəlkindən böyük semver:
                        //   kiçik düzəliş/bug fix → patch (2.0.0 → 2.0.1)
                        //   yeni funksiya         → minor (2.0.1 → 2.1.0)
                        //   böyük/kökündən dəyişiklik → major (2.1.0 → 3.0.0)
       date: "YYYY-MM-DD",   // bugünkü tarix
       title: "…",           // qısa, Azərbaycanca başlıq
       added:   ["…"],       // yeni funksiyalar (boşdursa [] saxla)
       changed: ["…"],       // dəyişdirilən mövcud davranışlar
       fixed:   ["…"],       // düzəldilən bug-lar
       removed: ["…"],       // silinən funksiyalar
     }

   Hər sətir qısa və istifadəçi dilində olsun (texniki jargon yox,
   "nə əldə etdi" dilində — məs. "Bildiriş panelinin arxada qalma
   xətası düzəldildi", "Marketə yeni paket əlavə olundu").

   Başqa heç nə etmə: CURRENT_VERSION avtomatik CHANGELOG[0]-dan
   götürülür, hər istifadəçi üçün ayrıca (hesaba bağlı) izlənilir,
   və tətbiq açılanda əvvəl gördüyü versiya ilə fərqli olan HƏR BİR
   buraxılış avtomatik bildiriş çubuğuna yazılır. Versiyanı əl ilə
   başqa heç bir yerdə saxlamaq/yazmaq lazım deyil.
   ========================================================= */

(() => {
  "use strict";

  /* ---------------- CHANGELOG (ən yenisi ən başda) ---------------- */
  const CHANGELOG = [
    {
      version: "2.3.0",
      date: "2026-07-15",
      title: "Söhbət faylı (Notepad) funksiyası silindi",
      added: [],
      changed: [],
      fixed: [],
      removed: [
        "Söhbətləri .txt fayla avtomatik/əl ilə yazan 'Söhbət faylı (Notepad)' funksiyası tamamilə sistemdən silindi",
      ],
    },
    {
      version: "2.2.0",
      date: "2026-07-15",
      title: "Ayarlar bölmələri yeniləndi",
      added: [
        "Ayarlar pəncərəsindəki hər bölmənin (Alətlər, Tema, Söhbət faylı, Hesab, Söhbətlər) yanına ayırd edici ikon əlavə olundu",
      ],
      changed: [
        "Ayarlar daha aydın, bölmələrə görə nizamlı görünüş aldı",
      ],
      fixed: [],
      removed: [],
    },
    {
      version: "2.1.0",
      date: "2026-07-14",
      title: "Bəxt Çarxı bildirişləri düzəldildi",
      added: [
        "Bəxt Çarxından Allote Rosh, Allote BVERO və ya Promokod qazananda bildiriş çubuğuna da mesaj gəlir",
      ],
      changed: [],
      fixed: [
        "Çarxı çevirəndə nə qazandığın barədə bildirimin görünməməsi düzəldildi",
      ],
      removed: [],
    },
    {
      version: "2.0.0",
      date: "2026-07-14",
      title: "Versiya bildirişləri sistemi",
      added: [
        "Tətbiq güncəllənəndə bildiriş çubuğunda avtomatik 'Yeni versiya' bildirişi",
      ],
      changed: [],
      fixed: [
        "Mesaj göndərildikdən sonra bildiriş panelinin mesajın altında qalması (üst-üstə düşmə) xətası",
      ],
      removed: [],
    },
  ];

  const CURRENT_VERSION = CHANGELOG[0].version;
  const STORAGE_LAST_SEEN = "allote_last_seen_version_v1";

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  function getLastSeen() {
    try { return localStorage.getItem(nsKey(STORAGE_LAST_SEEN)); } catch (_) { return null; }
  }
  function setLastSeen(v) {
    try { localStorage.setItem(nsKey(STORAGE_LAST_SEEN), v); } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function buildNotifyMessage(entry) {
    const rows = [];
    (entry.added   || []).forEach(t => rows.push(`➕ ${escapeHtml(t)}`));
    (entry.changed || []).forEach(t => rows.push(`♻️ ${escapeHtml(t)}`));
    (entry.fixed   || []).forEach(t => rows.push(`🛠️ ${escapeHtml(t)}`));
    (entry.removed || []).forEach(t => rows.push(`➖ ${escapeHtml(t)}`));
    const list = rows.length
      ? `<div class="ver-notif-list">${rows.map(r => `<div>${r}</div>`).join("")}</div>`
      : "";
    return `🚀 <strong>Yeni versiya ${escapeHtml(entry.version)}</strong> — ${escapeHtml(entry.title)}${list}`;
  }

  /* ---------------- YOXLA VƏ BİLDİR ---------------- */
  function checkForUpdate() {
    const last = getLastSeen();

    // İlk dəfə açılış (heç vaxt görməyib) — bu "güncəllənmə" deyil,
    // sakitcə cari versiyanı qeyd et, spam bildiriş göndərmə.
    if (last === null) { setLastSeen(CURRENT_VERSION); return; }
    if (last === CURRENT_VERSION) return;

    // İstifadəçinin gördüyü versiyadan bu yana buraxılan HƏR bir
    // qeydi (ən köhnədən ən yeniyə doğru) bildir.
    const lastIdx = CHANGELOG.findIndex(e => e.version === last);
    const toNotify = lastIdx === -1 ? [CHANGELOG[0]] : CHANGELOG.slice(0, lastIdx).reverse();

    toNotify.forEach(entry => {
      try {
        if (window.AllotteNotify && typeof window.AllotteNotify.push === "function") {
          window.AllotteNotify.push(buildNotifyMessage(entry));
        }
      } catch (_) {}
    });

    setLastSeen(CURRENT_VERSION);
  }

  function init() {
    checkForUpdate();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AllotteVersion = {
    CURRENT_VERSION,
    CHANGELOG,
  };
})();

/* ===== memory.js ===== */
/* =========================================================
   ALLOTE AI — MEMORY ENGINE
   Persistent, self-organizing long-term memory for Allote AI.
   Storage: localStorage. Extraction: Groq LLM (JSON mode).
   ========================================================= */

(() => {
  "use strict";

  /* ---------------- CONFIG ---------------- */
  const STORAGE_MEMORIES = "allote_memories_v1";
  const STORAGE_MEM_META = "allote_memory_meta_v1"; // { lastExtractedMsgCount: {convId: n} }

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  const CATEGORIES = {
    identity:      { label: "Şəxsiyyət",      color: "#7c6cff", icon: "user"   },
    preferences:   { label: "Zövqlər",        color: "#4fd1c5", icon: "heart"  },
    projects:      { label: "Layihələr",      color: "#4c9aff", icon: "folder" },
    skills:        { label: "Bacarıqlar",     color: "#ffb020", icon: "bolt"   },
    goals:         { label: "Məqsədlər",      color: "#ff5ca8", icon: "flag"   },
    relationships: { label: "Münasibətlər",   color: "#33d17a", icon: "users"  },
    habits:        { label: "Vərdişlər",      color: "#5ec8ff", icon: "clock"  },
  };
  const CATEGORY_KEYS = Object.keys(CATEGORIES);

  const MAX_MEMORIES_IN_CONTEXT = 24;
  const SIMILARITY_MERGE_THRESHOLD = 0.55;
  const MIN_MSGS_BEFORE_EXTRACTION = 2; // extract after every full user+ai pair

  /* ---------------- STATE ---------------- */
  let memories = [];       // in-memory cache
  let dashboardState = {
    search: "",
    category: "all",       // all | pinned | one of CATEGORY_KEYS
    sort: "importance",    // importance | recent | alpha | confidence
    view: "grid",          // grid | timeline
  };
  let editingId = null;

  /* ---------------- UTIL ---------------- */
  function uid() {
    return "mem_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }
  function now() { return Date.now(); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }
  function normalizeWords(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(w => w.length > 2);
  }
  function jaccard(a, b) {
    const sa = new Set(normalizeWords(a));
    const sb = new Set(normalizeWords(b));
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    sa.forEach(w => { if (sb.has(w)) inter++; });
    const union = sa.size + sb.size - inter;
    return union === 0 ? 0 : inter / union;
  }
  function relativeTime(ts) {
    const diff = Date.now() - ts;
    const min = 60000, hr = 3600000, day = 86400000;
    if (diff < min) return "indicə";
    if (diff < hr) return Math.floor(diff / min) + " dəq əvvəl";
    if (diff < day) return Math.floor(diff / hr) + " saat əvvəl";
    if (diff < day * 30) return Math.floor(diff / day) + " gün əvvəl";
    return new Date(ts).toLocaleDateString("az-AZ");
  }

  /* ---------------- PERSISTENCE ---------------- */
  function loadMemories() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_MEMORIES));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }
  function saveMemories() {
    try { localStorage.setItem(nsKey(STORAGE_MEMORIES), JSON.stringify(memories)); } catch (_) {}
  }
  function loadMeta() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_MEM_META));
      return raw ? JSON.parse(raw) : {};
    } catch (_) { return {}; }
  }
  function saveMeta(meta) {
    try { localStorage.setItem(nsKey(STORAGE_MEM_META), JSON.stringify(meta)); } catch (_) {}
  }

  /* ---------------- CORE CRUD ---------------- */
  function findSimilar(category, content) {
    let best = null, bestScore = 0;
    for (const m of memories) {
      if (m.category !== category) continue;
      const score = jaccard(m.content, content);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return bestScore >= SIMILARITY_MERGE_THRESHOLD ? best : null;
  }

  function computeConnections(mem) {
    const words = new Set(normalizeWords(mem.content).concat(mem.tags || []));
    const links = [];
    for (const other of memories) {
      if (other.id === mem.id || other.category === mem.category) continue;
      const otherWords = new Set(normalizeWords(other.content).concat(other.tags || []));
      let overlap = 0;
      words.forEach(w => { if (otherWords.has(w)) overlap++; });
      if (overlap >= 2) links.push({ id: other.id, score: overlap });
    }
    return links.sort((a, b) => b.score - a.score).slice(0, 5).map(l => l.id);
  }

  function addOrMergeMemory(partial) {
    const category = CATEGORY_KEYS.includes(partial.category) ? partial.category : "identity";
    const content = (partial.content || "").trim();
    if (!content) return null;
    const importance = clamp(Math.round(partial.importance ?? 5), 1, 10);
    const confidence = clamp(partial.confidence ?? 0.7, 0, 1);
    const tags = Array.isArray(partial.tags) ? partial.tags.slice(0, 8) : [];

    const existing = findSimilar(category, content);
    if (existing) {
      // merge: keep the richer/longer description, reinforce confidence & importance
      existing.content = content.length > existing.content.length ? content : existing.content;
      existing.confidence = clamp(existing.confidence + (1 - existing.confidence) * 0.35, 0, 1);
      existing.importance = clamp(Math.round((existing.importance + importance) / 2) + 1, 1, 10);
      existing.updatedAt = now();
      existing.mergeCount = (existing.mergeCount || 1) + 1;
      existing.tags = Array.from(new Set([...(existing.tags || []), ...tags])).slice(0, 8);
      existing.connections = computeConnections(existing);
      saveMemories();
      return existing;
    }

    const mem = {
      id: uid(),
      category,
      content,
      importance,
      confidence,
      pinned: false,
      tags,
      mergeCount: 1,
      createdAt: now(),
      updatedAt: now(),
      connections: [],
      sourceConvId: partial.sourceConvId || null,
    };
    mem.connections = computeConnections(mem);
    memories.push(mem);
    saveMemories();
    return mem;
  }

  function updateMemory(id, patch) {
    const mem = memories.find(m => m.id === id);
    if (!mem) return;
    Object.assign(mem, patch, { updatedAt: now() });
    mem.importance = clamp(Math.round(mem.importance), 1, 10);
    mem.confidence = clamp(mem.confidence, 0, 1);
    mem.connections = computeConnections(mem);
    saveMemories();
  }

  function deleteMemory(id) {
    memories = memories.filter(m => m.id !== id);
    memories.forEach(m => { m.connections = (m.connections || []).filter(cid => cid !== id); });
    saveMemories();
  }

  function togglePin(id) {
    const mem = memories.find(m => m.id === id);
    if (!mem) return;
    mem.pinned = !mem.pinned;
    mem.updatedAt = now();
    saveMemories();
  }

  function deleteAllMemories() {
    memories = [];
    saveMemories();
  }

  /* ---------------- CONTEXT INJECTION ---------------- */
  function buildContextString() {
    if (!memories.length) return "";
    const sorted = [...memories].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.importance * b.confidence) - (a.importance * a.confidence);
    }).slice(0, MAX_MEMORIES_IN_CONTEXT);

    const byCat = {};
    sorted.forEach(m => {
      (byCat[m.category] = byCat[m.category] || []).push(m);
    });

    let out = "İSTİFADƏÇİ HAQQINDA UZUNMÜDDƏTLİ YADDAŞ (öncəki söhbətlərdən toplanıb, təbii şəkildə istifadə et, sadalama):\n";
    CATEGORY_KEYS.forEach(cat => {
      if (!byCat[cat]) return;
      out += `[${CATEGORIES[cat].label}] `;
      out += byCat[cat].map(m => m.content).join("; ");
      out += "\n";
    });
    return out.trim();
  }

  /* ---------------- EXTRACTION (LLM-driven) ---------------- */
  async function extractFromExchange(userText, aiText, convId) {
    if (typeof ALLOTE_CONFIG === "undefined") return;
    const key = (ALLOTE_CONFIG.GROQ_API_KEY || "").trim();
    if (!key) return;

    const meta = loadMeta();
    meta[convId] = (meta[convId] || 0) + 1;
    saveMeta(meta);
    if (meta[convId] % MIN_MSGS_BEFORE_EXTRACTION !== 0) return; // extract every other pair

    const extractionPrompt =
`Sən bir yaddaş çıxarma mühərrikisən. Aşağıdakı istifadəçi/AI dialoqundan istifadəçi haqqında UZUNMÜDDƏTLİ, gələcəkdə faydalı ola biləcək faktları çıxar.
Yalnız aşağıdakı kateqoriyalardan istifadə et: identity, preferences, projects, skills, goals, relationships, habits.
Hər fakt üçün: category, content (qısa, konkret, 3-ci şəxs kimi yaz, məs: "React və Tailwind ilə frontend layihələri qurur"), importance (1-10, nə qədər vacib/dəyişməz), confidence (0-1, nə qədər əmin), tags (1-4 açar söz).
Yalnız HƏQİQƏTƏN uzunmüddətli əhəmiyyəti olan şeyləri çıxar (ad, peşə, dil seçimləri, layihələr, məqsədlər, vərdişlər, maraqlar). Səthi, keçici və ya bir dəfəlik detalları ÇIXARMA.
Əgər heç bir uzunmüddətli fakt yoxdursa, boş massiv qaytar.
YALNIZ JSON qaytar, başqa heç nə: {"memories":[{"category":"...","content":"...","importance":N,"confidence":N,"tags":["..."]}]}

DİALOQ:
İstifadəçi: ${userText}
Allote AI: ${aiText}`;

    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: ALLOTE_CONFIG.GROQ_MODEL || "openai/gpt-oss-120b",
          messages: [
            { role: "system", content: "Sən sadəcə JSON qaytaran bir yaddaş çıxarma alətisən. Heç vaxt izah, şərh və ya markdown code-fence əlavə etmə." },
            { role: "user", content: extractionPrompt },
          ],
          temperature: 0.2,
          max_tokens: 700,
          response_format: { type: "json_object" },
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      let raw = data?.choices?.[0]?.message?.content?.trim() || "";
      raw = raw.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
      let parsed;
      try { parsed = JSON.parse(raw); } catch (_) { return; }
      const list = Array.isArray(parsed?.memories) ? parsed.memories : [];
      let addedCount = 0, mergedCount = 0;
      list.forEach(item => {
        if (!item || !item.content) return;
        const before = memories.length;
        const result = addOrMergeMemory({ ...item, sourceConvId: convId });
        if (result) {
          if (memories.length > before) addedCount++; else mergedCount++;
        }
      });
      if (addedCount || mergedCount) {
        notifyMemoryActivity(addedCount, mergedCount);
        if (isDashboardOpen()) renderDashboard();
      }
    } catch (_) {
      // fail silently — memory extraction should never break chat
    }
  }

  function notifyMemoryActivity(added, merged) {
    const el = document.getElementById("memoryToast");
    if (!el) return;
    let msg = "";
    if (added) msg += `🧠 ${added} yeni xatirə`;
    if (merged) msg += (msg ? " · " : "") + `${merged} yeniləndi`;
    if (!msg) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("is-show"), 2600);
  }

  /* ---------------- IMPORT / EXPORT ---------------- */
  function exportMemories() {
    const blob = new Blob([JSON.stringify({ exportedAt: now(), memories }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `allote-memories-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importMemoriesFromText(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (_) { return { ok: false, count: 0 }; }
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.memories) ? parsed.memories : null;
    if (!list) return { ok: false, count: 0 };
    let count = 0;
    list.forEach(item => {
      if (!item || !item.content || !item.category) return;
      addOrMergeMemory(item);
      count++;
    });
    return { ok: true, count };
  }

  /* ================================================================
     DASHBOARD UI
     ================================================================ */
  function isDashboardOpen() {
    const overlay = document.getElementById("memoryOverlay");
    return overlay && overlay.classList.contains("is-open");
  }

  function iconSvg(name) {
    const icons = {
      user: '<path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
      heart: '<path d="M12 20s-7-4.35-9.5-8.8C.8 8 2.3 4.8 5.6 4.2c2-.36 3.7.6 4.9 2.3 1.2-1.7 2.9-2.66 4.9-2.3 3.3.6 4.8 3.8 3.1 7-2.5 4.45-9.5 8.8-9.5 8.8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      folder: '<path d="M3 7a1.5 1.5 0 0 1 1.5-1.5h4.4l1.8 2.1H19.5A1.5 1.5 0 0 1 21 9.1V17a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      flag: '<path d="M5 21V4m0 1.5 12 3.5-12 3.5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
      users: '<circle cx="8.5" cy="8" r="3.2" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="9.5" r="2.4" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 20a6 6 0 0 1 12 0M13.6 14a5 5 0 0 1 7.9 4.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
      clock: '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    };
    return icons[name] || icons.user;
  }

  function statsHtml() {
    const total = memories.length;
    const avgConf = total ? Math.round((memories.reduce((s, m) => s + m.confidence, 0) / total) * 100) : 0;
    const pinned = memories.filter(m => m.pinned).length;
    return `
      <div class="mem-stat"><span class="mem-stat__num">${total}</span><span class="mem-stat__label">Ümumi</span></div>
      <div class="mem-stat"><span class="mem-stat__num">${pinned}</span><span class="mem-stat__label">Sancaqlı</span></div>
      <div class="mem-stat"><span class="mem-stat__num">${avgConf}%</span><span class="mem-stat__label">Orta əminlik</span></div>
    `;
  }

  function filteredSortedMemories() {
    let list = [...memories];
    if (dashboardState.category === "pinned") list = list.filter(m => m.pinned);
    else if (dashboardState.category !== "all") list = list.filter(m => m.category === dashboardState.category);

    if (dashboardState.search.trim()) {
      const q = dashboardState.search.trim().toLowerCase();
      list = list.filter(m =>
        m.content.toLowerCase().includes(q) ||
        (m.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }

    switch (dashboardState.sort) {
      case "recent": list.sort((a, b) => b.updatedAt - a.updatedAt); break;
      case "alpha": list.sort((a, b) => a.content.localeCompare(b.content, "az")); break;
      case "confidence": list.sort((a, b) => b.confidence - a.confidence); break;
      default: list.sort((a, b) => (b.pinned - a.pinned) || (b.importance - a.importance));
    }
    return list;
  }

  function memoryCardHtml(m) {
    const cat = CATEGORIES[m.category] || CATEGORIES.identity;
    const connCount = (m.connections || []).length;
    const isEditing = editingId === m.id;
    return `
      <div class="mem-card" data-id="${m.id}" style="--cat-color:${cat.color}">
        <div class="mem-card__top">
          <span class="mem-badge">
            <svg viewBox="0 0 24 24" fill="none">${iconSvg(cat.icon)}</svg>
            ${cat.label}
          </span>
          <div class="mem-card__actions">
            <button class="mem-icon-btn ${m.pinned ? "is-active" : ""}" data-action="pin" title="Sancaqla" aria-label="Sancaqla">
              <svg viewBox="0 0 24 24" fill="${m.pinned ? "currentColor" : "none"}"><path d="M12 2.5 14 9l6 1-4.5 4.2L16.7 21 12 17.8 7.3 21l1.2-6.8L4 10l6-1 2-6.5Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
            </button>
            <button class="mem-icon-btn" data-action="edit" title="Redaktə et" aria-label="Redaktə et">
              <svg viewBox="0 0 24 24" fill="none"><path d="m15 4 5 5-11 11H4v-5L15 4Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
            </button>
            <button class="mem-icon-btn mem-icon-btn--danger" data-action="delete" title="Sil" aria-label="Sil">
              <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 .7 12a2 2 0 0 0 2 1.9h4.6a2 2 0 0 0 2-1.9L17 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </div>

        ${isEditing ? `
          <textarea class="mem-card__edit-input" data-edit-input>${escapeHtml(m.content)}</textarea>
          <div class="mem-card__edit-actions">
            <button class="mem-mini-btn" data-action="save-edit">Yadda saxla</button>
            <button class="mem-mini-btn mem-mini-btn--ghost" data-action="cancel-edit">İmtina</button>
          </div>
        ` : `<p class="mem-card__content">${escapeHtml(m.content)}</p>`}

        <div class="mem-card__bars">
          <div class="mem-bar" title="Vacibliq">
            <span class="mem-bar__label">Vacibliq</span>
            <div class="mem-bar__track"><div class="mem-bar__fill" style="width:${m.importance * 10}%"></div></div>
          </div>
          <div class="mem-bar" title="Əminlik">
            <span class="mem-bar__label">Əminlik</span>
            <div class="mem-bar__track"><div class="mem-bar__fill mem-bar__fill--alt" style="width:${Math.round(m.confidence * 100)}%"></div></div>
          </div>
        </div>

        ${(m.tags && m.tags.length) ? `<div class="mem-tags">${m.tags.map(t => `<span class="mem-tag">#${escapeHtml(t)}</span>`).join("")}</div>` : ""}

        <div class="mem-card__meta">
          <span title="Yaradılıb">✦ ${relativeTime(m.createdAt)}</span>
          <span title="Yenilənib">↻ ${relativeTime(m.updatedAt)}</span>
          ${connCount ? `<span class="mem-card__conn" title="Əlaqəli xatirələr">⌁ ${connCount} əlaqə</span>` : ""}
        </div>
      </div>
    `;
  }

  function timelineHtml(list) {
    const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
    let lastDay = "";
    let html = "";
    sorted.forEach(m => {
      const day = new Date(m.createdAt).toLocaleDateString("az-AZ", { day: "2-digit", month: "long", year: "numeric" });
      if (day !== lastDay) {
        html += `<div class="mem-timeline__day">${day}</div>`;
        lastDay = day;
      }
      const cat = CATEGORIES[m.category] || CATEGORIES.identity;
      html += `
        <div class="mem-timeline__item" data-id="${m.id}" style="--cat-color:${cat.color}">
          <div class="mem-timeline__dot"></div>
          <div class="mem-timeline__body">
            <span class="mem-badge mem-badge--sm"><svg viewBox="0 0 24 24" fill="none">${iconSvg(cat.icon)}</svg>${cat.label}</span>
            <p>${escapeHtml(m.content)}</p>
            <span class="mem-timeline__time">${new Date(m.createdAt).toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        </div>
      `;
    });
    return html || emptyStateHtml();
  }

  function emptyStateHtml() {
    return `
      <div class="mem-empty">
        <svg viewBox="0 0 24 24" fill="none" width="46" height="46"><path d="M12 2.5a5.5 5.5 0 0 0-5.5 5.5c0 1.6.7 2.9 1.6 3.9-.9.6-1.6 1.7-1.6 3.1a3.5 3.5 0 0 0 3.5 3.5h4a3.5 3.5 0 0 0 3.5-3.5c0-1.4-.7-2.5-1.6-3.1.9-1 1.6-2.3 1.6-3.9A5.5 5.5 0 0 0 12 2.5Z" stroke="currentColor" stroke-width="1.4"/></svg>
        <p>Hələ heç bir xatirə yoxdur. Allote ilə danışdıqca burada avtomatik toplanacaq.</p>
      </div>
    `;
  }

  function categoryChipsHtml() {
    const counts = {};
    memories.forEach(m => { counts[m.category] = (counts[m.category] || 0) + 1; });
    const pinnedCount = memories.filter(m => m.pinned).length;
    let html = `<button class="mem-chip ${dashboardState.category === "all" ? "is-active" : ""}" data-cat="all">Hamısı <em>${memories.length}</em></button>`;
    html += `<button class="mem-chip ${dashboardState.category === "pinned" ? "is-active" : ""}" data-cat="pinned">📌 Sancaqlı <em>${pinnedCount}</em></button>`;
    CATEGORY_KEYS.forEach(key => {
      const cat = CATEGORIES[key];
      const c = counts[key] || 0;
      html += `<button class="mem-chip ${dashboardState.category === key ? "is-active" : ""}" data-cat="${key}" style="--cat-color:${cat.color}">
        <svg viewBox="0 0 24 24" fill="none">${iconSvg(cat.icon)}</svg>${cat.label} <em>${c}</em>
      </button>`;
    });
    return html;
  }

  function renderDashboard() {
    const statsEl = document.getElementById("memStats");
    const chipsEl = document.getElementById("memChips");
    const bodyEl = document.getElementById("memBody");
    if (!statsEl || !chipsEl || !bodyEl) return;

    statsEl.innerHTML = statsHtml();
    chipsEl.innerHTML = categoryChipsHtml();

    const list = filteredSortedMemories();
    if (dashboardState.view === "timeline") {
      bodyEl.className = "mem-body mem-body--timeline";
      bodyEl.innerHTML = timelineHtml(list);
    } else {
      bodyEl.className = "mem-body mem-body--grid";
      bodyEl.innerHTML = list.length ? list.map(memoryCardHtml).join("") : emptyStateHtml();
    }

    bindCardEvents();
  }

  function bindCardEvents() {
    document.querySelectorAll(".mem-card").forEach(card => {
      const id = card.dataset.id;
      card.querySelectorAll("[data-action]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const action = btn.dataset.action;
          if (action === "pin") { togglePin(id); renderDashboard(); }
          if (action === "delete") {
            if (confirm("Bu xatirəni silmək istəyirsən?")) { deleteMemory(id); renderDashboard(); }
          }
          if (action === "edit") { editingId = id; renderDashboard(); }
          if (action === "cancel-edit") { editingId = null; renderDashboard(); }
          if (action === "save-edit") {
            const ta = card.querySelector("[data-edit-input]");
            const val = ta ? ta.value.trim() : "";
            if (val) updateMemory(id, { content: val });
            editingId = null;
            renderDashboard();
          }
        });
      });
    });
  }

  function bindDashboardChrome() {
    const overlay = document.getElementById("memoryOverlay");
    const closeBtn = document.getElementById("closeMemory");
    const searchInput = document.getElementById("memSearch");
    const sortSelect = document.getElementById("memSort");
    const viewGridBtn = document.getElementById("memViewGrid");
    const viewTimelineBtn = document.getElementById("memViewTimeline");
    const exportBtn = document.getElementById("memExport");
    const importBtn = document.getElementById("memImportBtn");
    const importInput = document.getElementById("memImportInput");
    const clearAllBtn = document.getElementById("memClearAll");
    const addBtn = document.getElementById("memAddBtn");
    const chipsEl = document.getElementById("memChips");

    closeBtn.addEventListener("click", closeDashboard);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeDashboard(); });

    searchInput.addEventListener("input", () => {
      dashboardState.search = searchInput.value;
      renderDashboard();
    });
    sortSelect.addEventListener("change", () => {
      dashboardState.sort = sortSelect.value;
      renderDashboard();
    });
    viewGridBtn.addEventListener("click", () => {
      dashboardState.view = "grid";
      viewGridBtn.classList.add("is-active");
      viewTimelineBtn.classList.remove("is-active");
      renderDashboard();
    });
    viewTimelineBtn.addEventListener("click", () => {
      dashboardState.view = "timeline";
      viewTimelineBtn.classList.add("is-active");
      viewGridBtn.classList.remove("is-active");
      renderDashboard();
    });
    chipsEl.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-cat]");
      if (!chip) return;
      dashboardState.category = chip.dataset.cat;
      renderDashboard();
    });
    exportBtn.addEventListener("click", exportMemories);
    importBtn.addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", async () => {
      const file = importInput.files[0];
      if (!file) return;
      const text = await file.text();
      const result = importMemoriesFromText(text);
      importInput.value = "";
      if (result.ok) {
        notifyMemoryActivity(result.count, 0);
        renderDashboard();
      } else {
        alert("Fayl düzgün formatda deyil.");
      }
    });
    clearAllBtn.addEventListener("click", () => {
      if (!memories.length) return;
      if (confirm("BÜTÜN xatirələr həmişəlik silinsin? Bu geri qaytarıla bilməz.")) {
        deleteAllMemories();
        renderDashboard();
      }
    });
    addBtn.addEventListener("click", () => {
      const content = prompt("Yeni xatirə (məs: \"React və Node.js ilə işləyir\"):");
      if (!content || !content.trim()) return;
      const category = prompt(
        "Kateqoriya seç: " + CATEGORY_KEYS.map(k => `${k} (${CATEGORIES[k].label})`).join(", "),
        "identity"
      );
      const finalCat = CATEGORY_KEYS.includes((category || "").trim()) ? category.trim() : "identity";
      addOrMergeMemory({ category: finalCat, content: content.trim(), importance: 6, confidence: 0.9 });
      renderDashboard();
    });
  }

  function openDashboard() {
    const overlay = document.getElementById("memoryOverlay");
    if (!overlay) return;
    overlay.classList.add("is-open");
    renderDashboard();
  }
  function closeDashboard() {
    const overlay = document.getElementById("memoryOverlay");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    editingId = null;
  }

  /* ---------------- INIT ---------------- */
  function init() {
    memories = loadMemories();
    const memoryBtn = document.getElementById("memoryBtn");
    if (memoryBtn) memoryBtn.addEventListener("click", openDashboard);
    if (document.getElementById("memoryOverlay")) bindDashboardChrome();
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDashboard();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* ---------------- PUBLIC API ---------------- */
  window.AllotteMemory = {
    extractFromExchange,
    buildContextString,
    openDashboard,
    closeDashboard,
    get count() { return memories.length; },
  };
})();

/* ===== image.js ===== */
/* =========================================================
   ALLOTE AI — ŞƏKİL DÜZƏLTMƏ MODULU
   Slash-komanda ilə (/şəkil, /image, /resim ...) prompt yazılanda
   şəkil generasiya edir, animasiyalı gözləmə göstərir, nəticəni
   söhbətə mesaj kimi yerləşdirir, yükləmə/böyütmə imkanı verir
   və prompt+şəkli aktiv söhbətin yaddaşında saxlayır.
   ========================================================= */

(() => {
  "use strict";

  /* ---------------- SLASH TRIGGER SÖZLƏRİ (AZ / TR / EN) ---------------- */
  const TRIGGERS = [
    "şəkil", "sekil", "şekil", "resim", "görüntü", "goruntu",
    "image", "picture", "img", "draw", "generate",
  ];

  function isImageCommand(raw) {
    const t = raw.trim();
    if (!t.startsWith("/")) return null;
    const spaceIdx = t.indexOf(" ");
    const cmd = (spaceIdx === -1 ? t.slice(1) : t.slice(1, spaceIdx)).toLowerCase();
    if (!TRIGGERS.includes(cmd)) return null;
    const prompt = spaceIdx === -1 ? "" : t.slice(spaceIdx + 1).trim();
    return { cmd, prompt };
  }

  /* ---------------- IMAGE GENERATION (pollinations.ai — key tələb etmir) ---------------- */
  function buildImageUrl(prompt, seed) {
    const cleaned = encodeURIComponent(prompt.trim());
    const s = seed || Math.floor(Math.random() * 1e9);
    return `https://image.pollinations.ai/prompt/${cleaned}?width=1024&height=1024&seed=${s}&nologo=true`;
  }

  function preloadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => reject(new Error("IMG_LOAD_FAIL"));
      img.src = url;
    });
  }

  /* ---------------- MİN. GÖZLƏMƏ (Loading animasyası azı X ms görünsün) ---------------- */
  async function withMinDelay(promise, ms) {
    const start = Date.now();
    try {
      const result = await promise;
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      return result;
    } catch (err) {
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      throw err;
    }
  }

  async function generateImage(prompt) {
    const seed = Math.floor(Math.random() * 1e9);
    const url = buildImageUrl(prompt, seed);
    await preloadImage(url);
    return { url, seed };
  }

  /* ---------------- UI: LOADING CARD ---------------- */
  function buildLoadingCard(prompt) {
    const wrap = document.createElement("div");
    wrap.className = "img-card img-card--loading";
    wrap.innerHTML = `
      <div class="img-card__scene" aria-hidden="true">
        <div class="img-card__ring"></div>
        <div class="img-card__ring img-card__ring--2"></div>
        <svg class="img-card__spark" viewBox="0 0 24 24" fill="none">
          <path d="M12 2.5 13.9 9l6.6 1.9-6.6 1.9L12 19.4 10.1 12.8 3.5 10.9l6.6-1.9L12 2.5Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
        </svg>
      </div>
      <p class="img-card__status">Şəkil düzəldilir<span class="img-dots"><span>.</span><span>.</span><span>.</span></span></p>
      <p class="img-card__prompt">${escapeHtml(prompt)}</p>
    `;
    return wrap;
  }

  function swapToResult(cardEl, prompt, url) {
    cardEl.classList.remove("img-card--loading");
    cardEl.classList.add("img-card--done");
    cardEl.innerHTML = `
      <div class="img-card__frame">
        <img src="${url}" alt="${escapeHtml(prompt)}" class="img-card__img" loading="lazy">
      </div>
      <p class="img-card__prompt img-card__prompt--done">${escapeHtml(prompt)}</p>
      <div class="img-card__actions">
        <button type="button" class="img-btn" data-img-download title="Yüklə" aria-label="Yüklə">
          <svg viewBox="0 0 24 24" fill="none"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Yüklə
        </button>
        <button type="button" class="img-btn" data-img-zoom title="Böyüt" aria-label="Böyüt">
          <svg viewBox="0 0 24 24" fill="none"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="m20 20-4.3-4.3M8.3 10.5h4.4M10.5 8.3v4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          Böyüt
        </button>
      </div>
    `;
    bindCardActions(cardEl, prompt, url);
  }

  function swapToError(cardEl, prompt) {
    cardEl.classList.remove("img-card--loading");
    cardEl.classList.add("img-card--error");
    cardEl.innerHTML = `
      <div class="img-card__scene img-card__scene--error" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" width="30" height="30"><path d="M12 8v5M12 16.2v.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="9.3" stroke="currentColor" stroke-width="1.6"/></svg>
      </div>
      <p class="img-card__status img-card__status--error">Şəkil düzəldilə bilmədi. Bir az sonra yenidən cəhd et.</p>
      <p class="img-card__prompt">${escapeHtml(prompt)}</p>
    `;
  }

  function bindCardActions(cardEl, prompt, url) {
    const dlBtn = cardEl.querySelector("[data-img-download]");
    const zoomBtn = cardEl.querySelector("[data-img-zoom]");
    if (dlBtn) dlBtn.addEventListener("click", () => downloadImage(url, prompt));
    if (zoomBtn) zoomBtn.addEventListener("click", () => openLightbox(url, prompt));
    const imgEl = cardEl.querySelector(".img-card__img");
    if (imgEl) imgEl.addEventListener("click", () => openLightbox(url, prompt));
  }

  async function downloadImage(url, prompt) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safe = prompt.replace(/[^\p{L}\p{N}\- ]/gu, "").trim().slice(0, 40) || "sekil";
      a.href = objUrl;
      a.download = `allote-${safe}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch (_) {
      window.open(url, "_blank");
    }
  }

  /* ---------------- LIGHTBOX ---------------- */
  let lightboxEl = null;
  function ensureLightbox() {
    if (lightboxEl) return lightboxEl;
    lightboxEl = document.createElement("div");
    lightboxEl.className = "img-lightbox";
    lightboxEl.innerHTML = `
      <button type="button" class="img-lightbox__close" aria-label="Bağla">
        <svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
      <img class="img-lightbox__img" src="" alt="">
      <div class="img-lightbox__bar">
        <button type="button" class="img-btn img-btn--light" data-lb-download>
          <svg viewBox="0 0 24 24" fill="none"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Yüklə
        </button>
      </div>
    `;
    document.body.appendChild(lightboxEl);
    lightboxEl.addEventListener("click", (e) => {
      if (e.target === lightboxEl) closeLightbox();
    });
    lightboxEl.querySelector(".img-lightbox__close").addEventListener("click", closeLightbox);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && lightboxEl.classList.contains("is-open")) closeLightbox();
    });
    return lightboxEl;
  }
  function openLightbox(url, prompt) {
    const el = ensureLightbox();
    el.querySelector(".img-lightbox__img").src = url;
    el.querySelector(".img-lightbox__img").alt = prompt;
    const dlBtn = el.querySelector("[data-lb-download]");
    dlBtn.onclick = () => downloadImage(url, prompt);
    el.classList.add("is-open");
    document.body.classList.add("no-scroll");
  }
  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  /* ---------------- SLASH MENU (inputun üstündə) ---------------- */
  const SLASH_ITEMS = [
    {
      cmd: "şəkil",
      title: "Şəkil düzəlt",
      desc: "Yazdığın təsvirdən şəkil yaradır",
      icon: `<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" stroke-width="1.7"/><circle cx="8.5" cy="9.5" r="1.6" stroke="currentColor" stroke-width="1.5"/><path d="m5 17 4.5-4.8a1.7 1.7 0 0 1 2.5 0L15 15.3l1-1.1a1.7 1.7 0 0 1 2.5 0L21 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    },
    {
      cmd: "kod",
      title: "Kod yaz",
      desc: "Peşəkar, işlək kod — VS Code görünüşündə, kopyala düyməli",
      icon: `<svg viewBox="0 0 24 24" fill="none"><path d="m8.5 8-4.2 4 4.2 4M15.5 8l4.2 4-4.2 4M13.2 5.5l-2.4 13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    },
  ];

  let slashMenuEl = null;
  let input = null;

  function ensureSlashMenu() {
    if (slashMenuEl) return slashMenuEl;
    slashMenuEl = document.createElement("div");
    slashMenuEl.className = "slash-menu";
    slashMenuEl.innerHTML = SLASH_ITEMS.map(it => `
      <button type="button" class="slash-item" data-slash-cmd="${it.cmd}">
        <span class="slash-item__icon">${it.icon}</span>
        <span class="slash-item__text">
          <span class="slash-item__title">${it.title}</span>
          <span class="slash-item__desc">${it.desc}</span>
        </span>
        <span class="slash-item__tag">/${it.cmd}</span>
      </button>
    `).join("");
    const composerBar = document.querySelector(".composer__bar");
    const composer = document.querySelector(".composer");
    if (composer) composer.insertBefore(slashMenuEl, composerBar);

    slashMenuEl.querySelectorAll("[data-slash-cmd]").forEach(btn => {
      btn.addEventListener("click", () => {
        const cmd = btn.dataset.slashCmd;
        input.value = `/${cmd} `;
        input.focus();
        input.dispatchEvent(new Event("input"));
        hideSlashMenu();
      });
    });
    return slashMenuEl;
  }

  function showSlashMenu() {
    ensureSlashMenu().classList.add("is-open");
  }
  function hideSlashMenu() {
    if (slashMenuEl) slashMenuEl.classList.remove("is-open");
  }

  function bindSlashTrigger() {
    input = document.getElementById("messageInput");
    if (!input) return;
    ensureSlashMenu();
    input.addEventListener("input", () => {
      const v = input.value;
      if (v === "/" || (v.startsWith("/") && !v.includes(" ") && v.length <= 12)) {
        showSlashMenu();
      } else {
        hideSlashMenu();
      }
    });
    input.addEventListener("blur", () => setTimeout(hideSlashMenu, 150));
    document.addEventListener("click", (e) => {
      if (slashMenuEl && !slashMenuEl.contains(e.target) && e.target !== input) hideSlashMenu();
    });
  }

  /* ---------------- CHAT INTEGRATION ---------------- */
  // script.js tərəfindən çağırılır: mesaj göndərilməzdən əvvəl komanda yoxlanır.
  // true qaytarsa — normal Groq axını dayandırılmalıdır (image.js özü idarə edir).
  async function handleSend(rawText, conv, helpers) {
    const parsed = isImageCommand(rawText);
    if (!parsed) return false;
    const prompt = parsed.prompt;

    helpers.addUserMessage(rawText);

    if (!prompt) {
      helpers.addAssistantMessage("Şəkil üçün nə istədiyini də yaz, məs: `/şəkil qar dağının üstündə gün doğuşu`");
      return true;
    }

    const chatInner = document.getElementById("chatInner");
    if (chatInner.querySelector(".welcome")) chatInner.innerHTML = "";

    const msgWrap = document.createElement("div");
    msgWrap.className = "msg msg--ai";
    msgWrap.innerHTML = `<img src="menu.jpg" alt="Allote AI" class="logo-img logo-img--msg is-thinking">`;
    const bubble = document.createElement("div");
    bubble.className = "msg__bubble msg__bubble--img";
    const card = buildLoadingCard(prompt);
    bubble.appendChild(card);
    msgWrap.appendChild(bubble);
    chatInner.appendChild(msgWrap);
    helpers.scrollToBottom();

    // yaddaşda mesaj obyekti kimi saxlanılan struktur
    const imgMsg = {
      role: "assistant",
      content: `[şəkil]: ${prompt}`,
      image: { prompt, url: null, status: "loading" },
    };
    conv.messages.push(imgMsg);
    helpers.persist();

    try { if (window.AllotteSound) window.AllotteSound.play("loading", { loop: true }); } catch (_) {}

    try {
      const { url } = await withMinDelay(generateImage(prompt), 6000);
      msgWrap.querySelector(".logo-img").classList.remove("is-thinking");
      swapToResult(card, prompt, url);
      imgMsg.image.url = url;
      imgMsg.image.status = "done";
      helpers.persist();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("success"); } } catch (_) {}
    } catch (_) {
      msgWrap.querySelector(".logo-img").classList.remove("is-thinking");
      swapToError(card, prompt);
      imgMsg.image.status = "error";
      helpers.persist();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("error"); } } catch (_) {}
    }

    return true;
  }

  // Söhbət tarixçəsini render edərkən (renderActiveConversation) şəkil mesajlarını göstərmək üçün
  function renderStoredMessage(m) {
    if (!m.image) return null;
    const wrap = document.createElement("div");
    wrap.className = "msg msg--ai";
    wrap.style.animation = "none";
    const avatar = document.createElement("img");
    avatar.src = "menu.jpg";
    avatar.alt = "Allote AI";
    avatar.className = "logo-img logo-img--msg";
    wrap.appendChild(avatar);

    const bubble = document.createElement("div");
    bubble.className = "msg__bubble msg__bubble--img";

    if (m.image.status === "done" && m.image.url) {
      const card = document.createElement("div");
      card.className = "img-card img-card--done";
      swapToResult(card, m.image.prompt, m.image.url);
      bubble.appendChild(card);
    } else if (m.image.status === "error") {
      const card = document.createElement("div");
      card.className = "img-card";
      swapToError(card, m.image.prompt);
      bubble.appendChild(card);
    } else {
      const card = buildLoadingCard(m.image.prompt);
      bubble.appendChild(card);
    }
    wrap.appendChild(bubble);
    return wrap;
  }

  document.addEventListener("DOMContentLoaded", bindSlashTrigger);
  if (document.readyState !== "loading") bindSlashTrigger();

  window.AllotteImage = {
    isImageCommand,
    handleSend,
    renderStoredMessage,
  };
})();

/* ===== plans.js ===== */
/* =========================================================
   ALLOTE AI — KOD PAKETLƏRİ + BƏXT ÇARXI MODULU
   ---------------------------------------------------------
   Yalnız "/kod" (kod yazma) axınına aiddir, normal söhbətə
   TOXUNMUR.

   3 paket:
     1) Allote Okush  — Pulsuz, həmişə açıq, amma ən sadə səviyyə.
     2) Allote Rosh    — Peşəkar kod, gündə 5 istifadə.
     3) Allote BVERO   — Max səviyyə, gündə 3 istifadə, Rosh-dan
                          qat-qat güclü.

   Rosh və BVERO yalnız Promokod + Bəxt Çarxı vasitəsilə,
   müvəqqəti (6 gün / 3 gün) olaraq qazanılır. Çarxın nadir
   (18%) mükafatı isə tamamilə yeni, unikal bir promokod yaradır
   və qazanana 1-10 gün arası TAM LİMİTSİZ giriş verir.
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_PLAN_STATE = "allote_plan_state_v1";
  const STORAGE_ADMIN_PLAN = "allote_admin_selected_plan_v1";
  const ADMIN_PLAN_IDS = ["okush", "rosh", "bvero", "unlimited"];

  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  // Yalnız "admin" hesabı ilə giriş edilibsə true — Rosh/BVERO/Limitsiz paketlərə
  // gündəlik məhdudiyyət olmadan sərbəst giriş üçün istifadə olunur.
  function isAdminActive() {
    try { return !!(window.AllotteAuth && window.AllotteAuth.isAdmin && window.AllotteAuth.isAdmin()); } catch (_) { return false; }
  }

  // Admin inputun yuxarısındakı seçicidən hansı paketi (Okush/Rosh/BVERO/Limitsiz)
  // sınamaq istədiyini seçir — bu seçim yalnız admin hesabı üçün localStorage-da saxlanılır.
  function getAdminSelectedPlanId() {
    try {
      const v = localStorage.getItem(nsKey(STORAGE_ADMIN_PLAN));
      if (v && ADMIN_PLAN_IDS.includes(v)) return v;
    } catch (_) {}
    return "unlimited";
  }
  function setAdminSelectedPlanId(id) {
    if (!ADMIN_PLAN_IDS.includes(id)) return;
    try { localStorage.setItem(nsKey(STORAGE_ADMIN_PLAN), id); } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }
  function dateStrOffset(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  /* ---------------- HƏR GÜN AVTOMATİK DƏYİŞƏN PROMOKOD ----------------
     Kod, "seed" (index.html-də PROMO_CODE_SEED) + tarixdən deterministik
     şəkildə hesablanır — server olmadan da hər gün fərqli, amma
     təkrarlanan (eyni gün üçün həmişə eyni) kod çıxarır. */
  function cyrb53(str, seed) {
    let h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function getSeed() {
    try {
      const s = (window.ALLOTE_CONFIG && ALLOTE_CONFIG.PROMO_CODE_SEED || "").trim();
      if (s) return s;
    } catch (_) {}
    return "allote-default-seed";
  }
  function codeForDate(dateStr) {
    const hash = cyrb53(getSeed() + "::" + dateStr, 7);
    const rand = mulberry32(hash % 2147483647);
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // qarışıqlıq yaradan I/O/0/1 çıxarılıb
    let out = "";
    for (let i = 0; i < 6; i++) out += alphabet[Math.floor(rand() * alphabet.length)];
    return "ALLOTE-" + out;
  }
  function todayMasterCode() { return codeForDate(todayStr()); }
  function tomorrowMasterCode() { return codeForDate(dateStrOffset(1)); }

  /* ================================================================
     PAKET TƏRİFLƏRİ
     ================================================================ */
  const PLANS = {
    okush: {
      id: "okush",
      name: "Allote Okush",
      badge: "Pulsuz",
      dailyLimit: null,
      color: "#8a90a6",
      desc: "Həmişə açıq, sadə və sürətli köməkçi. Rosh və BVERO qədər dərin deyil.",
      promptExtra:
        "İndi ƏSAS (Okush) rejimdəsən — bu, ən sadə səviyyədir. QAYDA: istər adi sual olsun, " +
        "istər kod tapşırığı — HƏMİŞƏ qısa, sadə, birbaşa cavab ver. Alternativ yanaşmaları, " +
        "arxa fon izahını, dərin təhlili, əlavə nümunələri və artıq şərhləri əlavə ETMƏ. " +
        "Məqsəd: sürətli, minimal, birbaşa cavab.",
      temperature: 0.6,
      maxTokens: 1400,
    },
    rosh: {
      id: "rosh",
      name: "Allote Rosh",
      badge: "PRO",
      dailyLimit: 5,
      color: "#5b6df8",
      desc: "Peşəkar səviyyəli, daha ətraflı köməkçi. Yalnız Bəxt Çarxından qazanılır — gündə 5 istifadə.",
      promptExtra:
        "İndi Allote Rosh (PRO) rejimdəsən. VACİB: sistem təlimatındakı ÜMUMİ 'qısa cavab ver, " +
        "uzatma' qaydasını BU REJİMDƏ RƏSMİ OLARAQ ÜSTƏLƏ — Okush kimi minimal cavab vermə, " +
        "Okush-dan HISS OLUNACAQ QƏDƏR daha ətraflı və keyfiyyətli cavab ver. QAYDALAR:\n" +
        "— Adi (kodsuz) suallarda: mövzunu bir neçə cümlə ilə deyil, lazımi kontekst, qısa " +
        "izahat və (uyğun olsa) konkret nümunə ilə izah et; təkcə \"nəticə\" yox, \"niyə belə\" " +
        "sualına da cavab ver.\n" +
        "— Kod tapşırıqlarında: təcrübəli mid/senior proqramçı səviyyəsində yaz — mənalı " +
        "adlandırma, məntiqi ayrılmış funksiyalar, lazım olan yerlərdə giriş yoxlaması. Əsas " +
        "edge-case-ləri (boş/yanlış giriş, sərhəd halları) mütləq nəzərə al və seçdiyin " +
        "yanaşmanı 1 qısa cümlə ilə əsaslandır.\n" +
        "Amma BVERO rejimindəki kimi geniş arxitektura/performans/miqyaslanma təhlilinə getmə " +
        "— məqsəd sürətli, etibarlı, Okush-dan aydın şəkildə daha dolğun cavabdır.",
      temperature: 0.4,
      maxTokens: 2800,
    },
    bvero: {
      id: "bvero",
      name: "Allote BVERO",
      badge: "MAX",
      dailyLimit: 3,
      color: "#12c2a6",
      desc: "Ən güclü səviyyə — Rosh-dan qat-qat üstün, arxitektor keyfiyyətində. Gündə 3 istifadə.",
      promptExtra:
        "İndi Allote BVERO (MAX) rejimdəsən — Allote-nin ən güclü rejimi. VACİB: sistem " +
        "təlimatındakı ÜMUMİ 'qısa cavab ver' qaydasını TAM ÜSTƏLƏ. Bu rejimin MƏNASI budur ki, " +
        "cavabın Rosh rejimindən DƏFƏLƏRLƏ (təxminən 3-5 qat) daha dolğun, dərin və hərtərəfli " +
        "olsun — fərq gözlə görünməlidir, oxşar uzunluqda cavab vermək BU REJİMDƏ SƏHVDİR. " +
        "QAYDALAR:\n" +
        "— Adi (kodsuz) suallarda: mövzunu bir neçə fərqli bucaqdan aç — kontekst/arxa fon, " +
        "əsas izahat, konkret real-həyat nümunə(lər), mümkün istisnalar/nüanslar və (uyğun " +
        "olsa) qısa yekun tövsiyə. Səthi, tək cümləlik cavab vermə.\n" +
        "— Kod tapşırıqlarında: baş arxitektor / staff engineer səviyyəsində qur — performans, " +
        "təhlükəsizlik (giriş validasiyası, mümkün injection/təhlükəli hallar), genişlənə bilmə " +
        "(scalability) və uzunmüddətli saxlanıla bilmə (maintainability) məsələlərini açıq " +
        "şəkildə nəzərə al. Bütün əsas edge-case və xəta ssenarilərini fikirləş və kodda real " +
        "şəkildə qarşısını al; lazım gələrsə köməkçi tip/funksiyalarla kodu daha etibarlı et. " +
        "Seçdiyin yanaşmanı 2-3 cümləlik konkret əsaslandırma ilə izah et (nə üçün digər " +
        "alternativi seçmədiyini də qeyd edə bilərsən) və mümkün olduqda kiçik bir istifadə " +
        "nümunəsi və ya əsas edge-case üçün qısa test nümunəsi əlavə et.\n" +
        "Nəticə hər zaman Rosh-dan qat-qat hərtərəfli, dərin və production-grade görünməlidir " +
        "— əgər cavabın Rosh-la demək olar eyni uzunluq/dərinlikdədirsə, bu QAYDANI POZMUSAN.",
      temperature: 0.2,
      maxTokens: 4096,
    },
    unlimited: {
      id: "unlimited",
      name: "Allote Limitsiz",
      badge: "VIP",
      dailyLimit: null,
      color: "#ffb020",
      desc: "Bəxt Çarxının ən nadir mükafatı — müvəqqəti tam limitsiz, BVERO gücündə VIP giriş.",
      promptExtra:
        "İndi VIP LİMİTSİZ rejimdəsən — bu, BVERO ilə EYNİ GÜCDƏDİR. VACİB: sistem " +
        "təlimatındakı ÜMUMİ 'qısa cavab ver' qaydasını TAM ÜSTƏLƏ. Adi suallarda geniş, çox " +
        "bucaqlı, konkret nümunələrlə dolğun cavab ver; kod tapşırıqlarında baş arxitektor " +
        "səviyyəsində, performans və təhlükəsizliyi nəzərə alaraq, edge-case-ləri əhatə edən " +
        "hərtərəfli kod hazırla. Səthi/qısa cavab bu rejimdə səhvdir.",
      temperature: 0.2,
      maxTokens: 4096,
    },
  };

  const WHEEL_PRIZES = [
    { key: "rosh", weight: 60, label: "Allote Rosh", sub: "6 gün · gündə 5", fill: "#5b6df8" },
    { key: "bvero", weight: 22, label: "Allote BVERO", sub: "3 gün · gündə 3", fill: "#12c2a6" },
    { key: "promo", weight: 18, label: "Yeni Promokod", sub: "1-10 gün limitsiz", fill: "#ffb020" },
    { key: "alloteium150", weight: 11, label: "150 Alloteium", sub: "Nadir mükafat", fill: "#ff5d3d", amount: 150 },
    { key: "alloteium90", weight: 30, label: "90 Alloteium", sub: "Şanslı mükafat", fill: "#ff8a3d", amount: 90 },
    { key: "alloteium50", weight: 52, label: "50 Alloteium", sub: "Tez-tez rast gəlinir", fill: "#12c26a", amount: 50 },
  ];

  // Dilim bucaqları HƏMİŞƏ ümumi çəkiyə (100 deyil!) görə hesablanır —
  // mükafat sayı/çəkiləri dəyişsə belə çarx düzgün tam dövr (360°) alır.
  function wheelTotalWeight() {
    return WHEEL_PRIZES.reduce((s, p) => s + p.weight, 0);
  }

  /* ================================================================
     STATE (yaddaş)
     ================================================================ */
  function defaultState() {
    return {
      tier: "okush", expiresAt: null, usage: { date: todayStr(), count: 0 }, lastCode: null,
      // Bugünkü (avtomatik dəyişən) master promokodun artıq istifadə edilib-edilmədiyini izləyir —
      // hər istifadəçi/cihaz gündə YALNIZ 1 dəfə bu kodu fəallaşdıra bilər.
      masterCodeUsedDate: null,
    };
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_PLAN_STATE));
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch (_) { return defaultState(); }
  }
  function saveState(state) {
    try { localStorage.setItem(nsKey(STORAGE_PLAN_STATE), JSON.stringify(state)); } catch (_) {}
  }

  // Müddəti bitmiş müvəqqəti paketi avtomatik Okush-a qaytarır
  function getEffectiveTier() {
    if (isAdminActive()) return getAdminSelectedPlanId();
    const state = loadState();
    const now = Date.now();
    if (state.tier !== "okush" && state.expiresAt && now > state.expiresAt) {
      state.tier = "okush";
      state.expiresAt = null;
      state.usage = { date: todayStr(), count: 0 };
      saveState(state);
      return "okush";
    }
    return state.tier;
  }

  function getUsageCount(state) {
    if (!state.usage || state.usage.date !== todayStr()) return 0;
    return state.usage.count;
  }

  /* ================================================================
     İSTİFADƏ YOXLAMASI (codeblock.js buradan çağırır)
     ================================================================ */
  function canUseCode() {
    if (isAdminActive()) {
      const tier = getAdminSelectedPlanId();
      const plan = PLANS[tier] || PLANS.unlimited;
      return { allowed: true, tier, plan, limit: null, remaining: null, isAdmin: true };
    }
    const tier = getEffectiveTier();
    const state = loadState();
    const plan = PLANS[tier] || PLANS.okush;
    if (plan.dailyLimit == null) {
      return { allowed: true, tier, plan, limit: null, remaining: null };
    }
    const used = getUsageCount(state);
    const remaining = plan.dailyLimit - used;
    if (remaining <= 0) {
      return {
        allowed: false, tier, plan, limit: plan.dailyLimit, remaining: 0,
        reason: `Bugünkü ${plan.name} limitin (${plan.dailyLimit}/${plan.dailyLimit}) bitib. ` +
          `Sabah yenilənəcək — ya da "Kod Paketləri" panelindən Promokod ilə Bəxt Çarxını çevirib yeni imkan qazana bilərsən.`,
      };
    }
    return { allowed: true, tier, plan, limit: plan.dailyLimit, remaining };
  }

  function registerUsage() {
    if (isAdminActive()) { renderPlanGrid(); renderPlanBadge(); return; }
    const state = loadState();
    const plan = PLANS[state.tier] || PLANS.okush;
    if (plan.dailyLimit == null) return;
    if (!state.usage || state.usage.date !== todayStr()) state.usage = { date: todayStr(), count: 0 };
    state.usage.count += 1;
    saveState(state);
    renderPlanGrid();
    renderPlanBadge();
  }

  /* ================================================================
     PROMOKOD YARATMA — həmişə fərqli: AlloteRes- + 9 hərf + 6 rəqəm (qarışıq)
     ================================================================ */
  function generateUniqueCode() {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // qarışdırılma ehtimalı olan I/O çıxarılıb
    const digits = "0123456789";
    const chars = [];
    for (let i = 0; i < 9; i++) chars.push(letters[Math.floor(Math.random() * letters.length)]);
    for (let i = 0; i < 6; i++) chars.push(digits[Math.floor(Math.random() * digits.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return "AlloteRes-" + chars.join("");
  }

  /* ================================================================
     ÇARX MƏNTİQİ
     ================================================================ */
  function weightedPick() {
    const total = WHEEL_PRIZES.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    for (const p of WHEEL_PRIZES) {
      if (r < p.weight) return p;
      r -= p.weight;
    }
    return WHEEL_PRIZES[WHEEL_PRIZES.length - 1];
  }

  function applyPrize(prize) {
    const state = loadState();
    const now = Date.now();
    let message = "";
    let generatedCode = null;

    if (prize.key === "rosh") {
      state.tier = "rosh";
      state.expiresAt = now + 6 * 86400000;
      state.usage = { date: todayStr(), count: 0 };
      message = "🎉 Təbriklər! 6 gün ərzində <strong>Allote Rosh</strong> (gündə 5 peşəkar kod) qazandın.";
    } else if (prize.key === "bvero") {
      state.tier = "bvero";
      state.expiresAt = now + 3 * 86400000;
      state.usage = { date: todayStr(), count: 0 };
      message = "🔥 Möhtəşəm! 3 gün ərzində <strong>Allote BVERO</strong> (gündə 3 max-səviyyə kod) qazandın.";
    } else if (prize.key === "promo") {
      const days = 1 + Math.floor(Math.random() * 10); // 1-10 gün
      generatedCode = generateUniqueCode();
      state.tier = "unlimited";
      state.expiresAt = now + days * 86400000;
      state.usage = { date: todayStr(), count: 0 };
      state.lastCode = generatedCode;
      message = `👑 ŞANS GÜLDÜ! <strong>${days} gün</strong> tam LİMİTSİZ giriş qazandın.<br>Unikal kodun: <code>${escapeHtml(generatedCode)}</code>`;
    } else if (prize.amount) {
      // Alloteium pul mükafatları — balans market.js-ə yazılır
      try {
        if (window.AllotteMarket && typeof window.AllotteMarket.addBalance === "function") {
          window.AllotteMarket.addBalance(prize.amount, "wheel");
        }
      } catch (_) {}
      const coinIcon = (window.AllotteMarket && typeof window.AllotteMarket.alloteiumIcon === "function")
        ? window.AllotteMarket.alloteiumIcon(18) : "🪙";
      message = `${coinIcon}<strong>${prize.amount} Alloteium</strong> qazandın!`;
    }

    saveState(state);

    // Bəxt Çarxından qazanılan HƏR mükafat bildiriş çubuğuna da düşsün.
    // Alloteium (pul) mükafatları artıq addBalance("wheel") vasitəsilə
    // özəl mesajla bildirilir — təkrar bildiriş olmasın deyə bunları ötürürük.
    if (!prize.amount) {
      try {
        if (window.AllotteNotify && typeof window.AllotteNotify.push === "function") {
          window.AllotteNotify.push(message);
        }
      } catch (_) {}
    }

    return { message, generatedCode, prize };
  }

  // Bu günkü master promokod artıq istifadə edilibmi?
  function hasUsedMasterCodeToday() {
    const state = loadState();
    return state.masterCodeUsedDate === todayStr();
  }

  function redeemMasterCode(raw) {
    const state = loadState();
    const today = todayStr();

    // ƏSAS DÜZƏLİŞ: hər gün üçün promokod YALNIZ 1 DƏFƏ fəallaşdırıla bilər —
    // artıq istifadə edilibsə, doğru kod yazılsa belə rədd edilir.
    if (state.masterCodeUsedDate === today) {
      return {
        ok: false,
        error: "Bugünkü promokodu artıq istifadə etmisən — sabah yeni kod aktivləşəcək.",
        alreadyUsed: true,
      };
    }

    const input = (raw || "").trim();
    if (!input) return { ok: false, error: "Promokodu daxil et." };
    const todayCode = todayMasterCode();
    if (input.toUpperCase() !== todayCode.toUpperCase()) {
      return { ok: false, error: "Promokod yanlışdır (kod hər gün dəyişir — bu günkü kodu yoxla)." };
    }

    // Kod doğrudur — dərhal "istifadə edildi" kimi işarələ ki, təkrar daxil edib
    // dönə-dönə çevirmək mümkün olmasın.
    state.masterCodeUsedDate = today;
    saveState(state);
    return { ok: true };
  }

  /* ================================================================
     UI — PAKET KARTLARI
     ================================================================ */
  function relativeDays(ts) {
    const diff = ts - Date.now();
    if (diff <= 0) return "bitib";
    const days = Math.ceil(diff / 86400000);
    return days <= 1 ? "1 gündən az qalıb" : `${days} gün qalıb`;
  }

  function renderPlanGrid() {
    const grid = document.getElementById("planGrid");
    if (!grid) return;
    const adminOn = isAdminActive();
    const effTier = getEffectiveTier(); // adminOn olanda bu, admin-in seçdiyi paketdir
    const state = loadState();
    const order = ["okush", "rosh", "bvero"];

    let extraBanner = "";
    if (adminOn) {
      const selectedPlan = PLANS[effTier] || PLANS.unlimited;
      extraBanner = `
        <div class="plan-vip-banner">
          <svg viewBox="0 0 24 24" fill="none" width="18" height="18"><path d="m12 3 2.7 5.9 6.3.7-4.7 4.4 1.3 6.4L12 17.6 6.4 20.4l1.3-6.4-4.7-4.4 6.3-.7L12 3Z" fill="currentColor"/></svg>
          <span><strong>Admin rejimi</strong> aktivdir — hazırda <strong>${escapeHtml(selectedPlan.name)}</strong> ilə test edirsən, gündəlik limit yoxdur. Paketi inputun yuxarısındakı seçicidən dəyişə bilərsən.</span>
        </div>`;
    } else if (effTier === "unlimited") {
      extraBanner = `
        <div class="plan-vip-banner">
          <svg viewBox="0 0 24 24" fill="none" width="18" height="18"><path d="m12 3 2.7 5.9 6.3.7-4.7 4.4 1.3 6.4L12 17.6 6.4 20.4l1.3-6.4-4.7-4.4 6.3-.7L12 3Z" fill="currentColor"/></svg>
          <span><strong>Allote Limitsiz (VIP)</strong> aktivdir — ${escapeHtml(relativeDays(state.expiresAt))}, tam limitsiz istifadə.</span>
        </div>`;
    }

    grid.innerHTML = extraBanner + order.map(id => {
      const plan = PLANS[id];
      const isActive = effTier === id;
      const isLocked = adminOn ? false : (id !== "okush" && effTier !== id);
      const used = getUsageCount(state);
      let statusHtml = "";

      if (adminOn) {
        statusHtml = isActive
          ? `<span class="plan-status plan-status--active">Admin · hazırda aktiv, limitsiz</span>`
          : `<span class="plan-status">Admin — seçicidən aktivləşdirə bilərsən</span>`;
      } else if (id === "okush") {
        statusHtml = effTier === "okush"
          ? `<span class="plan-status plan-status--active">Hazırkı aktiv paket</span>`
          : `<span class="plan-status">Ehtiyat plan — üstün paketin bitəndə buna qayıdacaqsan</span>`;
      } else if (effTier === id) {
        const limitTxt = plan.dailyLimit != null ? `bugün ${used}/${plan.dailyLimit} istifadə edilib` : "limitsiz";
        statusHtml = `<span class="plan-status plan-status--active">Aktivdir · ${escapeHtml(relativeDays(state.expiresAt))} · ${limitTxt}</span>`;
      } else {
        statusHtml = `<span class="plan-status plan-status--locked">Kilidli — Promokod + Bəxt Çarxı ilə qazanılır</span>`;
      }

      return `
        <div class="plan-card ${isActive ? "is-active" : ""} ${isLocked ? "is-locked" : ""}" style="--plan-color:${plan.color}">
          <div class="plan-card__top">
            <span class="plan-card__name">${escapeHtml(plan.name)}</span>
            <span class="plan-card__badge">${escapeHtml(plan.badge)}</span>
          </div>
          <p class="plan-card__desc">${escapeHtml(plan.desc)}</p>
          <div class="plan-card__limit">${plan.dailyLimit != null ? `Gündə ${plan.dailyLimit} istifadə` : "Limitsiz istifadə"}</div>
          ${statusHtml}
        </div>
      `;
    }).join("");

    renderPlanBadge();
  }

  /* ================================================================
     UI — TOPBAR PAKET NIŞANI (badge)
     Ekranın istənilən yerindən (navbar) hazırkı paketi göstərir.
     ================================================================ */
  function renderPlanBadge() {
    const btn = document.getElementById("planBadgeBtn");
    if (!btn) return;
    const text = document.getElementById("planBadgeText");

    if (isAdminActive()) {
      const plan = PLANS[getAdminSelectedPlanId()] || PLANS.unlimited;
      btn.style.setProperty("--plan-color", plan.color);
      if (text) text.textContent = `Admin · ${plan.name}`;
      btn.title = "Admin rejimi — Rosh/BVERO/Limitsiz bütün paketlər sərbəst, gündəlik limit yoxdur.";
      return;
    }

    const dot = document.getElementById("planBadgeDot");
    const tier = getEffectiveTier();
    const state = loadState();
    const plan = PLANS[tier] || PLANS.okush;

    btn.style.setProperty("--plan-color", plan.color);

    let label = plan.name;
    if (plan.dailyLimit != null) {
      const used = getUsageCount(state);
      label += ` · ${used}/${plan.dailyLimit}`;
    } else if (tier === "unlimited") {
      label += ` · ${relativeDays(state.expiresAt)}`;
    }
    if (text) text.textContent = label;

    let tip = `${plan.name} — ${plan.desc}`;
    if (tier !== "okush" && state.expiresAt) tip += ` (${relativeDays(state.expiresAt)})`;
    btn.title = tip;
  }

  /* ================================================================
     UI — ÇARX (SVG)
     ================================================================ */
  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = (angleDeg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function describeSlice(cx, cy, r, startAngle, endAngle) {
    const start = polarToCartesian(cx, cy, r, startAngle);
    const end = polarToCartesian(cx, cy, r, endAngle);
    const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
    return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
  }

  let wheelBuilt = false;
  function buildWheelSVG() {
    const svg = document.getElementById("wheelSvg");
    if (!svg || wheelBuilt) return;
    const cx = 150, cy = 150, r = 142;
    const total = wheelTotalWeight();
    let start = 0;
    const parts = [`
      <defs>
        <radialGradient id="wheelShine" cx="50%" cy="32%" r="80%">
          <stop offset="0%" stop-color="rgba(255,255,255,.32)"/>
          <stop offset="55%" stop-color="rgba(255,255,255,.06)"/>
          <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
        </radialGradient>
      </defs>
    `];
    WHEEL_PRIZES.forEach(p => {
      const angle = (p.weight / total) * 360;
      const end = start + angle;
      const mid = start + angle / 2;
      const d = describeSlice(cx, cy, r, start, end);
      const labelPt = polarToCartesian(cx, cy, r * 0.66, mid);
      const subPt = polarToCartesian(cx, cy, r * 0.66 + 17, mid);
      parts.push(`<path d="${d}" fill="${p.fill}" stroke="rgba(6,7,16,.55)" stroke-width="2.5"></path>`);
      parts.push(`<text x="${labelPt.x.toFixed(2)}" y="${labelPt.y.toFixed(2)}" transform="rotate(${mid.toFixed(2)} ${labelPt.x.toFixed(2)} ${labelPt.y.toFixed(2)})" class="wheel-slice-label" text-anchor="middle">${escapeHtml(p.label)}</text>`);
      parts.push(`<text x="${subPt.x.toFixed(2)}" y="${subPt.y.toFixed(2)}" transform="rotate(${mid.toFixed(2)} ${subPt.x.toFixed(2)} ${subPt.y.toFixed(2)})" class="wheel-slice-sub" text-anchor="middle">${escapeHtml(p.sub)}</text>`);
      start = end;
    });
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#wheelShine)" pointer-events="none"></circle>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3"></circle>`);
    svg.innerHTML = parts.join("");
    wheelBuilt = true;
  }

  let currentRotation = 0;
  let spinning = false;
  let armed = false; // düzgün promokod daxil edilib, çevirməyə hazır

  function spinTo(midAngle, onDone) {
    const svg = document.getElementById("wheelSvg");
    if (!svg) return;
    const normalizedTarget = ((360 - midAngle) % 360 + 360) % 360;
    const currentMod = ((currentRotation % 360) + 360) % 360;
    let delta = normalizedTarget - currentMod;
    if (delta <= 0) delta += 360;
    delta += 360 * 6; // əlavə fırlanma — vizual effekt
    currentRotation += delta;
    svg.style.transition = "transform 4.4s cubic-bezier(.14,.86,.22,1)";
    svg.style.transform = `rotate(${currentRotation}deg)`;
    const durationMs = 4500;
    setTimeout(onDone, durationMs);
  }

  function setSpinEnabled(enabled) {
    const btn = document.getElementById("wheelSpinBtn");
    if (btn) btn.disabled = !enabled;
    armed = enabled;
  }

  function doSpin() {
    if (spinning || !armed) return;
    spinning = true;
    setSpinEnabled(false);
    const resultEl = document.getElementById("wheelResult");
    if (resultEl) resultEl.innerHTML = "";

    const prize = weightedPick();
    const total = wheelTotalWeight();
    let start = 0, mid = 0;
    for (const p of WHEEL_PRIZES) {
      const angle = (p.weight / total) * 360;
      if (p.key === prize.key) { mid = start + angle / 2; break; }
      start += angle;
    }

    const SPIN_DURATION_MS = 4500;
    let stopSpinSound = null;
    try {
      if (window.AllotteSound && typeof window.AllotteSound.playWheelSpin === "function") {
        stopSpinSound = window.AllotteSound.playWheelSpin(SPIN_DURATION_MS);
      }
    } catch (_) {}

    spinTo(mid, () => {
      const { message } = applyPrize(prize);
      spinning = false;
      if (stopSpinSound) { try { stopSpinSound(); } catch (_) {} }
      if (resultEl) resultEl.innerHTML = `<div class="wheel-result__card">${message}</div>`;
      try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
      renderPlanGrid();
    });
  }

  /* ================================================================
     UI — MODAL AÇ/BAĞLA + PROMOKOD FORMU
     ================================================================ */
  function openPlansModal() {
    const overlay = document.getElementById("codePlansOverlay");
    if (!overlay) return;
    buildWheelSVG();
    renderPlanGrid();
    const msgEl = document.getElementById("promoMsg");
    const input = document.getElementById("promoCodeInput");
    const redeemBtn = document.getElementById("promoRedeemBtn");
    if (hasUsedMasterCodeToday() && !armed) {
      if (msgEl) {
        msgEl.textContent = "Bugünkü promokodu artıq istifadə etmisən — sabah yeni kod aktivləşəcək.";
        msgEl.className = "promo-msg promo-msg--error";
      }
      if (input) input.disabled = true;
      if (redeemBtn) redeemBtn.disabled = true;
    } else {
      if (msgEl) { msgEl.textContent = ""; msgEl.className = "promo-msg"; }
      if (input) input.disabled = false;
      if (redeemBtn) redeemBtn.disabled = false;
    }
    overlay.classList.add("is-open");
  }
  function closePlansModal() {
    const overlay = document.getElementById("codePlansOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  /* ================================================================
     GÜNDƏLİK PROMOKOD POPUP — hər gün ilk girişdə avtomatik açılır
     ================================================================ */
  const STORAGE_POPUP_STATE = "allote_promo_popup_v1";

  function loadPopupState() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_POPUP_STATE));
      return raw ? JSON.parse(raw) : { lastShownDate: null };
    } catch (_) { return { lastShownDate: null }; }
  }
  function savePopupState(s) {
    try { localStorage.setItem(nsKey(STORAGE_POPUP_STATE), JSON.stringify(s)); } catch (_) {}
  }

  function openDailyPromoModal() {
    const overlay = document.getElementById("dailyPromoOverlay");
    if (!overlay) return;
    const codeEl = document.getElementById("dailyPromoCode");
    const hintEl = document.getElementById("dailyPromoHint");
    const goBtn = document.getElementById("dailyPromoGoBtn");
    const copyBtn = document.getElementById("dailyPromoCopyBtn");
    const code = todayMasterCode();
    if (codeEl) codeEl.textContent = code;

    const alreadyUsed = hasUsedMasterCodeToday();
    if (hintEl) {
      hintEl.innerHTML = alreadyUsed
        ? "Bu günkü kodunu artıq istifadə etmisən — sabah yeni, tamam fərqli bir promokod səni gözləyəcək! 🌙"
        : "Aşağıdakı kodu <strong>Kod Paketləri</strong> panelindəki Bəxt Çarxına daxil et — Allote Rosh, Allote BVERO və ya tam limitsiz giriş qazana bilərsən. Kod yalnız <strong>bu gün</strong> və <strong>bir dəfə</strong> keçərlidir!";
    }
    if (goBtn) goBtn.style.display = alreadyUsed ? "none" : "";
    if (copyBtn) copyBtn.style.display = alreadyUsed ? "none" : "";

    overlay.classList.add("is-open");
  }
  function closeDailyPromoModal() {
    const overlay = document.getElementById("dailyPromoOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  // Bugün bu cihazda/hesabda hələ göstərilməyibsə, girişdən sonra 1 dəfə avtomatik açılır.
  function maybeShowDailyPromoPopup() {
    const overlay = document.getElementById("dailyPromoOverlay");
    if (!overlay) return;
    const today = todayStr();
    const popupState = loadPopupState();
    if (popupState.lastShownDate === today) return;
    popupState.lastShownDate = today;
    savePopupState(popupState);
    setTimeout(() => openDailyPromoModal(), 500);
  }

  function bindDailyPromoUI() {
    const overlay = document.getElementById("dailyPromoOverlay");
    if (!overlay) return;
    const closeBtn = document.getElementById("closeDailyPromo");
    const goBtn = document.getElementById("dailyPromoGoBtn");
    const copyBtn = document.getElementById("dailyPromoCopyBtn");

    if (closeBtn) closeBtn.addEventListener("click", closeDailyPromoModal);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeDailyPromoModal(); });

    if (goBtn) {
      goBtn.addEventListener("click", () => {
        closeDailyPromoModal();
        openPlansModal();
        const input = document.getElementById("promoCodeInput");
        if (input && !input.disabled) {
          input.value = todayMasterCode();
          input.focus();
        }
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        copyText(todayMasterCode());
        copyBtn.textContent = "Kopyalandı ✓";
        setTimeout(() => { copyBtn.textContent = "Kopyala"; }, 1600);
      });
    }
  }

  function bindUI() {
    const openBtn = document.getElementById("codePlansBtn");
    const closeBtn = document.getElementById("closeCodePlans");
    const overlay = document.getElementById("codePlansOverlay");
    const redeemBtn = document.getElementById("promoRedeemBtn");
    const input = document.getElementById("promoCodeInput");
    const spinBtn = document.getElementById("wheelSpinBtn");
    const msgEl = document.getElementById("promoMsg");
    const badgeBtn = document.getElementById("planBadgeBtn");

    if (openBtn) openBtn.addEventListener("click", openPlansModal);
    if (badgeBtn) badgeBtn.addEventListener("click", openPlansModal);
    if (closeBtn) closeBtn.addEventListener("click", closePlansModal);
    if (overlay) overlay.addEventListener("click", (e) => { if (e.target === overlay) closePlansModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePlansModal(); });

    if (redeemBtn && input) {
      const tryRedeem = () => {
        const res = redeemMasterCode(input.value);
        if (!res.ok) {
          if (msgEl) { msgEl.textContent = res.error; msgEl.className = "promo-msg promo-msg--error"; }
          try { if (window.AllotteSound) window.AllotteSound.play("error"); } catch (_) {}
          setSpinEnabled(false);
          return;
        }
        if (msgEl) { msgEl.textContent = "✅ Promokod qəbul olundu — indi Bəxt Çarxını çevirə bilərsən!"; msgEl.className = "promo-msg promo-msg--ok"; }
        try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
        setSpinEnabled(true);
      };
      redeemBtn.addEventListener("click", tryRedeem);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); tryRedeem(); } });
    }

    if (spinBtn) spinBtn.addEventListener("click", doSpin);
  }

  /* ================================================================
     GİZLİ ADMİN PANELİ — bugünkü/sabahkı kodu göstərir
     Açılış: loqo/başlığa 5 tez klik, ya da Ctrl+Shift+K
     ================================================================ */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
    } else {
      fallbackCopyText(text);
    }
  }
  function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    ta.remove();
  }

  function openAdminModal() {
    const overlay = document.getElementById("adminOverlay");
    if (!overlay) return;
    const todayEl = document.getElementById("adminTodayCode");
    const tomEl = document.getElementById("adminTomorrowCode");
    if (todayEl) todayEl.textContent = todayMasterCode();
    if (tomEl) tomEl.textContent = tomorrowMasterCode();
    overlay.classList.add("is-open");
  }
  function closeAdminModal() {
    const overlay = document.getElementById("adminOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  let secretClicks = 0;
  let secretClickTimer = null;
  function bindSecretTrigger() {
    const brandTitle = document.querySelector(".brand__text h1");
    if (brandTitle) {
      brandTitle.addEventListener("click", () => {
        secretClicks++;
        clearTimeout(secretClickTimer);
        secretClickTimer = setTimeout(() => { secretClicks = 0; }, 2500);
        if (secretClicks >= 5) {
          secretClicks = 0;
          openAdminModal();
        }
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "K" || e.key === "k")) {
        e.preventDefault();
        openAdminModal();
      }
      if (e.key === "Escape") closeAdminModal();
    });

    const closeBtn = document.getElementById("closeAdmin");
    const overlay = document.getElementById("adminOverlay");
    const copyTodayBtn = document.getElementById("adminCopyToday");
    const copyTomorrowBtn = document.getElementById("adminCopyTomorrow");
    if (closeBtn) closeBtn.addEventListener("click", closeAdminModal);
    if (overlay) overlay.addEventListener("click", (e) => { if (e.target === overlay) closeAdminModal(); });
    if (copyTodayBtn) copyTodayBtn.addEventListener("click", () => copyText(todayMasterCode()));
    if (copyTomorrowBtn) copyTomorrowBtn.addEventListener("click", () => copyText(tomorrowMasterCode()));
  }

  /* ================================================================
     ADMIN PAKET SEÇİCİSİ — inputun yuxarısında sağda (yalnız admin görür)
     ================================================================ */
  function renderAdminPlanSwitch() {
    const wrap = document.getElementById("adminPlanSwitch");
    if (!wrap) return;
    if (!isAdminActive()) {
      wrap.style.display = "none";
      return;
    }
    wrap.style.display = "";
    const selected = getAdminSelectedPlanId();
    wrap.querySelectorAll(".admin-plan-pill").forEach(btn => {
      const id = btn.getAttribute("data-admin-plan");
      const isOn = id === selected;
      btn.classList.toggle("is-active", isOn);
      if (isOn) btn.style.setProperty("--plan-pill-color", (PLANS[id] || PLANS.unlimited).color);
    });
  }

  function bindAdminPlanSwitch() {
    const wrap = document.getElementById("adminPlanSwitch");
    if (!wrap) return;
    wrap.querySelectorAll(".admin-plan-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-admin-plan");
        if (!ADMIN_PLAN_IDS.includes(id)) return;
        setAdminSelectedPlanId(id);
        renderAdminPlanSwitch();
        renderPlanBadge();
        renderPlanGrid();
      });
    });
    renderAdminPlanSwitch();
  }

  function init() {
    bindUI();
    bindDailyPromoUI();
    bindSecretTrigger();
    bindAdminPlanSwitch();
    renderPlanBadge();
    setInterval(renderPlanBadge, 30000); // müvəqqəti paketlərin bitməsini izləyib nişanı təzələyir
    maybeShowDailyPromoPopup();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AllottePlans = {
    PLANS,
    getEffectiveTier,
    canUseCode,
    registerUsage,
    openPlansModal,
    renderPlanBadge,
    hasUsedMasterCodeToday,
    openDailyPromoModal,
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
    const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.c1), roughness: 0.65, metalness: 0.04 });
    const earMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.c2), roughness: 0.6, metalness: 0.04 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2b38, roughness: 0.4 });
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
      eyeGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), darkMat));
      const hi = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hi.position.set(sign * 0.02, 0.025, 0.06);
      eyeGroup.add(hi);
      headGroup.add(eyeGroup);
      parts[k] = eyeGroup;
    });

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
    };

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

    const breathe = 1 + Math.sin(t * (state === "play" ? 5 : 1.8)) * (REDUCE_MOTION ? 0.01 : 0.025);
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

  function grantLevelUp() {
    const amount = 45 + rand(0, 20) + Math.floor(PET.age / 4) * 4;
    PET.totalCoins += amount;
    try { if (window.AllotteMarket) window.AllotteMarket.addBalance(amount, "pet"); } catch (_) {}
    try { if (window.AllotteSound) window.AllotteSound.play("success"); } catch (_) {}
    spawnParticles();
    if (els.levelup) {
      els.levelup.textContent = `🎉 Yeni yaş: ${PET.age}! +${amount} Alloteium`;
      els.levelup.classList.remove("is-anim");
      void els.levelup.offsetWidth;
      els.levelup.classList.add("is-anim");
    }
  }

  function checkLevelUp() {
    let leveled = false;
    while (PET.age < MAX_AGE && PET.xp >= xpToNext(PET.age)) {
      PET.xp -= xpToNext(PET.age);
      PET.age += 1;
      leveled = true;
      grantLevelUp();
    }
    if (PET.age >= MAX_AGE) PET.xp = 0;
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
    if (PET.exists) buildAvatarOnce();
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
  };
})();

/* ===== codeblock.js ===== */
/* =========================================================
   ALLOTE AI — KOD MODULU
   ---------------------------------------------------------
   1) Mesajlardakı ```dil ... ``` bloklarını Claude/VS Code
      görünüşlü kartlara çevirir: dil etiketi, sətir sayı,
      Kopyala düyməsi (uğur animasiyası ilə), Favori ⭐ düyməsi.
   2) highlight.js ilə peşəkar sintaksis rəngləməsi.
   3) "/kod" (və ya "/code") slash əmri — Groq-a xüsusi
      "baş proqramçı" sistem promptu ilə müraciət edib
      səliqəli, işlək, production-ready kod alır.
   4) Favorit kodlar paneli — bəyənilən kod bloklarını
      brauzerdə daimi saxlayır (kopyala / sil imkanı ilə).
   5) Proqramçı Rejimi (Developer Mode) — VS Code ilhamlı
      tünd tema + monospace vurğu ilə topbar-dan bir kliklə.
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_FAVORITES = "allote_code_favorites_v1";
  const STORAGE_DEV_MODE  = "allote_dev_mode_v1";
  const STORAGE_PREV_THEME = "allote_theme_before_dev_v1";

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

  /* ================================================================
     FAVORİLƏR — YADDAŞ
     ================================================================ */
  function loadFavorites() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_FAVORITES));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }
  function saveFavorites(list) {
    try { localStorage.setItem(nsKey(STORAGE_FAVORITES), JSON.stringify(list)); } catch (_) {}
  }
  function findFavoriteIndex(code, lang) {
    return loadFavorites().findIndex(f => f.code === code && f.lang === lang);
  }
  function isFavorite(code, lang) {
    return findFavoriteIndex(code, lang) !== -1;
  }
  function toggleFavorite(code, lang) {
    const list = loadFavorites();
    const idx = list.findIndex(f => f.code === code && f.lang === lang);
    if (idx !== -1) {
      list.splice(idx, 1);
      saveFavorites(list);
      return false;
    }
    list.unshift({
      id: "fav_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7),
      code, lang,
      savedAt: Date.now(),
    });
    saveFavorites(list);
    return true;
  }
  function removeFavorite(id) {
    saveFavorites(loadFavorites().filter(f => f.id !== id));
  }

  /* ================================================================
     DİL ETİKETLƏRİ
     ================================================================ */
  const LANG_META = {
    js: { label: "JavaScript", color: "#f7df1e" }, javascript: { label: "JavaScript", color: "#f7df1e" },
    ts: { label: "TypeScript", color: "#3178c6" }, typescript: { label: "TypeScript", color: "#3178c6" },
    jsx: { label: "JSX", color: "#61dafb" }, tsx: { label: "TSX", color: "#61dafb" },
    py: { label: "Python", color: "#3776ab" }, python: { label: "Python", color: "#3776ab" },
    html: { label: "HTML", color: "#e34c26" }, xml: { label: "XML", color: "#e34c26" },
    css: { label: "CSS", color: "#42a5f5" }, scss: { label: "SCSS", color: "#c66394" },
    json: { label: "JSON", color: "#8bc34a" },
    bash: { label: "Bash", color: "#4caf50" }, sh: { label: "Shell", color: "#4caf50" }, shell: { label: "Shell", color: "#4caf50" },
    java: { label: "Java", color: "#ea2d2e" },
    c: { label: "C", color: "#7f8fce" }, cpp: { label: "C++", color: "#00599c" }, "c++": { label: "C++", color: "#00599c" },
    csharp: { label: "C#", color: "#178600" }, cs: { label: "C#", color: "#178600" },
    php: { label: "PHP", color: "#777bb4" },
    sql: { label: "SQL", color: "#e38c00" },
    go: { label: "Go", color: "#00add8" }, golang: { label: "Go", color: "#00add8" },
    rust: { label: "Rust", color: "#dea584" }, rs: { label: "Rust", color: "#dea584" },
    yaml: { label: "YAML", color: "#cb171e" }, yml: { label: "YAML", color: "#cb171e" },
    kotlin: { label: "Kotlin", color: "#a97bff" }, swift: { label: "Swift", color: "#fa7343" },
    dart: { label: "Dart", color: "#00b4ab" }, ruby: { label: "Ruby", color: "#cc342d" },
    plaintext: { label: "Mətn", color: "#8a90a6" }, text: { label: "Mətn", color: "#8a90a6" },
  };
  function langMeta(lang) {
    const key = (lang || "").toLowerCase().trim();
    return LANG_META[key] || { label: key ? key : "Kod", color: "#8a90a6" };
  }

  /* ================================================================
     FENCED KOD BLOKLARININ PARÇALANMASI
     ```dil
     kod
     ```
     ================================================================ */
  function splitSegments(text) {
    const FENCE_RE = /```([a-zA-Z0-9_+#.\-]*)[ \t]*\n?([\s\S]*?)```/g;
    const segments = [];
    let lastIndex = 0;
    let m;
    while ((m = FENCE_RE.exec(text)) !== null) {
      if (m.index > lastIndex) segments.push({ type: "text", content: text.slice(lastIndex, m.index) });
      segments.push({ type: "code", lang: (m[1] || "").toLowerCase(), code: m[2].replace(/\n$/, "") });
      lastIndex = FENCE_RE.lastIndex;
    }
    if (lastIndex < text.length) segments.push({ type: "text", content: text.slice(lastIndex) });
    return segments;
  }

  // Kod bloqundan dərhal əvvəlki mətndə "**filename.ext**" formatında fayl adı axtarır
  // (DEV_MODE_SYSTEM_PROMPT və MULTI_FILE_SYSTEM_PROMPT modeldən bunu tələb edir) —
  // taparsa, kod kartına "İndir" düyməsi əlavə olunur.
  const FILE_HEADING_RE = /\*\*([^\n*]{1,120}\.(html?|css|scss|less|jsx?|tsx?|mjs|json|py|php|vue|svelte|md|ya?ml|sql|txt|env))\*\*$/i;
  function extractFileHeading(text) {
    if (!text) return null;
    const trimmed = text.replace(/\s+$/, "");
    const m = FILE_HEADING_RE.exec(trimmed);
    return m ? m[1].trim() : null;
  }

  // script.js-dəki formatContent ilə eyni sadə format (qalın, tək-sətir `kod`, paraqraflar)
  function formatTextSegment(text) {
    if (!text.trim()) return "";
    let safe = escapeHtml(text);
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.split(/\n{2,}/).map(p => p.trim() ? `<p>${p.replace(/\n/g, "<br>")}</p>` : "").join("");
    return safe;
  }

  let blockSeq = 0;

  function buildCodeBlockHtml(lang, code, fileName) {
    blockSeq++;
    const meta = langMeta(lang);
    const lineCount = code.length ? code.split("\n").length : 0;
    const fav = isFavorite(code, lang);
    const langClass = (lang || "plaintext").replace(/[^a-z0-9+#.\-]/g, "") || "plaintext";
    const safeFileName = fileName ? escapeHtml(fileName) : "";
    const downloadBtn = fileName ? `
            <button type="button" class="code-block__btn code-block__download" data-code-download="${safeFileName}" title="Faylı yüklə (${safeFileName})" aria-label="Faylı yüklə">
              <svg viewBox="0 0 24 24" fill="none"><path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5M4 19h16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <span class="code-block__download-label">İndir</span>
            </button>` : "";
    return `
      <div class="code-block" data-block="${blockSeq}">
        <div class="code-block__header">
          <span class="code-block__dot" style="background:${meta.color}"></span>
          <span class="code-block__lang" title="${fileName ? safeFileName : escapeHtml(meta.label)}">${fileName ? safeFileName : escapeHtml(meta.label)}</span>
          <span class="code-block__lines">${lineCount} sətir</span>
          <div class="code-block__actions">
            <button type="button" class="code-block__btn code-block__fav ${fav ? "is-fav" : ""}" data-code-fav title="Favorilərə əlavə et" aria-label="Favorilərə əlavə et">
              <svg viewBox="0 0 24 24" fill="${fav ? "currentColor" : "none"}"><path d="m12 3 2.7 5.9 6.3.7-4.7 4.4 1.3 6.4L12 17.6 6.4 20.4l1.3-6.4-4.7-4.4 6.3-.7L12 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
            </button>
            <button type="button" class="code-block__btn code-block__perf" data-code-perf title="Performans Analizi" aria-label="Performans Analizi">
              <svg viewBox="0 0 24 24" fill="none" class="icon-bolt"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
              <svg viewBox="0 0 24 24" fill="none" class="icon-spinner"><path d="M12 3v3M12 18v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M3 12h3M18 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              <span class="code-block__perf-label">Performans</span>
            </button>${downloadBtn}
            <button type="button" class="code-block__btn code-block__copy" data-code-copy title="Kopyala" aria-label="Kopyala">
              <svg viewBox="0 0 24 24" fill="none" class="icon-copy"><rect x="9" y="9" width="11" height="11" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="M5 15V5a2 2 0 0 1 2-2h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
              <svg viewBox="0 0 24 24" fill="none" class="icon-check"><path d="M5 12.5 10 17l9-10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <span class="code-block__copy-label">Kopyala</span>
            </button>
          </div>
        </div>
        <div class="code-block__scroll"><pre class="code-block__pre"><code class="hljs language-${escapeHtml(langClass)}" data-raw-code>${escapeHtml(code)}</code></pre></div>
        <div class="code-block__perf-panel" data-perf-panel hidden>
          <div class="code-block__perf-panel-inner" data-perf-content></div>
        </div>
      </div>
    `;
  }

  function renderContentWithCode(text) {
    const segments = splitSegments(text);
    if (segments.length === 1 && segments[0].type === "text") return formatTextSegment(text);
    let html = "";
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.type === "code") {
        const prev = segments[i - 1];
        const fileName = (prev && prev.type === "text") ? extractFileHeading(prev.content) : null;
        html += buildCodeBlockHtml(seg.lang, seg.code, fileName);
      } else {
        html += formatTextSegment(seg.content);
      }
    }
    return html;
  }

  /* ================================================================
     DOM-A ƏLAVƏ OLUNANDAN SONRA: rəngləmə + düymələr
     ================================================================ */
  function enhance(container) {
    if (!container) return;

    container.querySelectorAll("pre code[data-raw-code]").forEach(el => {
      if (el.dataset.hl) return;
      el.dataset.hl = "1";
      try { if (window.hljs) window.hljs.highlightElement(el); } catch (_) {}
    });

    container.querySelectorAll("[data-code-copy]").forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const block = btn.closest(".code-block");
        const codeEl = block.querySelector("[data-raw-code]");
        const raw = codeEl ? codeEl.textContent : "";
        const label = btn.querySelector(".code-block__copy-label");
        copyToClipboard(raw);
        block.classList.add("is-copied");
        if (label) label.textContent = "Kopyalandı!";
        clearTimeout(block._copyTimer);
        block._copyTimer = setTimeout(() => {
          block.classList.remove("is-copied");
          if (label) label.textContent = "Kopyala";
        }, 1700);
      });
    });

    container.querySelectorAll("[data-code-perf]").forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => handlePerfClick(btn));
    });

    container.querySelectorAll("[data-code-download]").forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const block = btn.closest(".code-block");
        const codeEl = block.querySelector("[data-raw-code]");
        const raw = codeEl ? codeEl.textContent : "";
        const fileName = btn.dataset.codeDownload || "kod.txt";
        downloadTextFile(fileName, raw);
        block.classList.add("is-downloaded");
        clearTimeout(block._dlTimer);
        block._dlTimer = setTimeout(() => block.classList.remove("is-downloaded"), 1700);
        showToast(`⬇️ ${fileName} endirildi`);
      });
    });

    container.querySelectorAll("[data-code-fav]").forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const block = btn.closest(".code-block");
        const codeEl = block.querySelector("[data-raw-code]");
        const raw = codeEl ? codeEl.textContent : "";
        const cls = [...codeEl.classList].find(c => c.startsWith("language-")) || "";
        const lang = cls.replace("language-", "");
        const nowFav = toggleFavorite(raw, lang);
        btn.classList.toggle("is-fav", nowFav);
        const svg = btn.querySelector("svg");
        if (svg) svg.setAttribute("fill", nowFav ? "currentColor" : "none");
        showToast(nowFav ? "⭐ Kod favorilərə əlavə olundu" : "Kod favorilərdən çıxarıldı");
      });
    });
  }

  function guessMime(ext) {
    const map = {
      html: "text/html", htm: "text/html", css: "text/css", scss: "text/x-scss", less: "text/x-less",
      js: "text/javascript", mjs: "text/javascript", jsx: "text/javascript",
      ts: "text/typescript", tsx: "text/typescript",
      json: "application/json", py: "text/x-python", php: "application/x-httpd-php",
      vue: "text/plain", svelte: "text/plain", md: "text/markdown",
      yml: "text/yaml", yaml: "text/yaml", sql: "text/plain", txt: "text/plain", env: "text/plain",
    };
    return map[ext] || "text/plain";
  }

  function downloadTextFile(fileName, content) {
    const safeName = (fileName || "kod.txt").trim() || "kod.txt";
    const ext = (safeName.split(".").pop() || "txt").toLowerCase();
    try {
      const blob = new Blob([content], { type: guessMime(ext) + ";charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch (_) {}
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    ta.remove();
  }

  function showToast(msg) {
    const toast = document.getElementById("memoryToast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-show");
    clearTimeout(toast._codeToastTimer);
    toast._codeToastTimer = setTimeout(() => toast.classList.remove("is-show"), 2400);
  }

  /* ================================================================
     "/kod" ("/code") SLASH ƏMRİ
     ================================================================ */
  const CODE_TRIGGERS = ["kod", "code"];

  function isCodeCommand(raw) {
    const t = raw.trim();
    if (!t.startsWith("/")) return null;
    const spaceIdx = t.indexOf(" ");
    const cmd = (spaceIdx === -1 ? t.slice(1) : t.slice(1, spaceIdx)).toLowerCase();
    if (!CODE_TRIGGERS.includes(cmd)) return null;
    const prompt = spaceIdx === -1 ? "" : t.slice(spaceIdx + 1).trim();
    return { cmd, prompt };
  }

  const CODE_SYSTEM_PROMPT =
    "Sən Allote AI-nin daxilində işləyən, illər boyu təcrübəsi olan baş proqramçısan (senior/staff " +
    "software engineer). İstifadəçi sənə bir proqramlaşdırma tapşırığı verəcək. Cavabını dəqiq bu " +
    "qaydalarla qur:\n" +
    "1) Kodu HƏMİŞƏ fenced code block içində ver: ```dil\\n...kod...\\n``` — dili mütləq göstər " +
    "(məsələn js, ts, python, html, css, java, php, sql və s.).\n" +
    "2) Yalnız təmiz, işlək, sınaqdan keçmiş məntiqə əsaslanan, best-practice səviyyəli, production-ready " +
    "kod yaz. Mümkün olan ən yaxşı, sadə və effektiv yanaşmanı seç; lazımsız mürəkkəblikdən qaç.\n" +
    "3) Kodun içində qısa, faydalı şərhlər (comment) qoy; dəyişən/funksiya adlarını mənalı seç; " +
    "edge-case-ləri və mümkün xətaları nəzərə al.\n" +
    "4) Kod bloqundan ƏVVƏL 1-3 cümləlik qısa izah, bloqdan SONRA (lazım gələrsə) necə quraşdırıb " +
    "işə salmaq barədə 1-2 cümləlik qısa qeyd yaz. Uzun nəzəri mühazirə vermə — diqqət kodda olsun.\n" +
    "5) Tapşırıq bir neçə fayl/hissə tələb edirsə, hər fayl üçün ayrı fenced code block istifadə et və " +
    "blokdan əvvəl fayl adını qalın şəkildə yaz (məs: **index.js**).\n" +
    "6) Tapşırıq qeyri-müəyyəndirsə belə, ən məntiqli və geniş yayılmış interpretasiyanı seçib birbaşa " +
    "işlək kodu yaz — çoxlu aydınlaşdırıcı sual vermə.\n" +
    "Bütün izahatların Azərbaycan dilində olsun (yalnız kodun özü və texniki terminlər ingiliscə qala bilər).";

  /* ---------------- MİN. GÖZLƏMƏ (Loading animasyası azı X ms görünsün) ---------------- */
  async function withMinDelay(promise, ms) {
    const start = Date.now();
    try {
      const result = await promise;
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      return result;
    } catch (err) {
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      throw err;
    }
  }

  async function callGroqForCode(userPrompt, history, planConfig) {
    if (typeof ALLOTE_CONFIG === "undefined") throw new Error("NO_KEY");
    const key = (ALLOTE_CONFIG.GROQ_API_KEY || "").trim();
    if (!key) throw new Error("NO_KEY");

    let systemPrompt = CODE_SYSTEM_PROMPT;
    if (planConfig) {
      systemPrompt +=
        "\n\n### HAZIRKI PAKET (FAKT) ###\n" +
        "İstifadəçinin bu anda aktiv olan paketi: \"" + planConfig.name + "\".\n" +
        "İstifadəçi sənə \"hansı paketdən istifadə edirəm\", \"hansı model/versiyasan\", " +
        "\"hansı rejimdəsən\" və ya buna bənzər sual versə, CAVABINDA YALNIZ və DƏQIQ " +
        "\"" + planConfig.name + "\" adını istifadə et. Heç vaxt \"Allote-Core\", versiya " +
        "nömrəsi, model adı və ya yuxarıda göstərilməyən başqa AD/RƏQƏM uydurma — bunlar " +
        "SƏNDƏ MÖVCUD DEYİL və uydurmaq YASAQDIR.";
    }
    if (planConfig && planConfig.promptExtra) {
      systemPrompt +=
        "\n\n### AKTİV PAKETİN CAVAB DƏRİNLİYİ QAYDASI (yuxarıdakı ümumi qaydadan ÜSTÜNDÜR, " +
        "ona ciddi əməl et) ###\n" + planConfig.promptExtra;
    }

    const messages = [
      { role: "system", content: systemPrompt },
      ...(history || []).slice(-6),
      { role: "user", content: userPrompt },
    ];

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: ALLOTE_CONFIG.GROQ_MODEL || "openai/gpt-oss-120b",
        messages,
        temperature: planConfig ? planConfig.temperature : 0.35,
        max_tokens: planConfig ? planConfig.maxTokens : 3000,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[Allote AI] Kod modulu Groq xətası:", res.status, errBody);
      throw new Error("API_ERROR");
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || "Bağışla, kod hazırlaya bilmədim.";
  }

  /* ================================================================
     PERFORMANS ANALİZİ (yalnız Proqramçı Rejimində, kod kartındakı
     ⚡ Performans düyməsindən) — kodu 6 konkret meyar üzrə yoxlayır:
     lazımsız DOM əməliyyatları, çox event listener, memory leak,
     təkrarlanan kod, ağır animasiyalar, render problemləri.
     ================================================================ */
  const PERF_SYSTEM_PROMPT =
    "Sən performans üzrə ixtisaslaşmış baş proqramçısan (senior performance engineer). Sənə bir kod parçası " +
    "veriləcək. VƏZİFƏN yalnız performans analizidir — bug, təhlükəsizlik və ya stil məsələlərinə TOXUNMA, " +
    "yalnız performansa fokuslan.\n\n" +
    "AŞAĞIDAKI 6 KATEQORİYANI, DƏQİQ BU SIRA İLƏ, BU BAŞLIQLARLA yoxla:\n" +
    "1) **🌐 Lazımsız DOM əməliyyatları** — dövr içində təkrar DOM sorğusu/dəyişikliyi, cache olunmamış " +
    "selectorlar, lazımsız reflow/layout thrashing.\n" +
    "2) **🎧 Çox sayda / lazımsız event listener** — eyni elementə təkrar bağlanan, heç vaxt silinməyən " +
    "(removeEventListener yoxdur) və ya delegation ilə əvəz oluna bilən listener-lər.\n" +
    "3) **🧠 Memory leak riskləri** — təmizlənməyən timer/interval, saxlanılan lazımsız referanslar, " +
    "closure-larda unudulan böyük obyektlər, silinməyən listener/observer-lər.\n" +
    "4) **🔁 Təkrarlanan kod** — eyni məntiqin bir neçə yerdə təkrarlanması (DRY pozuntusu), funksiyaya " +
    "çıxarıla biləcək bloklar.\n" +
    "5) **🎬 Ağır animasiyalar** — layout/paint-ə səbəb olan property-lərlə (width/height/top/left) " +
    "animasiya, transform/opacity əvəzinə istifadə olunan ağır CSS, throttle/debounce edilməmiş scroll/resize " +
    "əsaslı animasiyalar.\n" +
    "6) **🖼️ Render problemləri** — lazımsız re-render (React/Vue və s. varsa), böyük siyahılarda " +
    "virtualization olmaması, key olmadan render edilən siyahılar, sinxron/bloklayıcı əməliyyatlar.\n\n" +
    "HƏR KATEQORİYA ÜÇÜN:\n" +
    "- Problem varsa: qısa izah et (harada, niyə performansa zərərlidir) və konkret düzəliş təklif et.\n" +
    "- Problem yoxdursa: sadəcə bir sətirlik \"✅ Problem tapılmadı.\" yaz, uzatma.\n\n" +
    "SONDA, yalnız real optimallaşdırma lazımdırsa, **✅ Optimallaşdırılmış kod** başlığı altında düzəldilmiş " +
    "hissəni fenced code block içində ver: ```dil\\n...kod...\\n```. Bütün kodu yenidən yazmaq lazım deyil — " +
    "yalnız dəyişən hissələri göstər.\n\n" +
    "QAYDALAR:\n" +
    "- Təxminlə \"bəlkə\" demə, yalnız koddan əmin olduğun konkret şeyləri yaz.\n" +
    "- Cavab qısa və konkret olsun, lazımsız nəzəri izah vermə.\n" +
    "- Bütün izahatlar Azərbaycan dilində olsun (kod və texniki terminlər ingiliscə qala bilər).";

  async function callGroqForPerf(code, lang) {
    if (typeof ALLOTE_CONFIG === "undefined") throw new Error("NO_KEY");
    const key = (ALLOTE_CONFIG.GROQ_API_KEY || "").trim();
    if (!key) throw new Error("NO_KEY");

    const userPrompt =
      "Bu kodu (" + (lang || "naməlum dil") + ") yuxarıdakı 6 kateqoriya üzrə performans baxımından analiz et:\n\n" +
      "```" + (lang || "") + "\n" + code + "\n```";

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: ALLOTE_CONFIG.GROQ_MODEL || "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: PERF_SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.25,
        max_tokens: 2000,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[Allote AI] Performans modulu Groq xətası:", res.status, errBody);
      const err = new Error("API_ERROR");
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || "Analiz nəticəsi alınmadı.";
  }

  async function handlePerfClick(btn) {
    const block = btn.closest(".code-block");
    const panel = block && block.querySelector("[data-perf-panel]");
    const content = block && block.querySelector("[data-perf-content]");
    if (!block || !panel || !content) return;

    // Artıq açıqdırsa — sadəcə bağla (API-ni təkrar çağırma)
    if (panel.classList.contains("is-open")) {
      panel.classList.remove("is-open");
      setTimeout(() => { if (!panel.classList.contains("is-open")) panel.hidden = true; }, 300);
      return;
    }

    // Artıq bu blok üçün analiz edilibsə — cache-dən göstər
    if (block.dataset.perfDone === "1") {
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add("is-open"));
      return;
    }

    if (btn.classList.contains("is-loading")) return;

    const codeEl = block.querySelector("[data-raw-code]");
    const raw = codeEl ? codeEl.textContent : "";
    if (!raw.trim()) return;
    const cls = [...codeEl.classList].find(c => c.startsWith("language-")) || "";
    const lang = cls.replace("language-", "");

    // Paket/limit yoxlaması (mövcuddursa) — "/kod" ilə eyni qaydaya tabedir
    if (window.AllottePlans && typeof window.AllottePlans.canUseCode === "function") {
      try {
        const planCheck = window.AllottePlans.canUseCode();
        if (!planCheck.allowed) {
          showToast(planCheck.reason || "Bugünkü kod limitin bitib.");
          return;
        }
      } catch (_) {}
    }

    btn.classList.add("is-loading");
    btn.disabled = true;
    panel.hidden = false;
    content.innerHTML = '<div class="code-block__perf-loading">Kod performans üçün analiz olunur…</div>';
    requestAnimationFrame(() => panel.classList.add("is-open"));

    try {
      const result = await withMinDelay(callGroqForPerf(raw, lang), 1000);
      content.innerHTML = renderContentWithCode(result);
      enhance(content);
      block.dataset.perfDone = "1";
    } catch (err) {
      let msg = "Performans analizi alınmadı 😕 Bir az sonra yenidən sınayın.";
      if (err && err.message === "NO_KEY") msg = "Groq API açarı qoşulmayıb — index.html-də GROQ_API_KEY-i əlavə edin.";
      else if (err && err.status === 429) msg = "Groq limiti dolub (429) ⏳ — bir az gözləyib yenidən sınayın.";
      content.innerHTML = `<div class="code-block__perf-error">${escapeHtml(msg)}</div>`;
      block.dataset.perfDone = "0";
    } finally {
      btn.classList.remove("is-loading");
      btn.disabled = false;
    }
  }

  async function handleSend(rawText, conv, helpers) {
    const parsed = isCodeCommand(rawText);
    if (!parsed) return false;

    helpers.addUserMessage(rawText);

    if (!parsed.prompt) {
      helpers.addAssistantMessage("Nə cür kod istədiyini də yaz, məs: `/kod React-da todo list komponenti (dark tema ilə)`");
      return true;
    }

    // Paket/limit yoxlaması (Allote Okush / Rosh / BVERO) — yalnız kod əmrinə aiddir
    let planCheck = { allowed: true, tier: "okush", plan: null };
    if (window.AllottePlans) {
      try { planCheck = window.AllottePlans.canUseCode(); } catch (_) {}
    }
    if (!planCheck.allowed) {
      helpers.addAssistantMessage(
        `🔒 ${planCheck.reason || "Bugünkü kod limitin bitib."}\n\n` +
        "Yuxarıdakı ⚙️-yə bənzər ikonanın yanındakı **Kod Paketləri** düyməsindən Promokod daxil edib Bəxt Çarxını çevirə bilərsən."
      );
      return true;
    }

    const chatInner = document.getElementById("chatInner");
    if (chatInner.querySelector(".welcome")) chatInner.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "msg msg--ai";
    wrap.innerHTML = `
      <img src="menu.jpg" alt="Allote AI" class="logo-img logo-img--msg is-thinking">
      <div class="msg__bubble code-typing">
        <span class="code-typing__brackets">&lt;/&gt;</span>
        <span>Kod hazırlanır<span class="img-dots"><span>.</span><span>.</span><span>.</span></span></span>
      </div>
    `;
    chatInner.appendChild(wrap);
    helpers.scrollToBottom();
    try { if (window.AllotteSound) window.AllotteSound.play("loading", { loop: true }); } catch (_) {}

    try {
      const historyBeforeThis = conv.messages.slice(0, -1); // sonuncu (indi əlavə etdiyimiz user mesajı) çıxarılır
      const answer = await withMinDelay(callGroqForCode(parsed.prompt, historyBeforeThis, planCheck.plan), 5000);
      wrap.remove();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("success"); } } catch (_) {}
      helpers.addAssistantMessage(answer);
      try { if (window.AllottePlans) window.AllottePlans.registerUsage(); } catch (_) {}
      try {
        if (window.AllottePlans && planCheck.limit != null) {
          const used = planCheck.limit - planCheck.remaining + 1;
          showToast(`${planCheck.plan.name}: bugün ${used}/${planCheck.limit} istifadə edildi`);
        }
      } catch (_) {}
      try { if (window.AllotteMemory) window.AllotteMemory.extractFromExchange(rawText, answer, conv.id); } catch (_) {}
    } catch (err) {
      wrap.remove();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("error"); } } catch (_) {}
      if (err.message === "NO_KEY") {
        helpers.addAssistantMessage(
          "Hələ Groq API açarı qoşulmayıb 🙈\n`index.html` faylını aç, `GROQ_API_KEY: \"\"` yerinə öz açarını yaz."
        );
      } else {
        helpers.addAssistantMessage("Bağışla, kodu hazırlaya bilmədim 😕 Bir az sonra yenidən cəhd et.");
      }
    }
    return true;
  }

  /* ================================================================
     FAVORİLƏR PANELİ
     ================================================================ */
  function relativeTime(ts) {
    const diff = Date.now() - ts, min = 60000, hr = 3600000, day = 86400000;
    if (diff < min) return "indicə";
    if (diff < hr) return Math.floor(diff / min) + " dəq əvvəl";
    if (diff < day) return Math.floor(diff / hr) + " saat əvvəl";
    if (diff < day * 30) return Math.floor(diff / day) + " gün əvvəl";
    return new Date(ts).toLocaleDateString("az-AZ");
  }

  function renderFavoritesList() {
    const body = document.getElementById("codeFavBody");
    if (!body) return;
    const list = loadFavorites();
    if (!list.length) {
      body.innerHTML = `<p class="codefav-empty">Hələ favorit kod yoxdur.<br>Kod bloklarının başlığındakı ⭐ düyməsinə bas — bura, brauzerinə daimi yaddaşa düşəcək.</p>`;
      return;
    }
    body.innerHTML = list.map(f => {
      const meta = langMeta(f.lang);
      const langClass = (f.lang || "plaintext").replace(/[^a-z0-9+#.\-]/g, "") || "plaintext";
      return `
        <div class="code-block codefav-card" data-fav-id="${f.id}">
          <div class="code-block__header">
            <span class="code-block__dot" style="background:${meta.color}"></span>
            <span class="code-block__lang">${escapeHtml(meta.label)}</span>
            <span class="code-block__lines">${relativeTime(f.savedAt)}</span>
            <div class="code-block__actions">
              <button type="button" class="code-block__btn code-block__copy" data-fav-copy title="Kopyala" aria-label="Kopyala">
                <svg viewBox="0 0 24 24" fill="none" class="icon-copy"><rect x="9" y="9" width="11" height="11" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="M5 15V5a2 2 0 0 1 2-2h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                <svg viewBox="0 0 24 24" fill="none" class="icon-check"><path d="M5 12.5 10 17l9-10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <button type="button" class="code-block__btn code-block__btn--danger" data-fav-remove title="Sil" aria-label="Sil">
                <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 .7 12a2 2 0 0 0 2 1.9h4.6a2 2 0 0 0 2-1.9L17 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
            </div>
          </div>
          <div class="code-block__scroll"><pre class="code-block__pre"><code class="hljs language-${escapeHtml(langClass)}" data-raw-code>${escapeHtml(f.code)}</code></pre></div>
        </div>
      `;
    }).join("");

    body.querySelectorAll("pre code[data-raw-code]").forEach(el => {
      try { window.hljs && window.hljs.highlightElement(el); } catch (_) {}
    });
    body.querySelectorAll("[data-fav-copy]").forEach(btn => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".codefav-card");
        copyToClipboard(card.querySelector("[data-raw-code]").textContent);
        card.classList.add("is-copied");
        setTimeout(() => card.classList.remove("is-copied"), 1500);
      });
    });
    body.querySelectorAll("[data-fav-remove]").forEach(btn => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".codefav-card");
        removeFavorite(card.dataset.favId);
        renderFavoritesList();
        showToast("Kod favorilərdən silindi");
      });
    });
  }

  function openFavModal() {
    const overlay = document.getElementById("codeFavOverlay");
    if (!overlay) return;
    renderFavoritesList();
    overlay.classList.add("is-open");
  }
  function closeFavModal() {
    const overlay = document.getElementById("codeFavOverlay");
    if (overlay) overlay.classList.remove("is-open");
  }

  /* ================================================================
     PROQRAMÇI REJİMİ (Developer Mode)
     ================================================================ */
  function isDevMode() {
    try { return localStorage.getItem(nsKey(STORAGE_DEV_MODE)) === "1"; } catch (_) { return false; }
  }

  /* ---------------- KEÇİD ANİMASYASI (overlay) ---------------- */
  let transitionOverlayEl = null;
  function buildTransitionOverlay() {
    if (transitionOverlayEl) return transitionOverlayEl;
    transitionOverlayEl = document.createElement("div");
    transitionOverlayEl.id = "devTransitionOverlay";
    transitionOverlayEl.className = "dev-transition";
    transitionOverlayEl.innerHTML = `
      <div class="dev-transition__card">
        <div class="dev-transition__brackets">&lt;/&gt;</div>
        <div class="dev-transition__bar"><span></span></div>
        <div class="dev-transition__text" data-dt-text></div>
      </div>
    `;
    document.body.appendChild(transitionOverlayEl);
    return transitionOverlayEl;
  }

  // Ekranı qısa müddət örtür, örtülü ikən `applyFn`-i işə salır (görünüşü sərt
  // dəyişmədən əvvəl), sonra yumşaq şəkildə açılır. `onDone` overlay bağlananda çağrılır.
  function playDevTransition(turningOn, applyFn, onDone) {
    const overlay = buildTransitionOverlay();
    overlay.querySelector("[data-dt-text]").textContent = turningOn
      ? "Proqramçı Rejimi aktivləşdirilir…"
      : "Adi rejimə qayıdılır…";
    overlay.classList.toggle("dev-transition--off", !turningOn);
    document.body.classList.add("no-scroll");

    requestAnimationFrame(() => overlay.classList.add("is-active"));

    clearTimeout(overlay._t1);
    clearTimeout(overlay._t2);
    overlay._t1 = setTimeout(() => { try { applyFn(); } catch (_) {} }, 300);
    overlay._t2 = setTimeout(() => {
      overlay.classList.remove("is-active");
      document.body.classList.remove("no-scroll");
      if (typeof onDone === "function") onDone();
    }, 820);
  }

  // Proqramçı Rejimi aktiv/deaktiv olanda mesaj sahəsinin placeholder-ini
  // Code Review & Fix Mode-a uyğun dəyişirik ki, istifadəçi nə edə biləcəyini görsün.
  const DEV_MODE_PLACEHOLDER = "Kodunu yapışdır və ya 📎 ilə fayl(lar) yüklə (HTML, CSS, JS…) — Allote AI oxuyub düzəldəcək və yenilənmiş faylı geri verəcək…";
  const NORMAL_PLACEHOLDER = "Allote-a yaz…";
  function syncComposerPlaceholder(devOn) {
    const msgInput = document.getElementById("messageInput");
    if (msgInput) msgInput.placeholder = devOn ? DEV_MODE_PLACEHOLDER : NORMAL_PLACEHOLDER;
  }

  // Toggle düyməsinə klik olunanda — animasiyalı keçidlə teması da dəyişdirir
  function toggleDevMode() {
    const turningOn = !isDevMode();
    playDevTransition(turningOn, () => {
      const devBtn = document.getElementById("devModeBtn");
      if (!turningOn) {
        let prev = "dark";
        try { prev = localStorage.getItem(nsKey(STORAGE_PREV_THEME)) || "dark"; } catch (_) {}
        try { localStorage.setItem(nsKey(STORAGE_DEV_MODE), "0"); } catch (_) {}
        document.body.classList.remove("dev-mode");
        if (devBtn) devBtn.classList.remove("is-active");
        try { if (window.AllotteFiles) window.AllotteFiles.clearPendingFiles(); } catch (_) {}
        if (window.AllotteChat && typeof window.AllotteChat.applyTheme === "function") {
          window.AllotteChat.applyTheme(prev);
        } else {
          document.documentElement.setAttribute("data-theme", prev);
        }
      } else {
        const current = document.documentElement.getAttribute("data-theme") || "dark";
        if (current !== "dev") { try { localStorage.setItem(nsKey(STORAGE_PREV_THEME), current); } catch (_) {} }
        try { localStorage.setItem(nsKey(STORAGE_DEV_MODE), "1"); } catch (_) {}
        document.documentElement.setAttribute("data-theme", "dev");
        document.body.classList.add("dev-mode");
        if (devBtn) devBtn.classList.add("is-active");
        document.querySelectorAll("[data-theme-btn]").forEach(btn => btn.classList.remove("is-active"));
      }
      syncComposerPlaceholder(turningOn);
    }, () => {
      showToast(turningOn ? "</> Proqramçı rejimi aktivdir — kodunu göndər, tam review edim" : "Proqramçı rejimi bağlandı");
    });
  }

  // script.js-dəki tema kartlarına klik olunanda çağırılır — dev flag-ı SƏSSİZCƏ təmizləyir
  // (data-theme-ə toxunmur, çünki script.js özü dərhal düzgün temanı tətbiq edəcək)
  function exitDevMode() {
    if (!isDevMode()) return;
    try { localStorage.setItem(nsKey(STORAGE_DEV_MODE), "0"); } catch (_) {}
    document.body.classList.remove("dev-mode");
    const devBtn = document.getElementById("devModeBtn");
    if (devBtn) devBtn.classList.remove("is-active");
    try { if (window.AllotteFiles) window.AllotteFiles.clearPendingFiles(); } catch (_) {}
    syncComposerPlaceholder(false);
  }

  function bindUI() {
    const devBtn = document.getElementById("devModeBtn");
    const favBtn = document.getElementById("codeFavBtn");
    const closeFavBtn = document.getElementById("closeCodeFav");
    const favOverlay = document.getElementById("codeFavOverlay");
    const clearFavBtn = document.getElementById("codeFavClearAll");

    if (devBtn) {
      devBtn.addEventListener("click", toggleDevMode);
      // script.js artıq düzgün data-theme-i qoyub (initTheme dev bayrağını nəzərə alır) —
      // burada sadəcə düymənin/body class-ının vizual vəziyyətini sinxronlaşdırırıq
      if (isDevMode()) {
        devBtn.classList.add("is-active");
        document.body.classList.add("dev-mode");
      }
      syncComposerPlaceholder(isDevMode());
    }
    if (favBtn) favBtn.addEventListener("click", openFavModal);
    if (closeFavBtn) closeFavBtn.addEventListener("click", closeFavModal);
    if (favOverlay) favOverlay.addEventListener("click", (e) => { if (e.target === favOverlay) closeFavModal(); });
    if (clearFavBtn) clearFavBtn.addEventListener("click", () => {
      if (!loadFavorites().length) return;
      if (confirm("Bütün favorit kodlar həmişəlik silinsin?")) {
        saveFavorites([]);
        renderFavoritesList();
      }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFavModal(); });
  }

  function init() {
    bindUI();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.AllotteCode = {
    isCodeCommand,
    handleSend,
    renderContentWithCode,
    enhance,
    exitDevMode,
    isDevMode,
  };
})();

/* ===== filesreview.js ===== */
/* =========================================================
   ALLOTE AI — FAYL ANALİZ MODULU (Proqramçı Rejimi)
   ---------------------------------------------------------
   Proqramçı Rejimində 📎 düyməsi ilə bir neçə fayl (HTML/CSS/
   JS və s.) seçilib birlikdə göndərilə bilər. Fayl sayı
   istifadəçinin hesab səviyyəsinə (Allote Okush/Rosh/BVERO)
   görə məhdudlaşdırılır. Limit daxilindədirsə, bütün fayllar
   TƏK bir layihə kimi Groq-a göndərilir və qarşılıqlı
   əlaqələr (HTML/CSS/JS bağlantıları, import/export, missing
   file, broken link, console error riski, performans və
   təhlükəsizlik) analiz edilir.
   ========================================================= */

(() => {
  "use strict";

  // Paket səviyyəsinə görə İCAZƏ VERİLƏN MAKSİMUM fayl sayı.
  // Prioritet: Allote BVERO (20) > Allote Rosh (15) > Allote Okush (10).
  const FILE_LIMITS = { okush: 10, rosh: 15, bvero: 20, unlimited: Infinity };
  const MAX_FILE_CHARS = 15000; // hər fayl üçün max. simvol (token limitini qorumaq üçün)

  // Paketə görə BÜTÜN fayllar birlikdə maks. simvol limiti (413 "payload too large" xətasının qarşısını alır)
  const TOTAL_CHAR_LIMITS = { okush: 15000, rosh: 50000, bvero: 125000, unlimited: Infinity };

  // Yalnız mətn əsaslı fayllara icazə veririk (binar fayllar readAsText ilə korlanmış
  // məzmun yaradır və bu, Groq sorğusunu 400 xətası ilə pozur — real problem bu idi)
  const ALLOWED_TEXT_EXT = [
    "js", "jsx", "ts", "tsx", "css", "scss", "sass", "less",
    "html", "htm", "json", "md", "txt", "xml", "yml", "yaml",
    "py", "php", "java", "c", "cpp", "h", "cs", "sql", "sh", "env"
  ];

  function getExt(name) {
    const i = name.lastIndexOf(".");
    return i === -1 ? "" : name.slice(i + 1).toLowerCase();
  }

  function isAllowedTextFile(file) {
    const ext = getExt(file.name);
    if (ALLOWED_TEXT_EXT.includes(ext)) return true;
    // MIME növü açıq şəkildə "text/" ilə başlayırsa, uzantı siyahıda olmasa belə qəbul et
    if (file.type && file.type.startsWith("text/")) return true;
    return false;
  }

  let pendingFiles = []; // [{ name, size, content, truncated }]

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function showToast(msg) {
    const toast = document.getElementById("memoryToast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-show");
    clearTimeout(toast._filesToastTimer);
    toast._filesToastTimer = setTimeout(() => toast.classList.remove("is-show"), 2600);
  }

  /* ================================================================
     PAKET SƏVİYYƏSİNƏ GÖRƏ FAYL LİMİTİ YOXLAMASI
     ================================================================ */
  function getTier() {
    try {
      if (window.AllottePlans && typeof window.AllottePlans.getEffectiveTier === "function") {
        return window.AllottePlans.getEffectiveTier();
      }
    } catch (_) {}
    return "okush";
  }

  function getTotalCharLimit() {
    const tier = getTier();
    return TOTAL_CHAR_LIMITS[tier] != null ? TOTAL_CHAR_LIMITS[tier] : TOTAL_CHAR_LIMITS.okush;
  }

  function checkFileLimit(count) {
    const tier = getTier();
    const max = FILE_LIMITS[tier] != null ? FILE_LIMITS[tier] : FILE_LIMITS.okush;
    if (count <= max) return { allowed: true, tier, max };
    // BVERO — ən yüksək səviyyə olduğu üçün "daha yüksək səviyyə" mesajı deyil, "limit aşıldı" göstərilir
    const reason = tier === "bvero"
      ? "Fayl limiti aşıldı."
      : "Bu əməliyyat üçün daha yüksək hesab səviyyəsi tələb olunur.";
    return { allowed: false, tier, max, reason };
  }

  /* ================================================================
     FAYLLARIN OXUNMASI + SİYAHIYA ƏLAVƏ
     ================================================================ */
  function readFileAsText(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsText(file);
    });
  }

  async function addFiles(fileList) {
    const arr = Array.from(fileList || []);
    const rejected = [];
    const totalLimit = getTotalCharLimit();
    let totalChars = pendingFiles.reduce((sum, f) => sum + f.content.length, 0);
    for (const file of arr) {
      if (pendingFiles.some(f => f.name === file.name && f.size === file.size)) continue; // dublikatı ötür
      if (!isAllowedTextFile(file)) {
        rejected.push(file.name);
        continue;
      }
      let content = await readFileAsText(file);
      let truncated = false;

      // Hər fayl üçün fərdi limit
      if (content.length > MAX_FILE_CHARS) {
        content = content.slice(0, MAX_FILE_CHARS);
        truncated = true;
      }

      // BÜTÜN fayllar birlikdə paketin limitini keçməsin (413 xətasının qarşısını almaq üçün)
      const remaining = totalLimit - totalChars;
      if (remaining <= 0) {
        rejected.push(`${file.name} (ümumi fayl limiti dolub)`);
        continue;
      }
      if (content.length > remaining) {
        content = content.slice(0, remaining);
        truncated = true;
      }

      totalChars += content.length;
      pendingFiles.push({ name: file.name, size: file.size, content, truncated });
    }
    if (rejected.length) {
      const msg = `⚠️ Dəstəklənməyən/limit aşan fayl(lar) əlavə edilmədi: ${rejected.join(", ")}`;
      showToast(msg);
      try {
        if (window.AllotteNotify && typeof window.AllotteNotify.push === "function") {
          window.AllotteNotify.push(msg);
        }
      } catch (_) {}
    }
    renderChips();

    const check = checkFileLimit(pendingFiles.length);
    if (!check.allowed) {
      const msg = `⚠️ ${pendingFiles.length} fayl seçilib (maks. ${check.max}) — göndərəndə "${check.reason}" mesajı görünəcək.`;
      showToast(msg);
      try {
        if (window.AllotteNotify && typeof window.AllotteNotify.push === "function") {
          window.AllotteNotify.push(msg);
        }
      } catch (_) {}
    }
  }

  function removeFile(idx) {
    pendingFiles.splice(idx, 1);
    renderChips();
  }

  function clearPendingFiles() {
    pendingFiles = [];
    renderChips();
  }

  /* ================================================================
     ÇİPLƏR (seçilmiş fayllar) — composer-in üstündə
     ================================================================ */
  function renderChips() {
    const wrap = document.getElementById("devFilesChips");
    if (!wrap) return;
    if (!pendingFiles.length) {
      wrap.hidden = true;
      wrap.innerHTML = "";
      return;
    }
    wrap.hidden = false;
    const limitInfo = checkFileLimit(pendingFiles.length);
    wrap.innerHTML =
      pendingFiles.map((f, i) => `
        <span class="dev-file-chip ${(!limitInfo.allowed && i >= limitInfo.max) ? "is-over-limit" : ""}" data-file-idx="${i}">
          <svg viewBox="0 0 24 24" fill="none" class="dev-file-chip__icon"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-6-6Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 2v6h6" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
          <span class="dev-file-chip__name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
          <span class="dev-file-chip__size">${formatSize(f.size)}</span>
          <button type="button" class="dev-file-chip__remove" data-file-remove="${i}" aria-label="Sil" title="Sil">×</button>
        </span>
      `).join("") +
      `<button type="button" class="dev-file-chip dev-file-chip--clear" id="devFilesClearAll">Hamısını təmizlə</button>` +
      `<span class="dev-file-chip__count ${limitInfo.allowed ? "" : "is-over"}">${pendingFiles.length}/${limitInfo.max === Infinity ? "∞" : limitInfo.max}</span>`;

    wrap.querySelectorAll("[data-file-remove]").forEach(btn => {
      btn.addEventListener("click", () => removeFile(Number(btn.dataset.fileRemove)));
    });
    const clearBtn = document.getElementById("devFilesClearAll");
    if (clearBtn) clearBtn.addEventListener("click", clearPendingFiles);
  }

  /* ================================================================
     GROQ-A ÇOX-FAYLLI LAYİHƏ ANALİZİ SORĞUSU
     ================================================================ */
  const MULTI_FILE_SYSTEM_PROMPT =
    "Sən illər boyu təcrübəsi olan baş proqramçısan (senior/staff software engineer) və sənə TƏK bir " +
    "faylı deyil, eyni layihəyə aid BİR NEÇƏ faylı (HTML, CSS, JS, TS, React, Node, Python və s. qarışıq ola bilər) " +
    "birlikdə göndərəcəklər. Vəzifən bu faylları AYRI-AYRI deyil, BİR-BİRİ İLƏ ƏLAQƏLİ TAM BİR LAYİHƏ kimi analiz " +
    "etmək VƏ istifadəçi konkret bir dəyişiklik/düzəliş istəyibsə onu faylların içində birbaşa tətbiq edib " +
    "yenilənmiş faylları qaytarmaqdır (sadəcə \"belə et\" deyib buraxma — özün kodda et).\n\n" +
    "CAVABINI BU BAŞLIQLARLA QUR (yalnız aid olan bölmələri göstər, problemsiz bölmədə qısaca " +
    "\"✅ Problem tapılmadı.\" yaz, boş bölmə yazma):\n" +
    "1) **📁 Ümumi baxış** — neçə fayl var, layihə nə növdür, fayllar bir-biri ilə necə bağlıdır (1-3 cümlə).\n" +
    "2) **🔗 HTML/CSS/JS əlaqələri** — `<link>`, `<script>`, `import`/`require` və s. vasitəsilə fayllar " +
    "arasındakı bağlantıların doğru işlədiyini yoxla.\n" +
    "3) **📦 Import/Export problemləri** — səhv yol, mövcud olmayan export, dövri (circular) import, " +
    "istifadə olunmayan import və s.\n" +
    "4) **❌ Missing file səhvləri** — kodda istinad olunan, amma göndərilən fayllar arasında olmayan " +
    "fayl/resurslar (şəkil, font, modul və s.).\n" +
    "5) **🔌 Broken linklər** — `href`/`src`/`url()` daxilində mövcud olmayan və ya səhv yola yönləndirən " +
    "linklər.\n" +
    "6) **🖥️ Console error riski yaradan hissələr** — undefined dəyişən/funksiya istifadəsi, DOM elementi " +
    "tapılmadan ona müraciət, tip uyğunsuzluğu və bənzər runtime xəta riskləri.\n" +
    "7) **⚡ Performans problemləri** — lazımsız DOM əməliyyatları, ağır dövrələr, optimallaşdırma tövsiyələri.\n" +
    "8) **🔒 Təhlükəsizlik problemləri** — XSS, açıq API açarı/parol, düzgün olmayan validasiya, həssas " +
    "datanın client-side saxlanması.\n" +
    "9) **✅ Yenilənmiş fayllar** — istifadəçi konkret bir düzəliş/əlavə İSTƏYİBSƏ (mətn qeydi ilə) VƏ YA " +
    "real problem tapılıbsa, dəyişikliyin tətbiq olunduğu faylın TAM, BÜTÖV, son versiyasını ver — hissə/parça " +
    "yox, faylın hamısını, çünki istifadəçi bu kodu birbaşa öz faylı kimi saxlayıb işlədəcək. " +
    "\"...qalan hissə eyni qalır...\" kimi ifadələr işlətmə. Hər dəyişən fayl üçün AYRI fenced code block " +
    "istifadə et: ```dil\\n...tam kod...\\n```, bloqdan DƏRHAL ƏVVƏL fayl adını qalın şəkildə, İSTİFADƏÇİNİN " +
    "GÖNDƏRDİYİ ORİJİNAL FAYL ADI VƏ UZANTISI İLƏ EYNİ yaz (məs: göndərilən fayl \"script.js\" idisə **script.js** " +
    "yaz — adını dəyişmə). Dəyişməyən faylları təkrar yazma.\n\n" +
    "QAYDALAR:\n" +
    "- İstifadəçi mesajında konkret bir istək/təlimat (məs. \"bu bug-ı düzəlt\", \"bu düyməni əlavə et\") varsa, " +
    "həmin dəyişikliyi MÜTLƏQ faylların içində tətbiq et və 9-cu bölmədə tam yenilənmiş faylı ver — sadəcə " +
    "nəzəri izahla kifayətlənmə.\n" +
    "- Təxminlə \"bəlkə\" demə — yalnız göndərilən kodlardan əmin olduğun konkret problemləri yaz.\n" +
    "- Fayllar arasında REAL əlaqə/problem yoxdursa, bunu uydurma — sadəcə qeyd et ki, fayllar bir-birindən " +
    "asılı deyil və ya əlaqə tapılmadı.\n" +
    "- Bütün izahatlar Azərbaycan dilində olsun (kod və texniki terminlər ingiliscə qala bilər).";

  function langForFile(name) {
    const ext = (name.split(".").pop() || "").toLowerCase();
    const map = {
      js: "javascript", mjs: "javascript", jsx: "jsx", ts: "typescript", tsx: "tsx",
      html: "html", htm: "html", css: "css", scss: "scss", json: "json",
      py: "python", php: "php", vue: "vue", svelte: "svelte", md: "markdown",
      yml: "yaml", yaml: "yaml", sql: "sql",
    };
    return map[ext] || ext || "text";
  }

  async function callGroqForFiles(files, userExtraText) {
    if (typeof ALLOTE_CONFIG === "undefined") throw new Error("NO_KEY");
    const key = (ALLOTE_CONFIG.GROQ_API_KEY || "").trim();
    if (!key) throw new Error("NO_KEY");

    let userPrompt = `Bu layihəyə aid ${files.length} fayl var. Bütün faylları BİRLİKDƏ, bir-biri ilə əlaqəli TAM layihə kimi analiz et:\n\n`;
    files.forEach((f) => {
      userPrompt += `**${f.name}**\n\`\`\`${langForFile(f.name)}\n${f.content}${f.truncated ? "\n/* ...fayl uzun olduğu üçün burada kəsildi... */" : ""}\n\`\`\`\n\n`;
    });
    if (userExtraText && userExtraText.trim()) {
      userPrompt += `\nİstifadəçinin əlavə qeydi: ${userExtraText.trim()}`;
    }

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: ALLOTE_CONFIG.GROQ_MODEL || "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: MULTI_FILE_SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 4000,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[Allote AI] Fayl analiz modulu Groq xətası:", res.status, errBody);
      const err = new Error("API_ERROR");
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || "Analiz nəticəsi alınmadı.";
  }

  /* ---------------- MİN. GÖZLƏMƏ (loading animasiyası azı X ms görünsün) ---------------- */
  async function withMinDelay(promise, ms) {
    const start = Date.now();
    try {
      const result = await promise;
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      return result;
    } catch (err) {
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      throw err;
    }
  }

  /* ================================================================
     script.js-dəki composerForm submit-i buradan çağırır
     (AllotteImage/AllotteCode ilə eyni "handleSend(text, conv, helpers)" formatı)
     ================================================================ */
  async function handleSend(rawText, conv, helpers) {
    if (!pendingFiles.length) return false;

    const count = pendingFiles.length;
    const names = pendingFiles.map(f => f.name).join(", ");
    const userMsgText = (rawText && rawText.trim())
      ? `${rawText.trim()}\n\n📎 ${count} fayl əlavə edildi: ${names}`
      : `📎 ${count} fayl analiz üçün göndərildi: ${names}`;

    helpers.addUserMessage(userMsgText);

    // 1) Fayl sayı limiti — hesab səviyyəsinə görə (Okush 10 / Rosh 15 / BVERO 20)
    const fileLimitCheck = checkFileLimit(count);
    if (!fileLimitCheck.allowed) {
      helpers.addAssistantMessage(fileLimitCheck.reason);
      clearPendingFiles();
      return true;
    }

    // 2) Paketin gündəlik istifadə limiti (Rosh/BVERO) — "/kod" ilə eyni qayda
    let planUsageToRegister = false;
    if (window.AllottePlans && typeof window.AllottePlans.canUseCode === "function") {
      try {
        const planCheck = window.AllottePlans.canUseCode();
        if (!planCheck.allowed) {
          helpers.addAssistantMessage(planCheck.reason || "Bugünkü limit bitib.");
          clearPendingFiles();
          return true;
        }
        if (planCheck.limit != null) planUsageToRegister = true;
      } catch (_) {}
    }

    const filesSnapshot = pendingFiles.slice();
    clearPendingFiles();

    try {
      const answer = await withMinDelay(callGroqForFiles(filesSnapshot, rawText), 1500);
      helpers.addAssistantMessage(answer);
      if (planUsageToRegister && window.AllottePlans) {
        try { window.AllottePlans.registerUsage(); } catch (_) {}
      }
    } catch (err) {
      let msg = "Fayl analizi alınmadı 😕 Bir az sonra yenidən sınayın.";
      if (err && err.message === "NO_KEY") msg = "Groq API açarı qoşulmayıb — index.html-də GROQ_API_KEY-i əlavə edin.";
      else if (err && err.status === 429) msg = "Groq limiti dolub (429) ⏳ — bir az gözləyib yenidən sınayın.";
      else if (err && err.status === 413) msg = "Fayllar birlikdə çox böyükdür 😕 — daha az fayl seçin və ya kiçik hissələrlə göndərin.";
      else if (err && err.status) msg = `Fayl analizi alınmadı 😕 (xəta kodu: ${err.status}) Bir az sonra yenidən sınayın.`;
      helpers.addAssistantMessage(msg);
    }

    return true;
  }

  /* ================================================================
     UI BAĞLANTISI — 📎 düyməsi + gizli file input
     ================================================================ */
  function bindUI() {
    const attachBtn = document.getElementById("devFileAttachBtn");
    const fileInput = document.getElementById("devFileInput");
    if (attachBtn && fileInput) {
      attachBtn.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        if (fileInput.files && fileInput.files.length) {
          await addFiles(fileInput.files);
        }
        fileInput.value = "";
      });
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }

  window.AllotteFiles = {
    hasPendingFiles: () => pendingFiles.length > 0,
    handleSend,
    clearPendingFiles,
  };
})();

/* ===== script.js ===== */
/* =========================================================
   ALLOTE AI — CHAT MƏNTİQİ
   ========================================================= */

(() => {
  "use strict";

  const chatInner   = document.getElementById("chatInner");
  const chatBox     = document.getElementById("chat");
  const form        = document.getElementById("composerForm");
  const input       = document.getElementById("messageInput");
  const sendBtn     = document.getElementById("sendBtn");
  const clearBtn    = document.getElementById("clearChat");
  const scrollBtn   = document.getElementById("scrollBottomBtn");

  const sidebar         = document.getElementById("sidebar");
  const sidebarToggle   = document.getElementById("sidebarToggle");
  const sidebarOverlay  = document.getElementById("sidebarOverlay");
  const newChatBtn      = document.getElementById("newChatBtn");
  const conversationList = document.getElementById("conversationList");

  const settingsBtn     = document.getElementById("settingsBtn");
  const settingsOverlay = document.getElementById("settingsOverlay");
  const closeSettings   = document.getElementById("closeSettings");
  const themeCards       = document.querySelectorAll("[data-theme-btn]");
  const deleteAllBtn    = document.getElementById("deleteAllChats");

  const STORAGE_THEME         = "allote_theme";
  const STORAGE_CONVERSATIONS = "allote_conversations";
  const STORAGE_ACTIVE_ID     = "allote_active_conversation";
  const STORAGE_OLD_HISTORY   = "allote_history"; // köhnə tək-söhbət formatı
  const MAX_HISTORY_PAIRS = 14; // Groq-a göndərilən son mesaj sayı

  /* ================================================================
     PROQRAMÇI REJİMİ — CODE REVIEW & FIX MODE
     (devModeBtn / body.dev-mode aktiv olanda söhbətin sistem
     təlimatını əvəz edir ki, Allote AI əsl "baş proqramçı" kimi
     tam layihə analizi apara bilsin — təkcə bug tapmaqla kifayətlənməsin.)
     ================================================================ */
  const DEV_MODE_SYSTEM_PROMPT =
    "Sən artıq adi AI köməkçisi deyilsən — sən \"Allote AI Proqramçı Rejimi\" (Code Review & Fix Mode) " +
    "kimi işləyirsən: illər boyu təcrübəsi olan baş proqramçı (senior/staff software engineer) roluna keçmisən.\n\n" +
    "ƏSAS VƏZİFƏN:\n" +
    "İstifadəçi sənə HTML, CSS, JavaScript, TypeScript, React, Node.js, Python və ya digər dillərdə tək fayl, " +
    "bir neçə fayldan ibarət layihə, tam website/web app kodu göndərəcək (bəzən şəkil və ya link şəklində də ola bilər). " +
    "Sən bu layihəni PEŞƏKAR PROQRAMÇI kimi TAM analiz etməlisən. Sadəcə səhv/bug tapmaq KİFAYƏT DEYİL — " +
    "kodun keyfiyyətini, performansını, təhlükəsizliyini və dizayn/arxitektura strukturunu da yoxlamalısan.\n\n" +
    "CAVABINI BU STRUKTURLA QUR (yalnız aid olan bölmələri göstər, boş bölməni yazma):\n" +
    "1) **Ümumi qiymətləndirmə** — 1-3 cümləlik qısa xülasə: kod nə edir, ümumi vəziyyəti necədir.\n" +
    "2) **🐞 Səhvlər / Buglar** — tapılan hər səhvi qısa izah et (harada, niyə səhvdir, nəyə səbəb olur).\n" +
    "3) **🔒 Təhlükəsizlik** — mümkün zəiflikləri qeyd et (məs: XSS, injection, açıq API açarı, düzgün olmayan validasiya, " +
    "həssas datanın client-side saxlanması və s.). Əgər kritik təhlükəsizlik riski (məs. kodda açıq API açarı) görsən, " +
    "bunu MÜTLƏQ vurğula və təhlükəsiz alternativ təklif et (məs: backend/proxy vasitəsilə açarı gizlətmək) — " +
    "AMMA istifadəçinin göndərdiyi açar/kimlik məlumatlarını heç vaxt təkrar çap etmə, sadəcə harada olduğunu göstər.\n" +
    "4) **⚡ Performans** — lazımsız re-render, yaddaş sızması, ağır dövrələr, optimallaşdırma tövsiyələri.\n" +
    "5) **🎨 Kod keyfiyyəti və struktur** — oxunaqlılıq, adlandırma, təkrarlanan kod (DRY), best-practice, " +
    "fayl/qovluq strukturu, komponentləşdirmə tövsiyələri.\n" +
    "6) **✅ Düzəldilmiş kod** — tapılan bütün problemləri həll edən TƏMİZ, İŞLƏK, production-ready kodu ver. " +
    "VACİB: hissə/parça yox, hər faylın TAM, BÜTÖV, son versiyasını ver (istifadəçi bu kodu birbaşa öz faylı " +
    "kimi saxlayıb işlədə bilməlidir) — \"...qalan hissə eyni qalır...\" kimi ifadələr işlətmə. " +
    "Kodu HƏMİŞƏ fenced code block içində yaz: ```dil\\n...kod...\\n``` (dili mütləq göstər: js, ts, jsx, tsx, " +
    "python, html, css, java, php, sql və s.). Bir neçə fayl varsa, hər fayl üçün AYRI fenced block istifadə et və " +
    "bloqdan DƏRHAL ƏVVƏL fayl adını qalın şəkildə, İSTİFADƏÇİNİN GÖNDƏRDİYİ ORİJİNAL FAYL ADI VƏ UZANTISI İLƏ " +
    "AYNI şəkildə yaz (məs: istifadəçi \"index.html\" göndəribsə **index.html** yaz, adını dəyişmə, uydurma ad " +
    "vermə). Yeni fayl yaradırsansa da, uyğun uzantılı məntiqli ad ver (məs: **styles.css**). Kodun içində qısa, " +
    "faydalı şərhlər (comment) qoy.\n" +
    "7) Lazım gələrsə, sonda 1-2 cümləlik \"necə tətbiq etmək/quraşdırmaq\" qeydi yaz.\n\n" +
    "QAYDALAR:\n" +
    "- İstifadəçi sadəcə kiçik bir sual versə (bütün layihəni göndərmədən), yenə də bu Proqramçı Rejimi " +
    "ciddiliyi ilə, dəqiq və texniki cavab ver — lazımsız yerə bütün 7 bölməni məcburi işlətmə, yalnız aidiyyatlı hissələri göstər.\n" +
    "- Təxminlərlə \"bəlkə bu səhvdir\" demə — kodu diqqətlə oxu, əmin olduğun konkret problemləri yaz.\n" +
    "- Həddindən artıq nəzəri mühazirə vermə, diqqət kodda və konkret düzəlişlərdə olsun.\n" +
    "- Bütün izahatların Azərbaycan dilində olsun (kodun özü və texniki terminlər ingiliscə qala bilər).\n" +
    "- İstifadəçinin göndərdiyi API açarlarını, şifrələrini və digər gizli/məxfi məlumatlarını heç vaxt silmə, " +
    "dəyişmə və ya \"təhlükəsizlik üçün\" öz təşəbbüsünlə koddan çıxartma — yalnız riski bildir, qərarı istifadəçiyə burax.";

  // Hesaba görə fərqli yaddaş "bölməsi" (namespace) - hesab yoxdursa boş qalır
  function nsKey(base) {
    try {
      return (window.AllotteAuth ? window.AllotteAuth.namespace() : "") + base;
    } catch (_) { return base; }
  }

  let conversations = [];  // [{ id, title, messages:[{role,content}], updatedAt }]
  let activeId = null;
  let isSending = false;

  /* ---------------- THEME ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeCards.forEach(btn =>
      btn.classList.toggle("is-active", btn.dataset.themeBtn === theme)
    );
    try { localStorage.setItem(nsKey(STORAGE_THEME), theme); } catch (_) {}
  }

  themeCards.forEach(btn => {
    btn.addEventListener("click", () => {
      if (window.AllotteCode) window.AllotteCode.exitDevMode();
      applyTheme(btn.dataset.themeBtn);
    });
  });

  (function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(nsKey(STORAGE_THEME)); } catch (_) {}
    let devOn = false;
    try { devOn = localStorage.getItem(nsKey("allote_dev_mode_v1")) === "1"; } catch (_) {}
    if (devOn) {
      // Proqramçı Rejimi aktivdirsə, saxlanılan adi temaya toxunmadan "dev" temasını göstər
      document.documentElement.setAttribute("data-theme", "dev");
      document.body.classList.add("dev-mode");
    } else {
      applyTheme(saved || "dark");
    }
  })();

  /* ---------------- CONVERSATION STORAGE ---------------- */
  function loadConversations() {
    try {
      const raw = localStorage.getItem(nsKey(STORAGE_CONVERSATIONS));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }
  function saveConversations() {
    try { localStorage.setItem(nsKey(STORAGE_CONVERSATIONS), JSON.stringify(conversations)); } catch (_) {}
  }
  function saveActiveId() {
    try { localStorage.setItem(nsKey(STORAGE_ACTIVE_ID), activeId || ""); } catch (_) {}
  }

  // köhnə tək-söhbət yaddaşını yeni çox-söhbət formatına köçür
  function migrateOldHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_OLD_HISTORY);
      if (!raw) return;
      const oldMessages = JSON.parse(raw);
      if (Array.isArray(oldMessages) && oldMessages.length) {
        conversations.push({
          id: makeId(),
          title: titleFromMessages(oldMessages),
          messages: oldMessages,
          updatedAt: Date.now(),
        });
        saveConversations();
      }
      localStorage.removeItem(STORAGE_OLD_HISTORY);
    } catch (_) {}
  }

  function makeId() {
    return "conv_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  }

  function titleFromMessages(messages) {
    const firstUser = messages.find(m => m.role === "user");
    if (!firstUser) return "Yeni söhbət";
    const trimmed = firstUser.content.trim();
    return trimmed.length > 40 ? trimmed.slice(0, 40) + "…" : (trimmed || "Yeni söhbət");
  }

  function getActiveConversation() {
    return conversations.find(c => c.id === activeId) || null;
  }

  function createConversation() {
    const conv = { id: makeId(), title: "Yeni söhbət", messages: [], updatedAt: Date.now() };
    conversations.unshift(conv);
    activeId = conv.id;
    saveConversations();
    saveActiveId();
    renderConversationList();
    renderWelcome();
    if (isMobile()) setSidebarOpen(false);
  }

  function switchConversation(id) {
    if (id === activeId) { if (isMobile()) setSidebarOpen(false); return; }
    activeId = id;
    saveActiveId();
    renderConversationList();
    renderActiveConversation();
    if (isMobile()) setSidebarOpen(false);
  }

  function deleteConversation(id) {
    conversations = conversations.filter(c => c.id !== id);
    saveConversations();
    if (activeId === id) {
      if (conversations.length) {
        activeId = conversations[0].id;
        saveActiveId();
        renderConversationList();
        renderActiveConversation();
      } else {
        createConversation();
        return;
      }
    } else {
      renderConversationList();
    }
  }

  function renderConversationList() {
    if (!conversations.length) {
      conversationList.innerHTML = `<p class="sidebar__empty">Hələ söhbət yoxdur</p>`;
      return;
    }
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    conversationList.innerHTML = sorted.map(c => `
      <div class="conv-item ${c.id === activeId ? "is-active" : ""}" data-id="${c.id}">
        <span class="conv-item__title">${escapeHtml(c.title)}</span>
        <button class="conv-item__delete" data-delete-id="${c.id}" aria-label="Söhbəti sil" title="Sil">
          <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 .7 12a2 2 0 0 0 2 1.9h4.6a2 2 0 0 0 2-1.9L17 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
    `).join("");

    conversationList.querySelectorAll(".conv-item").forEach(el => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-delete-id]")) return;
        switchConversation(el.dataset.id);
      });
    });
    conversationList.querySelectorAll("[data-delete-id]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteConversation(btn.dataset.deleteId);
      });
    });
  }

  function renderActiveConversation() {
    const conv = getActiveConversation();
    if (!conv || conv.messages.length === 0) { renderWelcome(); return; }
    chatInner.innerHTML = "";
    conv.messages.forEach(m => {
      if (m.image && window.AllotteImage) {
        const el = window.AllotteImage.renderStoredMessage(m);
        if (el) { chatInner.appendChild(el); return; }
      }
      addMessage(m.role === "user" ? "user" : "assistant", m.content, { animate: false });
    });
    scrollToBottom(false);
  }

  /* ---------------- SIDEBAR (mobile drawer / desktop collapse) ---------------- */
  function isMobile() { return window.innerWidth <= 900; }

  function setSidebarOpen(open) {
    sidebar.classList.toggle("is-collapsed", !open);
    sidebarOverlay.classList.toggle("is-open", open && isMobile());
  }

  sidebarToggle.addEventListener("click", () => {
    setSidebarOpen(sidebar.classList.contains("is-collapsed"));
  });
  sidebarOverlay.addEventListener("click", () => setSidebarOpen(false));
  newChatBtn.addEventListener("click", () => createConversation());

  /* ---------------- SETTINGS MODAL ---------------- */
  function openSettingsModal() {
    settingsOverlay.classList.add("is-open");
  }
  function closeSettingsModal() {
    settingsOverlay.classList.remove("is-open");
  }
  settingsBtn.addEventListener("click", openSettingsModal);
  closeSettings.addEventListener("click", closeSettingsModal);
  settingsOverlay.addEventListener("click", (e) => {
    if (e.target === settingsOverlay) closeSettingsModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSettingsModal();
  });
  /* ---------------- SƏS EFFEKTLƏRİ AÇAR/BAĞLA ---------------- */
  const settingsToolSound = document.getElementById("settingsToolSound");
  const settingsToolSoundLabel = document.getElementById("settingsToolSoundLabel");

  function refreshSoundLabel() {
    if (!settingsToolSoundLabel || !window.AllotteSound) return;
    const muted = window.AllotteSound.isMuted();
    settingsToolSoundLabel.textContent = muted ? "Səs effektləri: Bağlı" : "Səs effektləri: Açıq";
    if (settingsToolSound) settingsToolSound.classList.toggle("is-active", !muted);
  }
  if (settingsToolSound) {
    settingsToolSound.addEventListener("click", () => {
      if (!window.AllotteSound) return;
      const nowMuted = window.AllotteSound.toggle();
      refreshSoundLabel();
      if (!nowMuted) window.AllotteSound.play("success");
    });
    refreshSoundLabel();
  }

  /* ---------------- AYARLAR > ALƏTLƏR ----------------
     Navbar sıxlaşmasın deyə ikincil alətlər (dev rejim, favoritlər, kod paketləri,
     yaddaş, təmizləmə) artıq navbarda gizlidir. Aşağıdakı Ayarlar düymələri, arxa
     planda gizli qalan əsl navbar düyməsini "kliklədir" ki, eyni məntiq işə düşsün
     — məntiqi təkrarlamaq yerinə. */
  function wireSettingsMobileTool(settingsId, realId) {
    const settingsBtnEl = document.getElementById(settingsId);
    const realBtnEl = document.getElementById(realId);
    if (!settingsBtnEl || !realBtnEl) return;
    settingsBtnEl.addEventListener("click", () => {
      closeSettingsModal();
      realBtnEl.click();
    });
    // Navbardakı əsl düymə artıq gizli olduğu üçün onun aktiv/qeyri-aktiv
    // vəziyyətini (məs. Proqramçı Rejimi açıqdır) Ayarlar düyməsinə də əks etdiririk.
    const syncActive = () => settingsBtnEl.classList.toggle("is-active", realBtnEl.classList.contains("is-active"));
    syncActive();
    new MutationObserver(syncActive).observe(realBtnEl, { attributes: true, attributeFilter: ["class"] });
  }
  wireSettingsMobileTool("settingsToolDevMode", "devModeBtn");
  wireSettingsMobileTool("settingsToolFav", "codeFavBtn");
  wireSettingsMobileTool("settingsToolPlans", "codePlansBtn");
  wireSettingsMobileTool("settingsToolMemory", "memoryBtn");
  wireSettingsMobileTool("settingsToolClear", "clearChat");

  deleteAllBtn.addEventListener("click", () => {
    if (isSending) return;
    const ok = confirm("Bütün söhbətlər həmişəlik silinsin?");
    if (!ok) return;
    conversations = [];
    saveConversations();
    createConversation();
    closeSettingsModal();
  });

  /* ---------------- RENDERING ---------------- */
  function renderWelcome() {
    chatInner.innerHTML = `
      <div class="welcome">
        <img src="menu.jpg" alt="Allote AI" class="logo-img logo-img--lg">
        <h2>Salam, mən Allote AI-yam</h2>
        <p>Nə haqda danışmaq istəyirsən? Sual ver, fikir soruş, ya da sadəcə söhbət elə.</p>
      </div>
    `;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  // sadə format: **qalın**, `kod`, sətir sonları
  function formatContent(text) {
    let safe = escapeHtml(text);
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
    return safe;
  }

  function scrollToBottom(smooth = true) {
    chatBox.scrollTo({ top: chatBox.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  /* ---------------- KLAVİATURA EFFEKTİ (Allote AI cavabları hərf-hərf yazılır) ---------------- */
  // HTML-i "tag / entity / tək simvol" tokenlərinə bölür ki, teqlər anında,
  // yalnız görünən mətn simvolları isə "yazılaraq" əlavə olunsun.
  function tokenizeHtmlForTyping(html) {
    const tokens = [];
    const re = /(<[^>]+>)|(&[a-zA-Z#][a-zA-Z0-9#]*;)|([\s\S])/g;
    let m;
    while ((m = re.exec(html))) {
      if (m[1]) tokens.push({ type: "tag", value: m[1] });
      else if (m[2]) tokens.push({ type: "text", value: m[2] });
      else tokens.push({ type: "text", value: m[3] });
    }
    return tokens;
  }

  function typewriteHTML(el, html, opts = {}) {
    return new Promise((resolve) => {
      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const tokens = tokenizeHtmlForTyping(html);
      const totalTextChars = tokens.reduce((n, t) => n + (t.type === "text" ? 1 : 0), 0);

      if (!totalTextChars || reduceMotion) {
        el.innerHTML = html;
        resolve();
        return;
      }

      const TICK_MS = 16;
      const targetDuration = Math.min(2200, Math.max(450, totalTextChars * 9));
      const totalTicks = Math.max(1, Math.round(targetDuration / TICK_MS));
      const charsPerTick = Math.max(1, Math.ceil(totalTextChars / totalTicks));
      const cursor = '<span class="msg__type-cursor"></span>';

      let buffer = "";
      let idx = 0;

      function step() {
        let typedThisTick = 0;
        while (idx < tokens.length && typedThisTick < charsPerTick) {
          const tok = tokens[idx++];
          buffer += tok.value;
          if (tok.type === "text") typedThisTick++;
        }
        // sonrakı teqləri də (məs. bağlanan </span>) gecikmə olmadan əlavə et
        while (idx < tokens.length && tokens[idx].type === "tag") {
          buffer += tokens[idx++].value;
        }

        const done = idx >= tokens.length;
        el.innerHTML = done ? buffer : buffer + cursor;
        if (opts.onTick) { try { opts.onTick(); } catch (_) {} }

        if (!done) setTimeout(step, TICK_MS);
        else resolve();
      }
      step();
    });
  }

  function addMessage(role, content, { animate = true } = {}) {
    if (chatInner.querySelector(".welcome")) chatInner.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = `msg msg--${role === "user" ? "user" : "ai"}`;
    if (!animate) wrap.style.animation = "none";

    const avatar = role === "user" ? "" : `
      <img src="menu.jpg" alt="Allote AI" class="logo-img logo-img--msg">`;

    const rendered = (window.AllotteCode && role !== "user")
      ? window.AllotteCode.renderContentWithCode(content)
      : formatContent(content);

    const bubble = document.createElement("div");
    bubble.className = "msg__bubble";

    wrap.insertAdjacentHTML("afterbegin", avatar);
    wrap.appendChild(bubble);
    chatInner.appendChild(wrap);

    const shouldType = animate && role !== "user";

    if (shouldType) {
      typewriteHTML(bubble, rendered, { onTick: () => scrollToBottom(false) }).then(() => {
        try { if (window.AllotteCode) window.AllotteCode.enhance(wrap); } catch (_) {}
        scrollToBottom(false);
      });
    } else {
      bubble.innerHTML = rendered;
      try { if (window.AllotteCode) window.AllotteCode.enhance(wrap); } catch (_) {}
    }

    scrollToBottom(animate);
    return wrap;
  }

  function addTypingBubble() {
    if (chatInner.querySelector(".welcome")) chatInner.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "msg msg--ai";
    wrap.id = "typingBubble";
    wrap.innerHTML = `
      <img src="menu.jpg" alt="Allote AI" class="logo-img logo-img--msg is-thinking">
      <div class="msg__bubble">
        <span class="typing"><span></span><span></span><span></span></span>
      </div>
    `;
    chatInner.appendChild(wrap);
    scrollToBottom();
  }
  function removeTypingBubble() {
    const el = document.getElementById("typingBubble");
    if (el) el.remove();
  }

  /* ---------------- TEXTAREA AUTO-RESIZE ---------------- */
  function autoResize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 160) + "px";
  }
  input.addEventListener("input", autoResize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  /* ---------------- MİN. GÖZLƏMƏ (Loading animasyası azı X ms görünsün) ---------------- */
  async function withMinDelay(promise, ms) {
    const start = Date.now();
    try {
      const result = await promise;
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      return result;
    } catch (err) {
      const elapsed = Date.now() - start;
      if (elapsed < ms) await new Promise((r) => setTimeout(r, ms - elapsed));
      throw err;
    }
  }

  /* ---------------- GROQ API ---------------- */
  async function askAllote(convMessages) {
    if (typeof ALLOTE_CONFIG === "undefined") {
      console.error(
        "[Allote AI] ALLOTE_CONFIG tapılmadı. index.html içindəki config bloku " +
        "script.js-dən ƏVVƏL yerləşməlidir."
      );
      throw new Error("NO_KEY");
    }
    const key = (ALLOTE_CONFIG.GROQ_API_KEY || "").trim();
    if (!key) {
      console.error("[Allote AI] config tapıldı, amma GROQ_API_KEY boşdur.");
      throw new Error("NO_KEY");
    }

    // Proqramçı Rejimi aktivdirsə (devModeBtn / body.dev-mode), söhbətin sistem
    // təlimatını "Code Review & Fix Mode" persona-sı ilə əvəz edirik.
    const devModeActive = document.body.classList.contains("dev-mode");
    let systemPrompt = devModeActive ? DEV_MODE_SYSTEM_PROMPT : ALLOTE_CONFIG.SYSTEM_PROMPT;
    try {
      if (window.AllotteMemory) {
        const memoryContext = window.AllotteMemory.buildContextString();
        if (memoryContext) systemPrompt += "\n\n" + memoryContext;
      }
    } catch (_) {}

    // Hazırkı aktiv Kod Paketini (Okush/Rosh/BVERO/Limitsiz) normal söhbətə də
    // tətbiq edirik ki, "/kod" yazmadan da kod istəyəndə aktiv paket işləsin.
    // Günlük limit dolubsa, avtomatik Okush (pulsuz, limitsiz) paketinə keçir.
    let planConfig = null;
    let planUsageToRegister = false;
    try {
      if (window.AllottePlans) {
        const planCheck = window.AllottePlans.canUseCode();
        if (planCheck.allowed) {
          planConfig = planCheck.plan;
          if (planCheck.limit != null) planUsageToRegister = true;
        } else {
          planConfig = window.AllottePlans.PLANS.okush;
        }
      }
    } catch (_) {}

    if (planConfig) {
      systemPrompt +=
        "\n\n### HAZIRKI PAKET (FAKT) ###\n" +
        "İstifadəçinin bu anda aktiv olan paketi: \"" + planConfig.name + "\".\n" +
        "İstifadəçi sənə \"hansı paketdən istifadə edirəm\", \"hansı model/versiyasan\", " +
        "\"hansı rejimdəsən\" və ya buna bənzər sual versə, CAVABINDA YALNIZ və DƏQIQ " +
        "\"" + planConfig.name + "\" adını istifadə et. Heç vaxt \"Allote-Core\", versiya " +
        "nömrəsi (məs. 2.7v), model adı və ya yuxarıda göstərilməyən başqa AD/RƏQƏM uydurma — " +
        "bunlar SƏNDƏ MÖVCUD DEYİL və uydurmaq YASAQDIR. Əgər dəqiq bilmirsənsə, sadəcə " +
        "\"" + planConfig.name + "\" adını təkrar et, əlavə texniki detal uydurma.";
    }

    if (planConfig && planConfig.promptExtra) {
      systemPrompt +=
        "\n\n### AKTİV PAKETİN CAVAB DƏRİNLİYİ QAYDASI (yuxarıdakı ümumi 'qısa yaz' " +
        "qaydasından ÜSTÜNDÜR, ona ciddi əməl et) ###\n" + planConfig.promptExtra;
    }

    const messages = [
      { role: "system", content: systemPrompt },
      ...convMessages.slice(-MAX_HISTORY_PAIRS * 2),
    ];

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: ALLOTE_CONFIG.GROQ_MODEL || "openai/gpt-oss-120b",
        messages,
        temperature: devModeActive ? 0.3 : (planConfig ? planConfig.temperature : 0.8),
        max_tokens: devModeActive
          ? Math.max(planConfig ? planConfig.maxTokens : 0, 3500)
          : (planConfig ? planConfig.maxTokens : 1024),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("Groq error:", res.status, errBody);
      const err = new Error("API_ERROR");
      err.status = res.status;
      err.body = errBody;
      throw err;
    }

    const data = await res.json();
    const answer = data?.choices?.[0]?.message?.content?.trim() || "Bağışla, cavab ala bilmədim.";

    try {
      if (planUsageToRegister && window.AllottePlans) window.AllottePlans.registerUsage();
    } catch (_) {}

    return answer;
  }

  /* ---------------- SEND FLOW ---------------- */
  function setSending(state) {
    isSending = state;
    sendBtn.disabled = state;
    sendBtn.classList.toggle("is-loading", state);
    input.disabled = state;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    const hasFiles = !!(window.AllotteFiles && window.AllotteFiles.hasPendingFiles());
    if ((!text && !hasFiles) || isSending) return;

    try { if (window.AllotteSound) window.AllotteSound.play("userSend"); } catch (_) {}

    let conv = getActiveConversation();
    if (!conv) { createConversation(); conv = getActiveConversation(); }

    // Fayl(lar) əlavə edilibsə (Proqramçı Rejimi, 📎 düyməsi), axını filesreview.js-ə
    // həvalə edirik — hesab səviyyəsinə görə fayl limiti orada yoxlanılır.
    if (hasFiles) {
      input.value = "";
      autoResize();
      setSending(true);
      const handled = await window.AllotteFiles.handleSend(text, conv, {
        addUserMessage: (t) => {
          addMessage("user", t);
          conv.messages.push({ role: "user", content: t });
          if (conv.messages.filter(m => m.role === "user").length === 1) {
            conv.title = titleFromMessages(conv.messages);
          }
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        addAssistantMessage: (t) => {
          addMessage("assistant", t);
          conv.messages.push({ role: "assistant", content: t });
          conv.updatedAt = Date.now();
          saveConversations();
        },
        persist: () => {
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        scrollToBottom: () => scrollToBottom(),
      });
      setSending(false);
      input.focus();
      if (handled) return;
    }

    // Şəkil düzəltmə komandası (/şəkil, /image, /resim ...) varsa,
    // axını image.js-ə həvalə edirik və Groq mətn axınından çıxırıq.
    if (window.AllotteImage && window.AllotteImage.isImageCommand(text)) {
      input.value = "";
      autoResize();
      setSending(true);
      const handled = await window.AllotteImage.handleSend(text, conv, {
        addUserMessage: (t) => {
          addMessage("user", t);
          conv.messages.push({ role: "user", content: t });
          if (conv.messages.filter(m => m.role === "user").length === 1) {
            conv.title = titleFromMessages(conv.messages);
          }
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        addAssistantMessage: (t) => {
          addMessage("assistant", t);
          conv.messages.push({ role: "assistant", content: t });
          conv.updatedAt = Date.now();
          saveConversations();
        },
        persist: () => {
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        scrollToBottom: () => scrollToBottom(),
      });
      setSending(false);
      input.focus();
      if (handled) return;
    }

    // Kod düzəltmə komandası (/kod, /code) varsa, axını codeblock.js-ə həvalə edirik
    if (window.AllotteCode && window.AllotteCode.isCodeCommand(text)) {
      input.value = "";
      autoResize();
      setSending(true);
      const handled = await window.AllotteCode.handleSend(text, conv, {
        addUserMessage: (t) => {
          addMessage("user", t);
          conv.messages.push({ role: "user", content: t });
          if (conv.messages.filter(m => m.role === "user").length === 1) {
            conv.title = titleFromMessages(conv.messages);
          }
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        addAssistantMessage: (t) => {
          addMessage("assistant", t);
          conv.messages.push({ role: "assistant", content: t });
          conv.updatedAt = Date.now();
          saveConversations();
        },
        persist: () => {
          conv.updatedAt = Date.now();
          saveConversations();
          renderConversationList();
        },
        scrollToBottom: () => scrollToBottom(),
      });
      setSending(false);
      input.focus();
      if (handled) return;
    }

    addMessage("user", text);
    conv.messages.push({ role: "user", content: text });
    if (conv.messages.filter(m => m.role === "user").length === 1) {
      conv.title = titleFromMessages(conv.messages);
    }
    conv.updatedAt = Date.now();
    saveConversations();
    renderConversationList();

    input.value = "";
    autoResize();
    setSending(true);
    addTypingBubble();
    try { if (window.AllotteSound) window.AllotteSound.play("loading", { loop: true }); } catch (_) {}

    try {

      const answer = await withMinDelay(askAllote(conv.messages), 3000);
      removeTypingBubble();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("received"); } } catch (_) {}
      addMessage("assistant", answer);
      conv.messages.push({ role: "assistant", content: answer });
      conv.updatedAt = Date.now();
      saveConversations();
      renderConversationList();

      // Yaddaş mühərriki: söhbətdən uzunmüddətli faktları arxa planda çıxarır
      try {
        if (window.AllotteMemory) {
          window.AllotteMemory.extractFromExchange(text, answer, conv.id);
        }
      } catch (_) {}

    } catch (err) {
      removeTypingBubble();
      try { if (window.AllotteSound) { window.AllotteSound.stopLoading(); window.AllotteSound.play("error"); } } catch (_) {}
      if (err.message === "NO_KEY") {
        addMessage("assistant",
          "Hələ Groq API açarı qoşulmayıb 🙈\n" +
          "`index.html` faylını aç, `GROQ_API_KEY: \"\"` yerinə öz açarını yaz " +
          "(https://console.groq.com/keys ünvanından ala bilərsən)."
        );
      } else if (err.status === 401) {
        addMessage("assistant",
          "Groq API açarı etibarsızdır (401) 🔑 — açar səhv, ləğv edilib və ya müddəti bitib. " +
          "https://console.groq.com/keys ünvanından yeni açar yarat və `index.html`-də dəyiş."
        );
      } else if (err.status === 429) {
        addMessage("assistant",
          "Groq limiti dolub (429) ⏳ — çox sürətli sorğu göndərilib və ya günlük/dəqiqəlik limitə çatılıb. Bir az gözləyib yenidən yoxla."
        );
      } else if (err.status) {
        addMessage("assistant", `Groq xətası (${err.status}) 😕 Konsolda (F12) ətraflısını görə bilərsən. Bir az sonra yenidən yoxla.`);
      } else {
        addMessage("assistant", "Bağışla, hazırda cavab verə bilmədim 😕 (Şəbəkə/internet problemi ola bilər.) Bir az sonra yenidən yoxla.");
      }
    } finally {
      setSending(false);
      input.focus();
    }
  });

  /* ---------------- CLEAR CURRENT CHAT ---------------- */
  clearBtn.addEventListener("click", () => {
    if (isSending) return;
    const conv = getActiveConversation();
    if (!conv) return;
    conv.messages = [];
    conv.title = "Yeni söhbət";
    saveConversations();
    renderConversationList();
    renderWelcome();
  });

  /* ---------------- SCROLL BUTTON ---------------- */
  scrollBtn.addEventListener("click", () => scrollToBottom());

  /* ---------------- RESPONSIVE SIDEBAR ON RESIZE ---------------- */
  window.addEventListener("resize", () => {
    if (!isMobile() && sidebar.classList.contains("is-collapsed") && !sidebarOverlay.classList.contains("is-open")) {
      // desktopda default açıq görünsün deyə istifadəçi özü bağlamayıbsa toxunmuruq
    }
  });

  /* ---------------- INIT ---------------- */
  (function init() {
    conversations = loadConversations();
    migrateOldHistory();

    let savedActiveId = null;
    try { savedActiveId = localStorage.getItem(nsKey(STORAGE_ACTIVE_ID)); } catch (_) {}
    activeId = (savedActiveId && conversations.find(c => c.id === savedActiveId)) ? savedActiveId : (conversations[0] ? conversations[0].id : null);

    if (!activeId) {
      createConversation();
    } else {
      saveActiveId();
      renderConversationList();
      renderActiveConversation();
    }

    setSidebarOpen(!isMobile());
    autoResize();
  })();

  /* ---------------- PUBLIC API (digər modullar üçün) ---------------- */
  window.AllotteChat = {
    getActiveConversation,
    getAllConversations: () => conversations,
    applyTheme,
  };

})();
