/* ============================================================
   ALLOTE AI — HOME PAGE JS
   ============================================================ */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Ses effektləri ---------- */
const sndClick = new Audio('Homemusic/Button_tıklama.mp3');
sndClick.volume = 0.5;
function playClick(){
  try{ sndClick.currentTime = 0; sndClick.play(); }catch(e){}
}
document.querySelectorAll('.btn, .nav__links a, .mnav a, .nav__burger, .orbit__btn').forEach(el=>{
  el.addEventListener('click', playClick);
});

/* ---------- Arxa fon musiqisi (sonsuz loop) ----------
   Səs faizini dəyişmək üçün aşağıdakı BG_MUSIC_VOLUME dəyərini
   0 (səssiz) ilə 1 (100%) arasında dəyişdir. Məsələn 0.5 = 50%. */
const BG_MUSIC_VOLUME = 0.30;

(function initBgMusic(){
  const bgMusic = document.getElementById('bgMusic');
  if (!bgMusic) return;

  bgMusic.loop = true;
  bgMusic.volume = BG_MUSIC_VOLUME;
  bgMusic.muted = false;

  let started = false;

  function tryPlay(){
    if (started) return;
    const p = bgMusic.play();
    if (p && p.then){
      p.then(() => { started = true; })
       .catch(() => { /* brauzer hələ icazə verməyib — sonrakı hərəkətdə yenidən cəhd olunacaq */ });
    } else {
      started = true;
    }
  }

  // Giriş (intro) videosu varsa, arxa fon musiqisi ANCAQ intro bitdikdən
  // sonra başlasın (ikisi eyni anda səslənməsin). İntro yoxdursa, adi qayda
  // ilə səhifə yüklənən kimi başlamağa çalışsın.
  const hasIntro = !!document.getElementById('siteIntro');
  let introDone = !hasIntro;

  if (hasIntro){
    window.addEventListener('allote:introEnded', function(){
      introDone = true;
      tryPlay();
    }, { once: true });
  } else {
    // 1) Səhifə yüklənən kimi cəhd et (bəzi brauzerlərdə birbaşa işləyir).
    tryPlay();
    window.addEventListener('load', tryPlay);
    document.addEventListener('DOMContentLoaded', tryPlay);
  }

  // İstifadəçinin İLK hərəkətində (klik, toxunma, klaviatura, scroll və s.)
  // mütləq başlat — brauzerlərin "istifadəçi jesti" tələbini ödəyir.
  // İntro hələ bitməyibsə, gözlə (aşağıdakı yoxlama bunu təmin edir).
  const interactionEvents = ['click', 'touchstart', 'touchend', 'keydown', 'pointerdown', 'mousedown', 'scroll', 'wheel'];
  function resumeOnInteract(){
    if (!introDone) return;
    tryPlay();
    if (started){
      interactionEvents.forEach(evt => document.removeEventListener(evt, resumeOnInteract, true));
    }
  }
  interactionEvents.forEach(evt => {
    document.addEventListener(evt, resumeOnInteract, { capture: true, passive: true });
  });

  // 3) Ehtiyat variant: bir neçə saniyə ərzində hələ başlamayıbsa, arada bir yoxla.
  let checkCount = 0;
  const retryTimer = setInterval(() => {
    checkCount++;
    if (started || checkCount > 20){ clearInterval(retryTimer); return; }
    tryPlay();
  }, 1000);
})();

/* ---------- AI Orbit Menyu ---------- */
const orbitMenu = document.getElementById('orbitMenu');
if (orbitMenu){
  orbitMenu.addEventListener('click', (e) => {
    if (e.target.closest('.orbit__btn')) return; // link öz işini görsün
    e.preventDefault();
    orbitMenu.classList.toggle('is-open');
  });
  orbitMenu.querySelectorAll('.orbit__btn').forEach(btn => {
    btn.addEventListener('click', () => orbitMenu.classList.remove('is-open'));
  });
  document.addEventListener('click', (e) => {
    if (!orbitMenu.contains(e.target)) orbitMenu.classList.remove('is-open');
  });
}

