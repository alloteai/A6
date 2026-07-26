/* ============================================================
   ALLOTE AI — MİNİ OYUN (Home səhifəsi)
   2D sonsuz qaçış oyunu: Allote AI loqosu (kvadrat) maneələrdən
   sıçrayaraq keçir. Toxunduqda partlayır, 3 saniyə sayır və
   avtomatik yenidən başlayır. Xal yoxdur — sadəcə sonsuz davam edir.
   ============================================================ */

(function AlloteMiniGame(){
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  if (!canvas) return; // Bölmə səhifədə yoxdursa, sakitcə çıx.

  const frame     = document.getElementById('gameFrame');
  const overlay   = document.getElementById('gameOverlay');
  const countdown = document.getElementById('gameCountdown');
  const hintBtn   = document.getElementById('gameHint');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     Allote AI loqosu — oyunçu olaraq istifadə olunur
     (saytda naviqasiyada olan eyni "menu.jpg" faylı, kvadrat
     kart şəklində "cover" tərzində kəsilir — nav__logo ilə eyni məntiq)
     --------------------------------------------------------- */
  const logoImg = new Image();
  let logoLoaded = false;
  logoImg.onload = () => { logoLoaded = true; };
  logoImg.src = 'menu.jpg';

  function coverSquare(imgW, imgH){
    const side = Math.min(imgW, imgH);
    return { sx: (imgW - side) / 2, sy: (imgH - side) / 2, side };
  }

  /* ---------------------------------------------------------
     Rəng paleti (brend + maneə növləri)
     --------------------------------------------------------- */
  const COL = {
    bgTop:    '#0d0f1c',
    bgBot:    '#06060b',
    ground:   'rgba(255,255,255,.14)',
    groundFx: 'rgba(255,255,255,.06)',
    grid:     'rgba(255,255,255,.045)',
    playerA:  '#ff7a45',   // loqonun narıncı tərəfi
    playerB:  '#00e0c6',   // loqonun yaşıl/firuzəyi tərəfi
    playerDark:'#12131f',
    text:     '#f4f4fb'
  };

  // 5 maneə növü — hər birinin özünəməxsus rəngi
  const OBSTACLE_TYPES = ['spike', 'saw', 'block', 'crystal', 'mine'];
  const TYPE_COLOR = {
    spike:   '#ff4d5e', // qırmızı
    saw:     '#ffb020', // kəhrəba
    block:   '#7c5cff', // bənövşəyi
    crystal: '#00e0c6', // firuzəyi
    mine:    '#ff4dcf'  // magenta
  };

  /* ---------------------------------------------------------
     Loqoya uyğun koordinat sistemi: LOGICAL_W sabit, LOGICAL_H
     konteynerin cari en/boy nisbətinə görə hesablanır — beləliklə
     oyun istənilən ölçüdə (masaüstü/mobil) düzgün miqyaslanır.
     --------------------------------------------------------- */
  const LOGICAL_W = 1000;
  let LOGICAL_H = 450;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize(){
    const rect = frame.getBoundingClientRect();
    const cssW = Math.max(rect.width, 1);
    const cssH = Math.max(rect.height, 1);
    LOGICAL_H = LOGICAL_W * (cssH / cssW);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width  = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const scale = (cssW / LOGICAL_W) * dpr;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    GRAVITY = GRAVITY_COEF * LOGICAL_H;
    JUMP_V  = -JUMP_COEF * LOGICAL_H;
    JUMP_V2 = -JUMP2_COEF * LOGICAL_H;
  }

  /* ---------------------------------------------------------
     Oyun vəziyyəti
     --------------------------------------------------------- */
  const GROUND_FRAC = 0.80; // yerin şaquli mövqeyi (LOGICAL_H-ə nisbətən)
  const BASE_SPEED  = 360;  // logical vahid / saniyə
  const MAX_SPEED   = 620;
  const SPEED_RAMP  = 3.4;  // sürət artım tempi

  const player = {
    x: 0, y: 0, size: 0,
    vy: 0,
    grounded: true,
    jumpsUsed: 0,
    tilt: 0
  };

  // Qravitasiya və sıçrayış sürəti LOGICAL_H-ə mütənasib saxlanılır ki,
  // en/boy nisbəti (masaüstü/mobil) dəyişəndə maneələr həmişə keçilə bilsin.
  const GRAVITY_COEF = 7.0;   // * LOGICAL_H, vahid/saniyə²
  const JUMP_COEF    = 2.55;  // * LOGICAL_H, vahid/saniyə (1-ci sıçrayış)
  const JUMP2_COEF   = 2.2;   // * LOGICAL_H (havada 2-ci sıçrayış)
  let GRAVITY = GRAVITY_COEF * LOGICAL_H;
  let JUMP_V  = -JUMP_COEF * LOGICAL_H;
  let JUMP_V2 = -JUMP2_COEF * LOGICAL_H;

  let obstacles = [];
  let particles = [];
  let dust = [];

  let speed = BASE_SPEED;
  let elapsed = 0;          // cari həyatın müddəti (sürət artımı üçün)
  let nextSpawnDist = 480;
  let lastType = null;
  let lastType2 = null;

  let state = 'playing';    // 'playing' | 'dying' | 'counting'
  let countdownVal = 3;
  let countdownAcc = 0;

  let running = true;       // false olduqda dünya donub (partlayış zamanı)
  let looping = false;
  let visible = true;
  let pointerInside = false;
  let lastTime = 0;

  let hintDismissed = false;

  /* ---------------------------------------------------------
     Kömakçi funksiyalar
     --------------------------------------------------------- */
  function rand(min, max){ return min + Math.random() * (max - min); }
  function pick(arr){ return arr[(Math.random() * arr.length) | 0]; }

  function groundY(){ return LOGICAL_H * GROUND_FRAC; }

  function resetPlayer(){
    player.size = LOGICAL_H * 0.17;
    player.x = LOGICAL_W * 0.13;
    player.y = groundY() - player.size;
    player.vy = 0;
    player.grounded = true;
    player.jumpsUsed = 0;
    player.tilt = 0;
  }

  function pickNextType(){
    let t = pick(OBSTACLE_TYPES);
    let guard = 0;
    while ((t === lastType || (lastType2 && t === lastType2 && Math.random() < 0.7)) && guard < 8){
      t = pick(OBSTACLE_TYPES);
      guard++;
    }
    lastType2 = lastType;
    lastType = t;
    return t;
  }

  function spawnObstacle(){
    const type = pickNextType();
    const gY = groundY();
    let ob = { type, color: TYPE_COLOR[type], phase: Math.random() * Math.PI * 2 };

    if (type === 'spike'){
      const count = 1 + ((Math.random() * 3) | 0);
      const spikeW = LOGICAL_H * rand(0.09, 0.12);
      ob.width = spikeW * count;
      ob.height = LOGICAL_H * rand(0.14, 0.20);
      ob.count = count;
      ob.spikeW = spikeW;
    } else if (type === 'saw'){
      ob.width = LOGICAL_H * 0.19;
      ob.height = LOGICAL_H * 0.19;
      ob.hover = LOGICAL_H * 0.045;
    } else if (type === 'block'){
      ob.width = LOGICAL_H * rand(0.13, 0.17);
      ob.height = LOGICAL_H * rand(0.28, 0.36);
    } else if (type === 'crystal'){
      ob.width = LOGICAL_H * rand(0.20, 0.26);
      ob.height = LOGICAL_H * rand(0.22, 0.32);
    } else if (type === 'mine'){
      ob.width = LOGICAL_H * 0.15;
      ob.height = LOGICAL_H * 0.15;
      ob.hover = LOGICAL_H * rand(0.05, 0.08);
    }

    ob.x = LOGICAL_W + ob.width + 10;
    ob.y = gY - ob.height - (ob.hover || 0);
    obstacles.push(ob);

    // Növbəti maneəyə qədər olan məsafə — enliliyə görə uyğunlaşdırılır,
    // hər dəfə fərqli, təkrarsız aralıqla (generator).
    const gapBase = rand(300, 520);
    nextSpawnDist = gapBase + ob.width * rand(0.8, 1.4);
  }

  function resetWorld(){
    obstacles = [];
    speed = BASE_SPEED;
    elapsed = 0;
    nextSpawnDist = rand(360, 520);
    lastType = null;
    lastType2 = null;
    resetPlayer();
  }

  /* ---------------------------------------------------------
     Sıçrama
     --------------------------------------------------------- */
  function jump(){
    if (state !== 'playing') return;
    if (player.grounded){
      player.vy = JUMP_V;
      player.grounded = false;
      player.jumpsUsed = 1;
    } else if (player.jumpsUsed < 2){
      player.vy = JUMP_V2;
      player.jumpsUsed = 2;
    }
    dismissHint();
  }

  function dismissHint(){
    if (hintDismissed) return;
    hintDismissed = true;
    if (hintBtn) hintBtn.classList.add('is-hidden');
  }

  /* ---------------------------------------------------------
     Partlayış hissəcikləri
     --------------------------------------------------------- */
  function spawnExplosion(px, py, sizeRef){
    if (logoLoaded && logoImg.naturalWidth){
      const cover = coverSquare(logoImg.naturalWidth, logoImg.naturalHeight);
      const grid = 6;
      const srcCell = cover.side / grid;
      const destCell = sizeRef / grid;
      for (let row = 0; row < grid; row++){
        for (let col = 0; col < grid; col++){
          const ang = Math.atan2(row - grid / 2 + 0.5, col - grid / 2 + 0.5);
          const dist = Math.hypot(col - grid / 2 + 0.5, row - grid / 2 + 0.5);
          const spd = 90 + dist * rand(70, 130);
          particles.push({
            img: true,
            sx: cover.sx + col * srcCell,
            sy: cover.sy + row * srcCell,
            sw: srcCell,
            sh: srcCell,
            x: px + col * destCell + destCell / 2,
            y: py + row * destCell + destCell / 2,
            size: destCell,
            vx: Math.cos(ang) * spd + rand(-40, 40),
            vy: Math.sin(ang) * spd - 160 + rand(-40, 40),
            rot: 0,
            vrot: rand(-6, 6),
            life: 1,
            decay: rand(0.55, 0.9)
          });
        }
      }
    } else {
      const colors = [COL.playerA, COL.playerB, COL.playerDark, '#ffffff'];
      const count = 30;
      const cx = px + sizeRef / 2, cy = py + sizeRef / 2;
      for (let i = 0; i < count; i++){
        const ang = Math.random() * Math.PI * 2;
        const spd = rand(60, 420);
        particles.push({
          img: false,
          x: cx, y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 120,
          size: rand(sizeRef * 0.05, sizeRef * 0.16),
          rot: Math.random() * Math.PI,
          vrot: rand(-8, 8),
          color: colors[(Math.random() * colors.length) | 0],
          life: 1,
          decay: rand(0.7, 1.3)
        });
      }
    }
  }

  function updateParticles(dt){
    for (let i = particles.length - 1; i >= 0; i--){
      const p = particles[i];
      p.vy += GRAVITY * 0.55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawParticles(){
    for (let i = 0; i < particles.length; i++){
      const p = particles[i];
      if (p.life <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.img){
        ctx.drawImage(logoImg, p.sx, p.sy, p.sw, p.sh, -p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------
     Toz effekti (qaçış zamanı ayaq altından)
     --------------------------------------------------------- */
  function spawnDust(){
    if (prefersReducedMotion) return;
    dust.push({
      x: player.x + player.size * 0.2,
      y: groundY() - 2,
      vx: -speed * rand(0.3, 0.6),
      size: rand(4, 9),
      life: 1
    });
  }

  function updateDust(dt){
    for (let i = dust.length - 1; i >= 0; i--){
      const d = dust[i];
      d.x += d.vx * dt;
      d.life -= dt * 1.6;
      if (d.life <= 0) dust.splice(i, 1);
    }
  }

  function drawDust(){
    for (let i = 0; i < dust.length; i++){
      const d = dust[i];
      if (d.life <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, d.life) * 0.35;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * d.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------
     Fon: incə şəbəkə + üfüqi hərəkət hissi
     --------------------------------------------------------- */
  let bgScroll = 0;

  function drawBackground(dt){
    const gY = groundY();

    // fon qradiyenti
    const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    g.addColorStop(0, COL.bgTop);
    g.addColorStop(1, COL.bgBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // uzaq üfüqi işıq zolağı
    const glow = ctx.createRadialGradient(LOGICAL_W * 0.8, LOGICAL_H * 0.1, 10, LOGICAL_W * 0.8, LOGICAL_H * 0.1, LOGICAL_W * 0.6);
    glow.addColorStop(0, 'rgba(124,92,255,.10)');
    glow.addColorStop(1, 'rgba(124,92,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (running && state === 'playing') bgScroll += speed * dt * 0.35;
    const gap = LOGICAL_H * 0.11;
    const offset = bgScroll % gap;
    ctx.strokeStyle = COL.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -offset; x < LOGICAL_W; x += gap){
      ctx.moveTo(x, gY);
      ctx.lineTo(x - gY * 0.35, 0);
    }
    ctx.stroke();

    // yer xətti
    ctx.fillStyle = 'rgba(255,255,255,.02)';
    ctx.fillRect(0, gY, LOGICAL_W, LOGICAL_H - gY);
    ctx.strokeStyle = COL.ground;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.lineTo(LOGICAL_W, gY);
    ctx.stroke();

    // kəsik-kəsik hərəkət edən xətt (sürət hissi)
    const dashGap = LOGICAL_H * 0.09;
    const dashOffset = bgScroll % dashGap;
    ctx.strokeStyle = COL.groundFx;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -dashOffset; x < LOGICAL_W; x += dashGap){
      ctx.moveTo(x, gY + 8);
      ctx.lineTo(x + dashGap * 0.5, gY + 8);
    }
    ctx.stroke();
  }

  /* ---------------------------------------------------------
     Maneələrin çəkilməsi
     --------------------------------------------------------- */
  function drawObstacle(ob){
    ctx.save();
    ctx.shadowColor = ob.color;
    ctx.shadowBlur = LOGICAL_H * 0.05;

    if (ob.type === 'spike'){
      ctx.fillStyle = ob.color;
      for (let i = 0; i < ob.count; i++){
        const bx = ob.x + i * ob.spikeW;
        ctx.beginPath();
        ctx.moveTo(bx, ob.y + ob.height);
        ctx.lineTo(bx + ob.spikeW / 2, ob.y);
        ctx.lineTo(bx + ob.spikeW, ob.y + ob.height);
        ctx.closePath();
        ctx.fill();
      }
    } else if (ob.type === 'saw'){
      const cx = ob.x + ob.width / 2;
      const cy = ob.y + ob.height / 2;
      const r = ob.width / 2;
      const rot = (running ? performance.now() * 0.006 : ob._frozenRot || 0);
      if (!running) ob._frozenRot = rot;
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = ob.color;
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++){
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = a0 + (Math.PI * 2) / teeth / 2;
        ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a1) * r * 1.22, Math.sin(a1) * r * 1.22);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COL.playerDark;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(-cx, -cy);
    } else if (ob.type === 'block'){
      const r = LOGICAL_H * 0.02;
      roundRect(ob.x, ob.y, ob.width, ob.height, r);
      ctx.fillStyle = ob.color;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.fillRect(ob.x + ob.width * 0.14, ob.y + ob.height * 0.08, ob.width * 0.18, ob.height * 0.84);
    } else if (ob.type === 'crystal'){
      const cx = ob.x + ob.width / 2;
      const baseY = ob.y + ob.height;
      ctx.fillStyle = ob.color;
      drawDiamond(cx, baseY, ob.width * 0.62, ob.height);
      ctx.globalAlpha = 0.7;
      drawDiamond(cx - ob.width * 0.28, baseY, ob.width * 0.4, ob.height * 0.62);
      drawDiamond(cx + ob.width * 0.28, baseY, ob.width * 0.4, ob.height * 0.62);
      ctx.globalAlpha = 1;
    } else if (ob.type === 'mine'){
      const cx = ob.x + ob.width / 2;
      const bob = Math.sin((ob.phase || 0) + (running ? performance.now() * 0.004 : 0)) * (LOGICAL_H * 0.012);
      const cy = ob.y + ob.height / 2 + bob;
      ctx.fillStyle = ob.color;
      ctx.beginPath();
      ctx.arc(cx, cy, ob.width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, ob.width / 2 + 4, 0, Math.PI * 2);
      ctx.stroke();
      // kiçik "tikan"lar
      ctx.strokeStyle = ob.color;
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++){
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * ob.width * 0.5, cy + Math.sin(a) * ob.width * 0.5);
        ctx.lineTo(cx + Math.cos(a) * ob.width * 0.68, cy + Math.sin(a) * ob.width * 0.68);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawDiamond(cx, baseY, w, h){
    ctx.beginPath();
    ctx.moveTo(cx, baseY - h);
    ctx.lineTo(cx + w / 2, baseY - h * 0.45);
    ctx.lineTo(cx, baseY);
    ctx.lineTo(cx - w / 2, baseY - h * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  /* ---------------------------------------------------------
     Oyunçu (Allote AI loqosu — kvadrat) çəkilməsi
     --------------------------------------------------------- */
  function drawPlayer(){
    if (state !== 'playing') return;
    const s = player.size;
    const cx = player.x + s / 2;
    const cy = player.y + s / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(player.tilt);
    ctx.translate(-s / 2, -s / 2);

    const r = s * 0.22;

    ctx.save();
    ctx.shadowColor = 'rgba(124,92,255,.55)';
    ctx.shadowBlur = s * 0.35;
    roundRect(0, 0, s, s, r);
    ctx.fillStyle = COL.playerDark;
    ctx.fill();
    ctx.restore();

    // diaqonal iki-tonlu marka (narıncı / firuzəyi) — loqodan ilhamlanıb
    ctx.save();
    roundRect(0, 0, s, s, r);
    ctx.clip();

    if (logoLoaded && logoImg.naturalWidth){
      const cover = coverSquare(logoImg.naturalWidth, logoImg.naturalHeight);
      ctx.drawImage(logoImg, cover.sx, cover.sy, cover.side, cover.side, 0, 0, s, s);
    } else {
      ctx.fillStyle = COL.playerA;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s, 0);
      ctx.lineTo(0, s);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = COL.playerB;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(s, 0);
      ctx.lineTo(s, s);
      ctx.lineTo(0, s);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = 0.22;
      ctx.fillStyle = COL.playerDark;
      roundRect(s * 0.14, s * 0.14, s * 0.72, s * 0.72, r * 0.6);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 ' + Math.round(s * 0.52) + 'px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', s / 2, s / 2 + s * 0.03);
    }
    ctx.restore();

    // xarici kontur
    roundRect(0, 0, s, s, r);
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = Math.max(1.2, s * 0.02);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------------------------------------------------------
     Toqquşma
     --------------------------------------------------------- */
  function checkCollision(){
    const pad = player.size * 0.14;
    const px0 = player.x + pad, px1 = player.x + player.size - pad;
    const py0 = player.y + pad, py1 = player.y + player.size - pad;

    for (let i = 0; i < obstacles.length; i++){
      const ob = obstacles[i];
      const opad = ob.width * 0.08;
      const ox0 = ob.x + opad, ox1 = ob.x + ob.width - opad;
      const oy0 = ob.y + opad, oy1 = ob.y + ob.height - opad;
      if (px1 > ox0 && px0 < ox1 && py1 > oy0 && py0 < oy1){
        return true;
      }
    }
    return false;
  }

  /* ---------------------------------------------------------
     Ölüm / partlayış / geri dönüş axını
     --------------------------------------------------------- */
  function die(){
    if (state !== 'playing') return;
    state = 'dying';
    running = false;
    const s = player.size;
    spawnExplosion(player.x, player.y, s);
    if (overlay) overlay.classList.add('is-active');
    countdownVal = 3;
    countdownAcc = 0;
    if (countdown) countdown.textContent = String(countdownVal);
    state = 'counting';
  }

  function tickCountdown(dt){
    countdownAcc += dt;
    if (countdownAcc >= 1){
      countdownAcc = 0;
      countdownVal -= 1;
      if (countdownVal <= 0){
        if (overlay) overlay.classList.remove('is-active');
        resetWorld();
        state = 'playing';
        running = true;
      } else if (countdown){
        countdown.textContent = String(countdownVal);
      }
    }
  }

  /* ---------------------------------------------------------
     Əsas yeniləmə dövrü
     --------------------------------------------------------- */
  let dustTimer = 0;

  function update(dt){
    if (state === 'playing' && running){
      elapsed += dt;
      speed = Math.min(MAX_SPEED, BASE_SPEED + elapsed * SPEED_RAMP);

      // fizika
      player.vy += GRAVITY * dt;
      player.y += player.vy * dt;
      const gY = groundY();
      if (player.y + player.size >= gY){
        player.y = gY - player.size;
        player.vy = 0;
        if (!player.grounded){
          player.grounded = true;
          player.jumpsUsed = 0;
        }
      } else {
        player.grounded = false;
      }
      player.tilt = Math.max(-0.35, Math.min(0.5, player.vy / (LOGICAL_H * 2.6)));

      if (player.grounded && !prefersReducedMotion){
        dustTimer += dt;
        if (dustTimer > 0.06){ dustTimer = 0; spawnDust(); }
      }

      // maneələr
      for (let i = obstacles.length - 1; i >= 0; i--){
        obstacles[i].x -= speed * dt;
        if (obstacles[i].x + obstacles[i].width < -20) obstacles.splice(i, 1);
      }
      nextSpawnDist -= speed * dt;
      if (nextSpawnDist <= 0) spawnObstacle();

      if (checkCollision()) die();
    } else if (state === 'counting'){
      tickCountdown(dt);
    }

    updateParticles(dt);
    updateDust(dt);
  }

  function render(dt){
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    drawBackground(dt);
    drawDust();
    for (let i = 0; i < obstacles.length; i++) drawObstacle(obstacles[i]);
    drawPlayer();
    drawParticles();
  }

  /* ---------------------------------------------------------
     Əsas dövr (rAF) — görünməyəndə dayanır (performans üçün)
     --------------------------------------------------------- */
  function loop(now){
    if (!looping) return;
    let dt = (now - lastTime) / 1000;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05); // tab dəyişəndə sıçrayışın qarşısını al
    lastTime = now;

    update(dt);
    render(dt);

    requestAnimationFrame(loop);
  }

  function startLoop(){
    if (looping) return;
    looping = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function stopLoop(){
    looping = false;
  }

  // Oyun səhifədə görünən kimi işləməlidir (istifadəçi hover etməsə belə) —
  // yalnız tab gizli olduqda və ya bölmə ekrandan çıxdıqda dayanır.
  function refreshLoopState(){
    if (visible) startLoop();
    else stopLoop();
  }

  /* ---------------------------------------------------------
     Görünürlük idarəsi
     --------------------------------------------------------- */
  let sectionVisible = true;

  if ('IntersectionObserver' in window){
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        sectionVisible = entry.isIntersecting;
        visible = sectionVisible && !document.hidden;
        refreshLoopState();
      });
    }, { threshold: 0.05 });
    io.observe(frame);
  }

  document.addEventListener('visibilitychange', () => {
    visible = sectionVisible && !document.hidden;
    refreshLoopState();
  });

  /* ---------------------------------------------------------
     Giriş (klaviatura / toxunma / klik)
     --------------------------------------------------------- */
  frame.addEventListener('mouseenter', () => { pointerInside = true; });
  frame.addEventListener('mouseleave', () => { pointerInside = false; });

  frame.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    jump();
  }, { passive: false });

  frame.setAttribute('tabindex', '0');

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
    const active = document.activeElement;
    const focusedInGame = active === frame || (frame && frame.contains(active));
    if (!pointerInside && !focusedInGame) return; // səhifənin qalan hissəsini pozma
    e.preventDefault();
    jump();
  }, { passive: false });

  /* ---------------------------------------------------------
     Ölçü dəyişikliyi
     --------------------------------------------------------- */
  let resizeRaf = null;
  function scheduleResize(){
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => { resize(); });
  }
  window.addEventListener('resize', scheduleResize);
  if ('ResizeObserver' in window){
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(frame);
  }

  /* ---------------------------------------------------------
     Başlanğıc
     --------------------------------------------------------- */
  resize();
  resetWorld();
  visible = !document.hidden;
  startLoop();

})();