/* ---------- Günün AI Məsləhəti ---------- */
const dailyTips = [
  'Bu gün JavaScript öyrənmək üçün ideal gündür.',
  'Kiçik addımlar böyük layihələrə aparır — bu gün bir funksiya yaz.',
  'AI ilə işləyərkən sualını nə qədər dəqiq versən, cavab bir o qədər keyfiyyətli olar.',
  'Kodunu hər gün bir az refaktor et — gələcək sən sənə təşəkkür edəcək.',
  'Yeni bir alqoritm öyrənmək beynini fitness zalına aparmaq kimidir.',
  'Sual vermək bacarıqsızlıq deyil — ən sürətli öyrənmə yoludur.',
  'Bu gün sən yazdığın bir sətir kod, sabah kiminsə problemini həll edə bilər.',
  'Süni intellektdən düzgün istifadə — ona hər şeyi həvalə etmək deyil, birgə düşünməkdir.',
  'Konsistentlik istedaddan güclüdür — hər gün bir az irəli get.',
  'Kodunu izah edə bilmirsənsə, deməli hələ tam anlamamısan — sadələşdir.'
];
const tipTextEl = document.getElementById('tipText');
if (tipTextEl){
  tipTextEl.textContent = dailyTips[Math.floor(Math.random() * dailyTips.length)];
}

/* ---------- Mouse Trail: circuit hissəcikləri ---------- */
if (!reducedMotion && window.matchMedia('(pointer: fine)').matches) {
  const trailColors = ['var(--p1)', 'var(--p2)', 'var(--p3)'];
  let lastTrailTime = 0;

  function spawnTrailParticle(x, y){
    const p = document.createElement('span');
    p.className = 'trail-particle';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.setProperty('--tc', trailColors[Math.floor(Math.random() * trailColors.length)]);
    p.style.setProperty('--tr', (Math.random() * 60 - 30) + 'deg');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 750);
  }

  window.addEventListener('mousemove', (e) => {
    const now = performance.now();
    if (now - lastTrailTime < 35) return;
    lastTrailTime = now;
    spawnTrailParticle(e.clientX, e.clientY);
  }, { passive: true });
}

/* ---------- Hava Durumu (Open-Meteo, canlı) ---------- */
const AZ_CITIES = {
  baku:        { name: 'Bakı',        lat: 40.4093, lon: 49.8671 },
  ganja:       { name: 'Gəncə',       lat: 40.6828, lon: 46.3606 },
  sumgait:     { name: 'Sumqayıt',    lat: 40.5892, lon: 49.6686 },
  sheki:       { name: 'Şəki',        lat: 41.1919, lon: 47.1706 },
  lankaran:    { name: 'Lənkəran',    lat: 38.7529, lon: 48.8514 },
  nakhchivan:  { name: 'Naxçıvan',    lat: 39.2089, lon: 45.4122 },
  gabala:      { name: 'Qəbələ',      lat: 40.9793, lon: 47.8460 },
  guba:        { name: 'Quba',        lat: 41.3606, lon: 48.5128 },
  mingachevir: { name: 'Mingəçevir',  lat: 40.7699, lon: 47.0492 },
  shirvan:     { name: 'Şirvan',      lat: 39.9330, lon: 48.9223 }
};

const WEATHER_ICONS = {
  sun:   '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.2" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.5v2.6M12 18.9v2.6M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2 12h2.6M19.4 12H22M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  partly:'<svg viewBox="0 0 24 24" fill="none"><path d="M9 6.2a4 4 0 0 1 4 3.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="8" r="3.1" stroke="currentColor" stroke-width="1.6"/><path d="M8 19h8.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 7.4 13" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none"><path d="M7 19a4.5 4.5 0 0 1-.6-8.96A5.5 5.5 0 0 1 17.3 9.3 4 4 0 0 1 17 19H7Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  fog:   '<svg viewBox="0 0 24 24" fill="none"><path d="M4 8h11M4 12h16M4 16h13M4 20h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  rain:  '<svg viewBox="0 0 24 24" fill="none"><path d="M7 15a4.5 4.5 0 0 1-.6-8.96A5.5 5.5 0 0 1 17.3 5.3 4 4 0 0 1 17 14H7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 18l-1 2.4M12.5 18l-1 2.4M17 18l-1 2.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  snow:  '<svg viewBox="0 0 24 24" fill="none"><path d="M7 14a4.5 4.5 0 0 1-.6-8.96A5.5 5.5 0 0 1 17.3 4.3 4 4 0 0 1 17 13H7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 17.5v4M6.2 18.7l3.6 1.6M9.8 18.7l-3.6 1.6M16 17.5v4M14.2 18.7l3.6 1.6M17.8 18.7l-3.6 1.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  storm: '<svg viewBox="0 0 24 24" fill="none"><path d="M7 13a4.5 4.5 0 0 1-.6-8.96A5.5 5.5 0 0 1 17.3 3.3 4 4 0 0 1 17 12H7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 13l-3 5h3l-2.4 4.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

function weatherCodeInfo(code){
  const map = {
    0:  ['sun', 'Açıq səma'],
    1:  ['partly', 'Əsasən açıq'],
    2:  ['partly', 'Qismən buludlu'],
    3:  ['cloud', 'Buludlu'],
    45: ['fog', 'Duman'],
    48: ['fog', 'Şaxtalı duman'],
    51: ['rain', 'Yüngül çiskin'],
    53: ['rain', 'Çiskin yağış'],
    55: ['rain', 'Sıx çiskin'],
    56: ['rain', 'Dondurucu çiskin'],
    57: ['rain', 'Sıx dondurucu çiskin'],
    61: ['rain', 'Yüngül yağış'],
    63: ['rain', 'Yağış'],
    65: ['rain', 'Güclü yağış'],
    66: ['rain', 'Dondurucu yağış'],
    67: ['rain', 'Güclü dondurucu yağış'],
    71: ['snow', 'Yüngül qar'],
    73: ['snow', 'Qar'],
    75: ['snow', 'Güclü qar'],
    77: ['snow', 'Qar dənələri'],
    80: ['rain', 'Yüngül sağanaq'],
    81: ['rain', 'Sağanaq yağış'],
    82: ['rain', 'Güclü sağanaq'],
    85: ['snow', 'Qar sağanağı'],
    86: ['snow', 'Güclü qar sağanağı'],
    95: ['storm', 'Tufan'],
    96: ['storm', 'Dolu ilə tufan'],
    99: ['storm', 'Güclü dolu ilə tufan']
  };
  const [icon, text] = map[code] || ['cloud', 'Buludlu'];
  return { icon: WEATHER_ICONS[icon], key: icon, text };
}

function animateTemp(el, target){
  const start = parseFloat(el.dataset.val || '0');
  el.dataset.val = target;
  if (reducedMotion){ el.textContent = Math.round(target); return; }
  const dur = 700;
  const t0 = performance.now();
  function tick(now){
    const p = Math.min((now - t0) / dur, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

const weatherLoading = document.getElementById('weatherLoading');
const weatherBody = document.getElementById('weatherBody');
const weatherError = document.getElementById('weatherError');
const weatherAmbient = document.getElementById('weatherAmbient');
let weatherAbort = null;

async function loadWeather(cityKey){
  const city = AZ_CITIES[cityKey];
  if (!city || !weatherLoading) return;

  weatherLoading.hidden = false;
  weatherBody.hidden = true;
  weatherError.hidden = true;

  if (weatherAbort) weatherAbort.abort();
  weatherAbort = new AbortController();

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
              `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
              `&timezone=Asia%2FBaku`;

  try{
    const res = await fetch(url, { signal: weatherAbort.signal });
    if (!res.ok) throw new Error('network');
    const data = await res.json();
    const c = data.current;
    const info = weatherCodeInfo(c.weather_code);
    const time = (c.time || '').split('T')[1] || '--:--';

    const iconEl = document.getElementById('weatherIcon');
    iconEl.className = 'weather__icon weather__icon--' + info.key;
    iconEl.innerHTML = info.icon;
    weatherAmbient.className = 'weather__ambient weather__ambient--' + info.key;

    animateTemp(document.getElementById('weatherTemp'), c.temperature_2m);
    document.getElementById('weatherCity').textContent = city.name;
    document.getElementById('weatherDesc').textContent = info.text;
    document.getElementById('weatherFeels').textContent = Math.round(c.apparent_temperature) + '°';
    document.getElementById('weatherHumidity').textContent = Math.round(c.relative_humidity_2m) + '%';
    document.getElementById('weatherWind').textContent = Math.round(c.wind_speed_10m) + ' km/saat';
    document.getElementById('weatherUpdated').textContent = time;

    weatherLoading.hidden = true;
    weatherBody.hidden = false;
  }catch(err){
    if (err.name === 'AbortError') return;
    weatherLoading.hidden = true;
    weatherError.hidden = false;
  }
}

/* ---- custom city dropdown ---- */
const cityPick = document.getElementById('cityPick');
const cityPickBtn = document.getElementById('cityPickBtn');
const cityPickVal = document.getElementById('cityPickVal');
const cityPickList = document.getElementById('cityPickList');

if (cityPick){
  cityPickBtn.addEventListener('click', () => {
    const open = cityPick.classList.toggle('is-open');
    cityPickBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  cityPickList.querySelectorAll('.citypick__opt').forEach(opt => {
    opt.addEventListener('click', () => {
      cityPickList.querySelector('.is-selected')?.classList.remove('is-selected');
      opt.classList.add('is-selected');
      cityPickVal.textContent = opt.textContent;
      cityPick.classList.remove('is-open');
      cityPickBtn.setAttribute('aria-expanded', 'false');
      loadWeather(opt.dataset.value);
    });
  });
  document.addEventListener('click', (e) => {
    if (!cityPick.contains(e.target)){
      cityPick.classList.remove('is-open');
      cityPickBtn.setAttribute('aria-expanded', 'false');
    }
  });
  loadWeather('baku');
}

/* ---------- Mobil menu ---------- */
const burger = document.getElementById('burgerBtn');
const mnav = document.getElementById('mNav');
burger?.addEventListener('click', () => {
  const open = mnav.classList.toggle('is-open');
  burger.classList.toggle('is-open', open);
  burger.setAttribute('aria-expanded', open ? 'true' : 'false');
});
mnav?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  mnav.classList.remove('is-open');
  burger.classList.remove('is-open');
  burger.setAttribute('aria-expanded', 'false');
}));

/* ---------- Scroll reveal ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('is-visible');
      io.unobserve(e.target);
    }
  });
}, { threshold: 0.15 });

document.querySelectorAll('.reveal').forEach((el, i) => {
  el.style.transitionDelay = (i % 6) * 60 + 'ms';
  io.observe(el);
});

/* ---------- Statistika say animasiyası ---------- */
const statEls = document.querySelectorAll('.stat__num');
const statIO = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    statIO.unobserve(e.target);
    const target = parseInt(e.target.getAttribute('data-count'), 10) || 0;
    if (reducedMotion) { e.target.textContent = target; return; }
    const dur = 1100;
    const start = performance.now();
    function tick(now){
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      e.target.textContent = Math.round(target * eased);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}, { threshold: 0.4 });
statEls.forEach(el => statIO.observe(el));

/* ---------- Marquee: seamless loop üçün məzmunu ikiqat et ---------- */
const track = document.getElementById('marqueeTrack');
if (track) {
  track.innerHTML += track.innerHTML;
}

/* ---------- Hero çat demo: canlı yazma animasiyası ---------- */
const chatBody = document.getElementById('chatBody');

const conversation = [
  { role: 'user', text: 'Salam! Mənə sadə bir sayğac funksiyası yaz.' },
  {
    role: 'ai',
    text: 'Salam! Budur JavaScript-də sadə sayğac:',
    code: 'let say = 0;\nfunction artir(){ return ++say; }'
  },
  { role: 'user', text: 'Sağ ol, çox sürətli oldu!' },
  { role: 'ai', text: 'Həmişə xidmətindəyəm 🙌 Başqa sualın olsa buradayam.' }
];

function createMsgEl(role){
  const div = document.createElement('div');
  div.className = 'msg ' + (role === 'user' ? 'msg--user' : 'msg--ai');
  return div;
}

function createTypingEl(){
  const div = document.createElement('div');
  div.className = 'typing-dots';
  div.innerHTML = '<span></span><span></span><span></span>';
  return div;
}

function wait(ms){ return new Promise(res => setTimeout(res, ms)); }

async function typeInto(el, text){
  el.innerHTML = '<span class="typed-text"></span><span class="msg__cursor"></span>';
  const span = el.querySelector('.typed-text');
  for (let i = 0; i < text.length; i++){
    span.textContent += text[i];
    await wait(14 + Math.random() * 18);
  }
  const cursor = el.querySelector('.msg__cursor');
  cursor?.remove();
}

async function runConversation(){
  if (!chatBody) return;

  if (reducedMotion){
    conversation.forEach(msg => {
      const el = createMsgEl(msg.role);
      el.textContent = msg.text;
      if (msg.code){
        const code = document.createElement('code');
        code.className = 'msg__code';
        code.textContent = msg.code;
        el.appendChild(code);
      }
      chatBody.appendChild(el);
    });
    return;
  }

  while (true){
    chatBody.innerHTML = '';
    for (const msg of conversation){
      await wait(msg.role === 'user' ? 350 : 550);

      if (msg.role === 'ai'){
        const typing = createTypingEl();
        chatBody.appendChild(typing);
        await wait(750 + Math.random() * 400);
        typing.remove();
      }

      const el = createMsgEl(msg.role);
      chatBody.appendChild(el);
      await typeInto(el, msg.text);

      if (msg.code){
        await wait(200);
        const code = document.createElement('code');
        code.className = 'msg__code';
        code.style.opacity = '0';
        el.appendChild(code);
        code.textContent = msg.code;
        requestAnimationFrame(() => {
          code.style.transition = 'opacity .35s ease';
          code.style.opacity = '1';
        });
      }

      // Uzun söhbət siyahısını sadə saxlamaq üçün köhnə mesajları yığcamlaşdır
      while (chatBody.children.length > 5){
        chatBody.removeChild(chatBody.firstChild);
      }
    }
    await wait(2600);
  }
}

runConversation();

/* ============================================================
   AI ŞƏHƏRİ — interaktiv şəhər
   ============================================================ */
const CITY_DATA = {
  chat: {
    icon: '🏢', tag: 'Söhbət Qülləsi',
    title: 'Chat — canlı süni intellekt söhbəti',
    desc: 'Ana dilində, tərəddüdsüz danışan Allote AI ilə real vaxtda ünsiyyət qur. Sual ver, fikir müzakirə et, kod yazdır — hər mövzuda addım-addım səninlə irəliləyir.',
    features: ['Təbii, insan kimi cavablar', 'Söhbət axını itirilmir, mövzu yadda qalır', 'Kod, mətn və izahat bir pəncərədə'],
    href: 'index.html', cta: 'Söhbətə başla', accent: 'var(--p1)'
  },
  image: {
    icon: '🏬', tag: 'Şəkil Studiyası',
    title: 'Image — şəkil yaratma studiyası',
    desc: 'Sadə bir cümlə ilə istədiyin görüntünü canlandır. Allote sənin təsvirini vizual sənətə çevirir — realistik, illüstrasiya və ya konsept dizayn formatında.',
    features: ['Mətndən şəkilə anında çevirmə', 'Fərqli üslub və nisbət seçimləri', 'Yüksək keyfiyyətli, sürətli nəticə'],
    href: 'index.html', cta: 'Şəkil yarat', accent: 'var(--p2)'
  },
  memory: {
    icon: '🏛', tag: 'Yaddaş Arxivi',
    title: 'Memory — uzunmüddətli yaddaş',
    desc: 'Allote səninlə bağlı vacib detalları xatırlayır — adətlərini, üslubunu, davam edən işlərini. Hər söhbətdə əvvəldən izah etməyinə ehtiyac qalmır.',
    features: ['Fərdi profil və qeydlər', 'Söhbətlər arasında davamlılıq', 'Tam nəzarət — istədiyini istənilən an sil'],
    href: 'index.html', cta: 'Yaddaşı gör', accent: 'var(--p1)'
  },
  pet: {
    icon: '🎮', tag: 'Pet Akademiyası',
    title: 'Pet — sənin AI ev heyvanın',
    desc: 'Öz virtual AI pet-ini böyüt, onunla oyna, səviyyəsini artır. Hər aktivliyin pet-inin inkişafına təsir edir — sadə köməkçidən daha çox, canlı bir yoldaş.',
    features: ['Səviyyə və inkişaf sistemi', 'Gündəlik qayğı və mini-oyunlar', 'Fərdi görünüş və aksesuarlar'],
    href: 'pet.html', cta: 'Pet-i gör', accent: 'var(--p3)'
  },
  music: {
    icon: '🎵', tag: 'Musiqi Studiyası',
    title: 'Music — musiqi yaratma otağı',
    desc: 'Bir neçə söz yaz, Allote sənin üçün melodiya ideyası və söz strukturu üretsin. Ovqatına uyğun janr seç, unikal audio ideyalar əldə et.',
    features: ['Janr və ovqat seçimi', 'Söz və melodiya təklifləri', 'Sürətli ideya generasiyası'],
    href: 'index.html', cta: 'Musiqiyə keç', accent: 'var(--p2)'
  },
  art: {
    icon: '🎨', tag: 'Sənət Qalereyası',
    title: 'Art — rəqəmsal sənət emalatxanası',
    desc: 'Rəssamlıq bacarığın olmasa belə, təsəvvüründəki sənəti reallığa çevir. Fərqli üslublarda — abstrakt, realist, anime və s. — orijinal işlər yarat.',
    features: ['Çoxsaylı sənət üslubları', 'Detallı fırça və rəng nəzarəti', 'Nəticəni birbaşa yüklə'],
    href: 'index.html', cta: 'Sənətə bax', accent: 'var(--p3)'
  }
};

const aicityWrap = document.getElementById('aicityWrap');

if (aicityWrap) {
  const NS = 'http://www.w3.org/2000/svg';
  const aicityHint = document.getElementById('aicityHint');
  const buildings = Array.from(document.querySelectorAll('.aicity__building'));

  /* ---- pəncərələri (windows) hər binanın ölçüsünə görə generasiya et ---- */
  buildings.forEach((b) => {
    const winGroup = b.querySelector('.aicity__windows');
    if (!winGroup) return;
    const x = parseFloat(b.dataset.x);
    const top = parseFloat(b.dataset.top);
    const w = parseFloat(b.dataset.w);
    const signY = parseFloat(b.dataset.signY);
    const doorTop = 464;
    const colW = 14, rowH = 16, gap = 10;
    const usableW = w - 24;
    const cols = Math.max(2, Math.floor(usableW / (colW + gap)));
    const startX = x + (w - (cols * colW + (cols - 1) * gap)) / 2;
    let rowY = top + 26;
    let seed = x; // sadə, təkrarlanan görünüş üçün determinist "təsadüfi" gecikmə
    function rand(){ seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }

    while (rowY + rowH < doorTop - 12) {
      const nearSign = Math.abs((rowY + rowH / 2) - signY) < 34;
      if (!nearSign) {
        for (let c = 0; c < cols; c++) {
          const win = document.createElementNS(NS, 'rect');
          win.setAttribute('x', (startX + c * (colW + gap)).toFixed(1));
          win.setAttribute('y', rowY.toFixed(1));
          win.setAttribute('width', colW);
          win.setAttribute('height', rowH - 5);
          win.setAttribute('rx', 2);
          win.setAttribute('class', 'aicity__win');
          const delay = (rand() * 5).toFixed(2);
          const dur = (4 + rand() * 3).toFixed(2);
          win.style.animationDelay = delay + 's';
          win.style.animationDuration = dur + 's';
          winGroup.appendChild(win);
        }
      }
      rowY += rowH + gap;
    }
  });

  /* ---- modal elementləri ---- */
  const cityModal = document.getElementById('cityModal');
  const cityModalBackdrop = document.getElementById('cityModalBackdrop');
  const cityModalClose = document.getElementById('cityModalClose');
  const cityModalBack = document.getElementById('cityModalBack');
  const cityModalIcon = document.getElementById('cityModalIcon');
  const cityModalTag = document.getElementById('cityModalTag');
  const cityModalTitle = document.getElementById('cityModalTitle');
  const cityModalDesc = document.getElementById('cityModalDesc');
  const cityModalList = document.getElementById('cityModalList');
  const cityModalCta = document.getElementById('cityModalCta');

  let cityDoorTimer = null;
  let cityActiveKey = null;

  function openCity(key, el){
    const data = CITY_DATA[key];
    if (!data || !cityModal) return;
    aicityHint?.classList.add('is-hidden');

    buildings.forEach(b => b.classList.remove('is-active'));
    el.classList.add('is-open', 'is-active');
    cityActiveKey = key;
    try { playClick(); } catch(e){}

    clearTimeout(cityDoorTimer);
    cityDoorTimer = setTimeout(() => {
      cityModal.style.setProperty('--accent', data.accent);
      cityModalIcon.textContent = data.icon;
      cityModalTag.textContent = data.tag;
      cityModalTitle.textContent = data.title;
      cityModalDesc.textContent = data.desc;
      cityModalList.innerHTML = data.features.map(f => `<li>${f}</li>`).join('');
      cityModalCta.textContent = data.cta;
      cityModalCta.href = data.href;
      cityModal.classList.add('is-open');
      cityModal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('city-lock');
    }, reducedMotion ? 0 : 480);
  }

  function closeCityModal(){
    if (!cityModal) return;
    cityModal.classList.remove('is-open');
    cityModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('city-lock');
    const key = cityActiveKey;
    setTimeout(() => {
      const el = document.querySelector(`.aicity__building[data-building="${key}"]`);
      el?.classList.remove('is-open', 'is-active');
    }, 260);
  }

  buildings.forEach(b => {
    const key = b.dataset.building;
    b.addEventListener('click', () => openCity(key, b));
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        openCity(key, b);
      }
    });
  });

  cityModalClose?.addEventListener('click', closeCityModal);
  cityModalBack?.addEventListener('click', closeCityModal);
  cityModalBackdrop?.addEventListener('click', closeCityModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cityModal?.classList.contains('is-open')) closeCityModal();
  });
}

/* "Allote AI-ya keç" linkləri adi keçid edir — heç bir click-intercept lazım deyil. */
