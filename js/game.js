// ARK — main game engine
'use strict';

(() => {
  // ---------------------------------------------------------------- constants
  const W = 480, H = 640;
  const HUD_H = 40;
  const GRID_X = 10, GRID_Y = 76, COLS = 12;
  const BRICK_W = (W - GRID_X * 2) / COLS;
  const BRICK_H = 20;
  const PADDLE_Y = H - 42, PADDLE_H = 16;
  const PADDLE_W_BASE = 92, PADDLE_W_EXPANDED = 150;
  const BALL_R = 7;
  const BASE_SPEED = 330, MAX_SPEED = 480;
  const SLOW_FACTOR = 0.62;
  const PADDLE_KEY_SPEED = 520;
  const LASER_COOLDOWN = 0.35, LASER_SPEED = 700;
  const MAX_BALLS = 8;
  const CAPSULE_FALL = 140;
  const DROP_CHANCE = 0.20;
  const RAIDER_POINTS = 500;
  const ORB_SPEED = 90, ORB_R = 9;
  const HS_KEY = 'ark-highscore';

  const POWERUP_DURATION = { E: 20, L: 12, S: 10, C: 15 };
  const POWERUP_INFO = {
    E: { label: 'EXPAND', color: '#33ff99' },
    L: { label: 'LASER', color: '#ff3355' },
    M: { label: 'MULTIBALL', color: '#ffcc00' },
    S: { label: 'SLOW', color: '#00eeff' },
    C: { label: 'CATCH', color: '#cc66ff' },
    D: { label: 'DESTROY', color: '#ff9933' },
    1: { label: '1UP', color: '#ffffff' },
  };
  const DROP_TABLE = [
    ['E', 20], ['L', 14], ['M', 14], ['S', 14], ['C', 14], ['D', 14], ['1', 10],
  ];

  // ---------------------------------------------------------------- dom
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const overlays = {
    title: $('overlay-title'),
    pause: $('overlay-pause'),
    gameover: $('overlay-gameover'),
  };

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  // ---------------------------------------------------------------- state
  let state = 'title'; // title | playing | levelclear | bossdown | gameover | paused
  let demoActive = false; // attract mode: the demo AI plays behind the carousel
  let prevState = 'title'; // state before pause
  let tNow = 0; // game clock (s), frozen while paused
  let levelIndex = 0; // 0..7 normal, 8 = boss
  let loop = 0; // completed DOH fights
  let score = 0;
  let lives = 3;
  let hiscore = 0;
  let combo = 0;
  let levelBonus = 0;
  let stateTimer = 0; // for interstitials

  try { hiscore = parseInt(localStorage.getItem(HS_KEY) || '0', 10) || 0; } catch (e) { /* ignore */ }

  const paddle = { x: W / 2, w: PADDLE_W_BASE, targetW: PADDLE_W_BASE };
  let balls = [];
  let bricks = [];
  let capsules = [];
  let lasers = [];
  let raiders = [];
  let orbs = [];
  let particles = [];
  let floatTexts = [];
  let boss = null; // { cores:[], swayT, shotTimer }
  let shake = 0;
  let flash = 0;
  let banner = null; // { text, sub, until }
  let laserTimer = 0;
  let raiderTimer = 0;

  // powerup expiry timestamps (game seconds)
  const fx = { expandUntil: 0, laserUntil: 0, slowUntil: 0, stickyUntil: 0 };

  // ---------------------------------------------------------------- starfield
  const stars = [];
  for (let i = 0; i < 70; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 0.5 + Math.random() * 1.6,
      v: 8 + Math.random() * 26,
      tw: Math.random() * Math.PI * 2,
    });
  }

  // ---------------------------------------------------------------- utils
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }

  function addFloatText(x, y, text, color) {
    floatTexts.push({ x, y, text, color, life: 1.1 });
  }

  function burst(x, y, color, n = 10, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(speed * 0.3, speed);
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        size: rand(2, 5),
        color,
        life: rand(0.35, 0.8),
      });
    }
  }

  // ---------------------------------------------------------------- input
  const keys = {};
  let touchId = null;
  let touchStartX = 0, touchStartT = 0, touchMoved = 0, touchLastX = 0;

  function paddleScreenX() {
    const rect = canvas.getBoundingClientRect();
    return rect;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.code] = true;
    ArkAudio.resume();
    if (e.code === 'Space') {
      if (state === 'playing') e.preventDefault();
      launchBalls();
    } else if (e.code === 'KeyP') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousemove', (e) => {
    if (state !== 'playing') return;
    const rect = paddleScreenX();
    paddle.x = ((e.clientX - rect.left) / rect.width) * W;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    ArkAudio.resume();
    launchBalls();
  });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    ArkAudio.resume();
    if (touchId !== null) return;
    const t = e.changedTouches[0];
    touchId = t.identifier;
    touchStartX = t.clientX;
    touchLastX = t.clientX;
    touchStartT = performance.now();
    touchMoved = 0;
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (t.identifier !== touchId) continue;
      const rect = paddleScreenX();
      const dx = (t.clientX - touchLastX) * (W / rect.width);
      paddle.x += dx;
      touchMoved += Math.abs(t.clientX - touchLastX);
      touchLastX = t.clientX;
    }
  }, { passive: false });

  function endTouch(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== touchId) continue;
      const dt = performance.now() - touchStartT;
      if (dt < 250 && touchMoved < 8) launchBalls(); // quick tap = launch
      touchId = null;
    }
  }
  canvas.addEventListener('touchend', endTouch, { passive: false });
  canvas.addEventListener('touchcancel', endTouch, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });

  // ---------------------------------------------------------------- buttons
  function toggleMute() {
    const m = ArkAudio.toggleMute();
    $('btn-mute').classList.toggle('muted', m);
    $('btn-mute').textContent = m ? '✕' : '♪';
  }

  $('btn-mute').addEventListener('click', () => { ArkAudio.resume(); toggleMute(); });
  $('btn-pause').addEventListener('click', () => {
    ArkAudio.resume();
    ArkAudio.SFX.uiClick();
    if (state === 'playing') pauseGame();
    else if (state === 'paused') resumeGame();
  });
  $('btn-start').addEventListener('click', () => { ArkAudio.resume(); ArkAudio.SFX.uiClick(); startGame(); });
  $('btn-resume').addEventListener('click', () => { ArkAudio.SFX.uiClick(); resumeGame(); });
  $('btn-quit').addEventListener('click', () => { ArkAudio.SFX.uiClick(); quitToTitle(); });
  $('btn-again').addEventListener('click', () => { ArkAudio.SFX.uiClick(); startGame(); });
  $('btn-title').addEventListener('click', () => { ArkAudio.SFX.uiClick(); quitToTitle(); });

  if (ArkAudio.isMuted()) {
    $('btn-mute').classList.add('muted');
    $('btn-mute').textContent = '✕';
  }

  // ---------------------------------------------------------------- flow
  function showOverlay(name) {
    for (const k of Object.keys(overlays)) overlays[k].classList.toggle('hidden', k !== name);
  }
  function hideOverlays() {
    for (const k of Object.keys(overlays)) overlays[k].classList.add('hidden');
  }

  function startGame() {
    score = 0;
    lives = 3;
    loop = 0;
    levelIndex = 0;
    hideOverlays();
    ArkAudio.startMusic();
    loadLevel();
    state = 'playing';
  }

  function pauseGame() {
    if (demoActive) return; // attract mode never pauses (tab-blur stays inert)
    if (state !== 'playing') return;
    prevState = state;
    state = 'paused';
    showOverlay('pause');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = prevState;
    hideOverlays();
  }

  function quitToTitle() {
    state = 'title';
    if (score > hiscore) {
      hiscore = score;
      try { localStorage.setItem(HS_KEY, String(hiscore)); } catch (e) { /* ignore */ }
    }
    $('title-hiscore').textContent = hiscore;
    showOverlay('title');
  }

  function gameOver() {
    state = 'gameover';
    ArkAudio.stopMusic();
    ArkAudio.SFX.gameOver();
    const isNew = score > hiscore;
    if (isNew) {
      hiscore = score;
      try { localStorage.setItem(HS_KEY, String(hiscore)); } catch (e) { /* ignore */ }
    }
    $('final-score').textContent = score;
    $('new-hiscore').classList.toggle('hidden', !isNew);
    showOverlay('gameover');
    if (window.HighScores) HighScores.check('ark', score);
  }

  function baseSpeed() {
    const s = BASE_SPEED * (1 + 0.05 * Math.min(levelIndex, 8)) * (1 + 0.15 * loop);
    return Math.min(s, MAX_SPEED);
  }

  function currentBallSpeed() {
    return baseSpeed() * (tNow < fx.slowUntil ? SLOW_FACTOR : 1);
  }

  function loadLevel() {
    bricks = [];
    capsules = [];
    lasers = [];
    raiders = [];
    orbs = [];
    particles = [];
    floatTexts = [];
    boss = null;
    fx.expandUntil = 0; fx.laserUntil = 0; fx.slowUntil = 0; fx.stickyUntil = 0;
    paddle.w = PADDLE_W_BASE; paddle.targetW = PADDLE_W_BASE;
    paddle.x = W / 2;
    combo = 0;
    raiderTimer = rand(12, 20);

    const isBoss = levelIndex === LEVELS.length;
    const def = isBoss ? BOSS_LEVEL : LEVELS[levelIndex];

    def.map.forEach((row, r) => {
      for (let c = 0; c < COLS; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        bricks.push(makeBrick(ch, GRID_X + c * BRICK_W, GRID_Y + r * BRICK_H));
      }
    });

    if (isBoss) {
      boss = { swayT: 0, shotTimer: rand(1.2, 2.2), coreHP: BOSS_LEVEL.coreHP + loop };
      const cw = BRICK_W, chh = BRICK_H;
      const totalW = BOSS_LEVEL.coreCols * cw;
      const x0 = (W - totalW) / 2;
      const y0 = GRID_Y + 30;
      for (let r = 0; r < BOSS_LEVEL.coreRows; r++) {
        for (let c = 0; c < BOSS_LEVEL.coreCols; c++) {
          const b = makeBrick('P', x0 + c * cw, y0 + r * chh);
          b.isCore = true;
          b.hp = boss.coreHP;
          b.maxHP = boss.coreHP;
          b.baseX = b.x;
          b.sway = true;
          bricks.push(b);
        }
      }
    }

    resetBallOnPaddle();
    const name = isBoss ? '⚠ DÖOH ⚠' : `${levelIndex + 1}. ${def.name}`;
    banner = { text: isBoss ? name : `LEVEL ${levelIndex + 1}`, sub: name, until: tNow + 1.8 };
  }

  function makeBrick(ch, x, y) {
    return { ch, x, y, w: BRICK_W, h: BRICK_H, hp: ch === 'S' ? 2 : 1, flash: 0, alive: true, sway: false };
  }

  function resetBallOnPaddle() {
    balls = [{
      x: paddle.x, y: PADDLE_Y - BALL_R - 1,
      vx: 0, vy: 0,
      stuck: true, offset: 0,
      trail: [],
    }];
  }

  function launchBalls() {
    if (state !== 'playing') return;
    let launched = false;
    for (const b of balls) {
      if (b.stuck) {
        const ang = -Math.PI / 2 + rand(-0.35, 0.35);
        const sp = currentBallSpeed();
        b.vx = Math.cos(ang) * sp;
        b.vy = Math.sin(ang) * sp;
        b.stuck = false;
        launched = true;
      }
    }
    if (launched) ArkAudio.SFX.paddle();
  }

  // ---------------------------------------------------------------- powerups
  function rollCapsuleChar() {
    const total = DROP_TABLE.reduce((s, e) => s + e[1], 0);
    let r = Math.random() * total;
    for (const [ch, wgt] of DROP_TABLE) {
      r -= wgt;
      if (r <= 0) return ch;
    }
    return 'E';
  }

  function maybeDropCapsule(x, y) {
    if (Math.random() < DROP_CHANCE) {
      capsules.push({ x, y, ch: rollCapsuleChar(), vy: CAPSULE_FALL });
    }
  }

  function applyPowerup(ch) {
    const info = POWERUP_INFO[ch];
    addFloatText(paddle.x, PADDLE_Y - 24, info.label + '!', info.color);
    switch (ch) {
      case 'E':
        fx.expandUntil = tNow + POWERUP_DURATION.E;
        break;
      case 'L':
        fx.laserUntil = tNow + POWERUP_DURATION.L;
        laserTimer = 0;
        break;
      case 'M': {
        const extra = [];
        for (const b of balls) {
          if (balls.length + extra.length >= MAX_BALLS) break;
          if (b.stuck) continue;
          const sp = currentBallSpeed();
          const ang = Math.atan2(b.vy, b.vx) + rand(0.4, 0.9) * (Math.random() < 0.5 ? 1 : -1);
          extra.push({ x: b.x, y: b.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, stuck: false, offset: 0, trail: [] });
        }
        balls.push(...extra);
        break;
      }
      case 'S': {
        fx.slowUntil = tNow + POWERUP_DURATION.S;
        for (const b of balls) {
          if (b.stuck) continue;
          const sp = currentBallSpeed();
          const m = Math.hypot(b.vx, b.vy) || 1;
          b.vx = (b.vx / m) * sp;
          b.vy = (b.vy / m) * sp;
        }
        break;
      }
      case 'C':
        fx.stickyUntil = tNow + POWERUP_DURATION.C;
        break;
      case 'D': {
        // shockwave: destroy up to 12 random destructible bricks
        const targets = bricks.filter((b) => b.alive && b.ch !== 'X' && !b.isCore);
        for (let i = 0; i < Math.min(12, targets.length); i++) {
          const idx = Math.floor(Math.random() * targets.length);
          const b = targets.splice(idx, 1)[0];
          destroyBrick(b, false);
        }
        shake = Math.max(shake, 14);
        flash = Math.max(flash, 0.5);
        ArkAudio.SFX.lifeLost();
        ArkAudio.SFX.levelClear();
        break;
      }
      case '1':
        lives = Math.min(lives + 1, 6);
        ArkAudio.SFX.extraLife();
        break;
    }
    if (ch !== '1') ArkAudio.SFX.powerup();
  }

  // ---------------------------------------------------------------- scoring
  function addScore(pts, x, y, color) {
    const mult = Math.max(1, Math.min(combo, 8));
    const gained = pts * mult;
    score += gained;
    if (score > hiscore) {
      hiscore = score; // live update; persisted on gameover
    }
    addFloatText(x, y, `+${gained}`, color || '#ffffff');
  }

  // ---------------------------------------------------------------- raiders
  function spawnRaider() {
    const fromLeft = Math.random() < 0.5;
    const shapes = ['tri', 'dia', 'hex'];
    raiders.push({
      x: fromLeft ? -24 : W + 24,
      y: rand(100, 300),
      vx: (fromLeft ? 1 : -1) * rand(120, 200),
      shape: shapes[Math.floor(Math.random() * shapes.length)],
      angle: 0,
      spin: rand(2, 5) * (Math.random() < 0.5 ? 1 : -1),
      r: 14,
      alive: true,
    });
    ArkAudio.SFX.raider();
  }

  function killRaider(rd, byBall) {
    rd.alive = false;
    combo++;
    addScore(RAIDER_POINTS, rd.x, rd.y, '#ff9933');
    burst(rd.x, rd.y, '#ff9933', 14, 220);
    ArkAudio.SFX.brick(6);
    if (Math.random() < 0.3) capsules.push({ x: rd.x, y: rd.y, ch: rollCapsuleChar(), vy: CAPSULE_FALL });
  }

  // ---------------------------------------------------------------- bricks
  function destroyBrick(b, allowDrop = true) {
    b.alive = false;
    const color = BRICK_COLORS[b.ch] || '#ffffff';
    const pts = BRICK_POINTS[b.ch] || 50;
    combo++;
    addScore(pts, b.x + b.w / 2, b.y + b.h / 2, color);
    burst(b.x + b.w / 2, b.y + b.h / 2, color, b.isCore ? 16 : 10);
    if (allowDrop && !b.isCore) maybeDropCapsule(b.x + b.w / 2, b.y + b.h / 2);
    ArkAudio.SFX.brick(combo);
  }

  function damageBrick(b) {
    if (b.ch === 'X') {
      ArkAudio.SFX.steel();
      burst(b.x + b.w / 2, b.y + b.h / 2, '#9aa7b8', 4, 90);
      return;
    }
    b.hp--;
    b.flash = 0.15;
    if (b.hp <= 0) {
      if (b.isCore) {
        destroyBrick(b);
        ArkAudio.SFX.bossHit();
        shake = Math.max(shake, 6);
      } else if (b.ch === 'S') {
        destroyBrick(b);
      } else {
        destroyBrick(b);
      }
    } else {
      ArkAudio.SFX.silver();
    }
  }

  function destructiblesLeft() {
    return bricks.some((b) => b.alive && b.ch !== 'X');
  }

  // ---------------------------------------------------------------- balls
  function updateBall(b, dt) {
    if (b.stuck) {
      b.x = paddle.x + b.offset;
      b.y = PADDLE_Y - BALL_R - 1;
      return;
    }
    const speed = Math.hypot(b.vx, b.vy);
    const steps = Math.max(1, Math.ceil((speed * dt) / 6));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      b.x += b.vx * sdt;
      b.y += b.vy * sdt;

      // walls
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); ArkAudio.SFX.wall(); }
      if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx); ArkAudio.SFX.wall(); }
      if (b.y < HUD_H + BALL_R) { b.y = HUD_H + BALL_R; b.vy = Math.abs(b.vy); ArkAudio.SFX.wall(); }

      // bricks (one per substep)
      for (const br of bricks) {
        if (!br.alive) continue;
        if (!circleRect(b.x, b.y, BALL_R, br.x, br.y, br.w, br.h)) continue;
        // resolve on smaller penetration axis
        const nx = clamp(b.x, br.x, br.x + br.w);
        const ny = clamp(b.y, br.y, br.y + br.h);
        const dx = b.x - nx, dy = b.y - ny;
        if (Math.abs(dx) > Math.abs(dy)) {
          b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
          b.x = dx > 0 ? br.x + br.w + BALL_R : br.x - BALL_R;
        } else {
          b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
          b.y = dy > 0 ? br.y + br.h + BALL_R : br.y - BALL_R;
        }
        damageBrick(br);
        break;
      }

      // raiders
      for (const rd of raiders) {
        if (!rd.alive) continue;
        const dx = b.x - rd.x, dy = b.y - rd.y;
        if (dx * dx + dy * dy <= (BALL_R + rd.r) * (BALL_R + rd.r)) {
          killRaider(rd, true);
          b.vy = -b.vy; // bounce off
        }
      }

      // boss orbs
      for (const o of orbs) {
        if (!o.alive) continue;
        const dx = b.x - o.x, dy = b.y - o.y;
        if (dx * dx + dy * dy <= (BALL_R + ORB_R) * (BALL_R + ORB_R)) {
          o.alive = false;
          combo++;
          addScore(200, o.x, o.y, '#ff3355');
          burst(o.x, o.y, '#ff3355', 8);
          ArkAudio.SFX.brick(4);
        }
      }

      // paddle
      if (b.vy > 0 && circleRect(b.x, b.y, BALL_R, paddle.x - paddle.w / 2, PADDLE_Y, paddle.w, PADDLE_H)) {
        const rel = clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
        const ang = -Math.PI / 2 + rel * (Math.PI / 3);
        const sp = currentBallSpeed();
        b.vx = Math.cos(ang) * sp;
        b.vy = Math.sin(ang) * sp;
        b.y = PADDLE_Y - BALL_R - 0.5;
        combo = 0;
        ArkAudio.SFX.paddle();
        if (tNow < fx.stickyUntil) {
          b.stuck = true;
          b.offset = clamp(b.x - paddle.x, -paddle.w / 2 + 6, paddle.w / 2 - 6);
          ArkAudio.SFX.catch();
        }
      }

      // enforce minimum vertical component
      const sp2 = Math.hypot(b.vx, b.vy) || 1;
      if (Math.abs(b.vy) < sp2 * 0.18) {
        b.vy = (b.vy >= 0 ? 1 : -1) * sp2 * 0.18;
        const m = Math.hypot(b.vx, b.vy);
        b.vx = (b.vx / m) * sp2;
        b.vy = (b.vy / m) * sp2;
      }
    }

    // trail
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 10) b.trail.shift();
  }

  function loseLife() {
    lives--;
    shake = Math.max(shake, 12);
    flash = Math.max(flash, 0.4);
    ArkAudio.SFX.lifeLost();
    fx.expandUntil = 0; fx.laserUntil = 0; fx.slowUntil = 0; fx.stickyUntil = 0;
    capsules = [];
    lasers = [];
    orbs = [];
    combo = 0;
    if (lives <= 0) {
      gameOver();
    } else {
      resetBallOnPaddle();
    }
  }

  // ---------------------------------------------------------------- update
  function update(dt) {
    tNow += dt;

    // starfield always moves
    for (const st of stars) {
      st.y += st.v * dt;
      st.tw += dt * 3;
      if (st.y > H) { st.y = -2; st.x = Math.random() * W; }
    }

    // particles / texts / shake / flash decay in every state
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const ft of floatTexts) { ft.y -= 34 * dt; ft.life -= dt; }
    floatTexts = floatTexts.filter((ft) => ft.life > 0);
    shake = Math.max(0, shake - 40 * dt);
    flash = Math.max(0, flash - 1.6 * dt);

    if (state === 'levelclear') {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        levelIndex++;
        loadLevel();
        state = 'playing';
      }
      return;
    }
    if (state === 'bossdown') {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        loop++;
        levelIndex = 0;
        loadLevel();
        ArkAudio.startMusic();
        state = 'playing';
      }
      return;
    }
    if (state !== 'playing') return;

    // paddle movement (keyboard)
    let dir = 0;
    if (keys.ArrowLeft || keys.KeyA) dir -= 1;
    if (keys.ArrowRight || keys.KeyD) dir += 1;
    if (dir !== 0) paddle.x += dir * PADDLE_KEY_SPEED * dt;

    // paddle width easing
    paddle.targetW = tNow < fx.expandUntil ? PADDLE_W_EXPANDED : PADDLE_W_BASE;
    paddle.w = lerp(paddle.w, paddle.targetW, 1 - Math.pow(0.001, dt));
    paddle.x = clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);

    // slow expiry renormalization
    if (tNow >= fx.slowUntil && balls.some((b) => !b.stuck)) {
      const sp = baseSpeed();
      for (const b of balls) {
        if (b.stuck) continue;
        const m = Math.hypot(b.vx, b.vy) || 1;
        b.vx = (b.vx / m) * sp;
        b.vy = (b.vy / m) * sp;
      }
    }

    // balls
    for (const b of balls) updateBall(b, dt);
    const before = balls.length;
    balls = balls.filter((b) => b.y < H + BALL_R * 2);
    if (balls.length === 0 && before > 0) {
      loseLife();
      if (state !== 'playing') return;
    }

    // capsules
    for (const c of capsules) {
      c.y += c.vy * dt;
      if (circleRect(c.x, c.y, 10, paddle.x - paddle.w / 2, PADDLE_Y, paddle.w, PADDLE_H)) {
        c.dead = true;
        applyPowerup(c.ch);
      }
    }
    capsules = capsules.filter((c) => !c.dead && c.y < H + 20);

    // lasers
    if (tNow < fx.laserUntil) {
      laserTimer -= dt;
      if (laserTimer <= 0) {
        laserTimer = LASER_COOLDOWN;
        lasers.push({ x: paddle.x - paddle.w / 2 + 4, y: PADDLE_Y - 6 });
        lasers.push({ x: paddle.x + paddle.w / 2 - 4, y: PADDLE_Y - 6 });
        ArkAudio.SFX.laser();
      }
    }
    for (const l of lasers) {
      l.y -= LASER_SPEED * dt;
      if (l.y < HUD_H) { l.dead = true; continue; }
      for (const br of bricks) {
        if (!br.alive) continue;
        if (circleRect(l.x, l.y, 3, br.x, br.y, br.w, br.h)) {
          l.dead = true;
          damageBrick(br);
          break;
        }
      }
      if (l.dead) continue;
      for (const rd of raiders) {
        if (!rd.alive) continue;
        const dx = l.x - rd.x, dy = l.y - rd.y;
        if (dx * dx + dy * dy <= (rd.r + 3) * (rd.r + 3)) {
          l.dead = true;
          killRaider(rd, false);
          break;
        }
      }
      if (l.dead) continue;
      for (const o of orbs) {
        if (!o.alive) continue;
        const dx = l.x - o.x, dy = l.y - o.y;
        if (dx * dx + dy * dy <= (ORB_R + 3) * (ORB_R + 3)) {
          o.alive = false;
          l.dead = true;
          addScore(200, o.x, o.y, '#ff3355');
          burst(o.x, o.y, '#ff3355', 8);
          break;
        }
      }
    }
    lasers = lasers.filter((l) => !l.dead);

    // raiders
    raiderTimer -= dt;
    if (raiderTimer <= 0 && levelIndex < LEVELS.length && raiders.length < 2) {
      raiderTimer = rand(12, 20);
      spawnRaider();
    }
    for (const rd of raiders) {
      rd.x += rd.vx * dt;
      rd.angle += rd.spin * dt;
      if (rd.x < -40 || rd.x > W + 40) rd.alive = false;
    }
    raiders = raiders.filter((rd) => rd.alive);

    // boss
    if (boss) {
      boss.swayT += dt;
      const sway = Math.sin(boss.swayT * 0.8) * 50;
      for (const b of bricks) {
        if (b.sway && b.alive) b.x = b.baseX + sway;
      }
      boss.shotTimer -= dt;
      if (boss.shotTimer <= 0) {
        const alive = bricks.filter((b) => b.isCore && b.alive);
        if (alive.length) {
          const src = alive[Math.floor(Math.random() * alive.length)];
          orbs.push({ x: src.x + src.w / 2, y: src.y + src.h, alive: true });
          ArkAudio.SFX.bossShot();
        }
        boss.shotTimer = rand(1.6, 2.6) * Math.max(0.5, 1 - loop * 0.15);
      }
      for (const o of orbs) {
        o.y += ORB_SPEED * dt;
        if (o.y > H + ORB_R) { o.alive = false; continue; }
        if (circleRect(o.x, o.y, ORB_R, paddle.x - paddle.w / 2, PADDLE_Y, paddle.w, PADDLE_H)) {
          o.alive = false;
          burst(o.x, o.y, '#ff3355', 12, 200);
          loseLife();
          if (state !== 'playing') return;
        }
      }
      orbs = orbs.filter((o) => o.alive);

      // boss defeated?
      if (!bricks.some((b) => b.isCore && b.alive)) {
        state = 'bossdown';
        stateTimer = 4.5;
        shake = 18;
        flash = 0.7;
        ArkAudio.stopMusic();
        ArkAudio.SFX.victory();
        for (let i = 0; i < 5; i++) {
          burst(rand(60, W - 60), rand(100, 400), ['#ff3355', '#ffcc00', '#00eeff', '#cc66ff'][i % 4], 18, 260);
        }
        return;
      }
    }

    // level cleared?
    if (levelIndex < LEVELS.length && !destructiblesLeft()) {
      levelBonus = 500 + 250 * (levelIndex + 1);
      score += levelBonus;
      state = 'levelclear';
      stateTimer = 2.2;
      ArkAudio.SFX.levelClear();
      flash = Math.max(flash, 0.25);
    }

    // brick flash decay
    for (const b of bricks) if (b.flash > 0) b.flash -= dt;
  }

  // ---------------------------------------------------------------- render
  const FONT = '"Press Start 2P", monospace';

  // Baked sprites: shadowBlur/gradient glows are expensive on mobile Safari,
  // so glow effects are rendered once into offscreen canvases and blitted.
  const SPRITE_SS = 2; // supersample factor
  function makeSprite(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * SPRITE_SS);
    c.height = Math.ceil(h * SPRITE_SS);
    const g = c.getContext('2d');
    g.scale(SPRITE_SS, SPRITE_SS);
    draw(g);
    return c;
  }

  let ballSprite = null, orbSprite = null;
  const brickSprites = {};
  function buildSprites() {
    const pad = 10;
    const glowBall = (g, r, blur, c0, c1) => {
      g.shadowColor = c1; g.shadowBlur = blur;
      const gr = g.createRadialGradient(r + pad - 2, r + pad - 2, 1, r + pad, r + pad, r);
      gr.addColorStop(0, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.beginPath(); g.arc(r + pad, r + pad, r, 0, Math.PI * 2); g.fill();
    };
    ballSprite = makeSprite(BALL_R * 2 + pad * 2, BALL_R * 2 + pad * 2,
      (g) => glowBall(g, BALL_R, 12, '#ffffff', '#9adfff'));
    orbSprite = makeSprite(ORB_R * 2 + pad * 2, ORB_R * 2 + pad * 2,
      (g) => glowBall(g, ORB_R, 14, '#ffd0d8', '#ff3355'));
    const bw = BRICK_W - 2, bh = BRICK_H - 2;
    for (const ch of Object.keys(BRICK_COLORS)) {
      brickSprites[ch] = makeSprite(bw, bh, (g) => {
        g.globalAlpha = ch === 'X' ? 0.9 : 1;
        g.fillStyle = BRICK_COLORS[ch];
        g.fillRect(0, 0, bw, bh);
        g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; g.fillRect(0, 0, bw, 3);
        g.globalAlpha = 0.25; g.fillStyle = '#000000'; g.fillRect(0, bh - 3, bw, 3);
        g.globalAlpha = 1;
        if (ch === 'X') {
          g.fillStyle = '#39404d';
          g.fillRect(3, 6, 3, 3); g.fillRect(bw - 6, 6, 3, 3);
        }
      });
    }
  }

  function drawText(text, x, y, size, color, align = 'left', glow = 0) {
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (glow > 0 && !lowFx) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
  }

  // Cached gradients + precomputed alpha strings: zero per-frame allocation,
  // which keeps Safari's GC from causing periodic stutter.
  let bgGrad = null, paddleGrad = null;
  const STAR_ALPHAS = [];
  for (let i = 0; i <= 15; i++) STAR_ALPHAS.push(`rgba(200,225,255,${(0.35 + 0.65 * (i / 15)).toFixed(2)})`);
  const TRAIL_ALPHAS = [];
  for (let i = 0; i < 10; i++) TRAIL_ALPHAS.push(`rgba(0,238,255,${((i / 10) * 0.35).toFixed(2)})`);

  function drawBackground() {
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#0d0d24');
      bgGrad.addColorStop(0.6, '#0a0a1a');
      bgGrad.addColorStop(1, '#12081f');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    for (const st of stars) {
      ctx.fillStyle = STAR_ALPHAS[Math.round(Math.abs(Math.sin(st.tw)) * 15)];
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }
  }

  function drawBrick(b) {
    const spr = brickSprites[b.ch];
    if (spr) {
      ctx.drawImage(spr, b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    } else {
      ctx.fillStyle = BRICK_COLORS[b.ch] || '#fff';
      ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    }
    if (b.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b.flash * 5).toFixed(2)})`;
      ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    }
    // boss core HP pips
    if (b.isCore) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      for (let i = 0; i < b.maxHP; i++) {
        const px = b.x + 6 + i * ((b.w - 12) / Math.max(1, b.maxHP - 1 || 1)) - 1;
        ctx.fillRect(px - 1.5, b.y + b.h / 2 - 1.5, 3, 3);
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < b.hp; i++) {
        const px = b.x + 6 + i * ((b.w - 12) / Math.max(1, b.maxHP - 1 || 1)) - 1;
        ctx.fillRect(px - 1.5, b.y + b.h / 2 - 1.5, 3, 3);
      }
    }
    ctx.restore();
  }

  function drawPaddle() {
    const x = paddle.x - paddle.w / 2;
    const y = PADDLE_Y;
    ctx.save();
    if (!paddleGrad) {
      paddleGrad = ctx.createLinearGradient(0, y, 0, y + PADDLE_H);
      paddleGrad.addColorStop(0, '#aefcff');
      paddleGrad.addColorStop(0.45, '#00eeff');
      paddleGrad.addColorStop(1, '#0077aa');
    }
    ctx.shadowColor = '#00eeff';
    ctx.shadowBlur = lowFx ? 0 : 14;
    ctx.fillStyle = paddleGrad;
    roundRect(x, y, paddle.w, PADDLE_H, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    // cockpit
    ctx.fillStyle = '#eaffff';
    roundRect(paddle.x - 8, y + 4, 16, 8, 3);
    ctx.fill();
    // laser tips
    if (tNow < fx.laserUntil) {
      ctx.fillStyle = '#ff3355';
      ctx.shadowColor = '#ff3355';
      ctx.shadowBlur = lowFx ? 0 : 10;
      ctx.fillRect(x + 1, y - 5, 6, 6);
      ctx.fillRect(x + paddle.w - 7, y - 5, 6, 6);
      ctx.shadowBlur = 0;
    }
    // catch arc
    if (tNow < fx.stickyUntil) {
      ctx.strokeStyle = 'rgba(204,102,255,0.8)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(paddle.x, y, paddle.w / 2 + 6, Math.PI, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBall(b) {
    // trail
    if (!lowFx) {
      for (let i = 0; i < b.trail.length; i++) {
        const t = b.trail[i];
        ctx.fillStyle = TRAIL_ALPHAS[Math.min(9, i)];
        ctx.beginPath();
        ctx.arc(t.x, t.y, BALL_R * (0.4 + 0.6 * (i / 10)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (ballSprite) {
      const s = BALL_R * 2 + 20;
      ctx.drawImage(ballSprite, b.x - BALL_R - 10, b.y - BALL_R - 10, s, s);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCapsule(c) {
    const info = POWERUP_INFO[c.ch];
    ctx.save();
    ctx.shadowColor = info.color;
    ctx.shadowBlur = lowFx ? 0 : 10;
    ctx.fillStyle = info.color;
    roundRect(c.x - 13, c.y - 8, 26, 16, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0a0a1a';
    ctx.font = `9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.ch, c.x, c.y + 1);
    ctx.restore();
  }

  function drawRaider(rd) {
    ctx.save();
    ctx.translate(rd.x, rd.y);
    ctx.rotate(rd.angle);
    ctx.strokeStyle = '#ff9933';
    ctx.shadowColor = '#ff9933';
    ctx.shadowBlur = lowFx ? 0 : 12;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const n = rd.shape === 'tri' ? 3 : rd.shape === 'dia' ? 4 : 6;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * rd.r, py = Math.sin(a) * rd.r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,153,51,0.25)';
    ctx.fill();
    ctx.restore();
  }

  function drawOrb(o) {
    if (orbSprite) {
      const s = ORB_R * 2 + 20;
      ctx.drawImage(orbSprite, o.x - ORB_R - 10, o.y - ORB_R - 10, s, s);
    } else {
      ctx.fillStyle = '#ff3355';
      ctx.beginPath();
      ctx.arc(o.x, o.y, ORB_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHUD() {
    ctx.fillStyle = 'rgba(5,5,20,0.75)';
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.fillStyle = 'rgba(0,238,255,0.35)';
    ctx.fillRect(0, HUD_H - 1, W, 1);
    drawText(`SCORE ${score}`, 10, HUD_H / 2, 10, '#ffffff');
    drawText(`HI ${hiscore}`, W / 2, HUD_H / 2, 10, '#ffcc00', 'center');
    drawText(`LV ${levelIndex === LEVELS.length ? '⚠' : levelIndex + 1}`, W - 124, HUD_H / 2, 10, '#00eeff', 'center');

    // lives as mini vaus icons
    for (let i = 0; i < lives; i++) {
      const lx = 12 + i * 22, ly = H - 16;
      ctx.fillStyle = '#00eeff';
      roundRect(lx, ly, 16, 5, 2.5);
      ctx.fill();
    }

    // active powerup chips
    const chips = [];
    if (tNow < fx.expandUntil) chips.push(['E', fx.expandUntil]);
    if (tNow < fx.laserUntil) chips.push(['L', fx.laserUntil]);
    if (tNow < fx.slowUntil) chips.push(['S', fx.slowUntil]);
    if (tNow < fx.stickyUntil) chips.push(['C', fx.stickyUntil]);
    let cx = W - 10;
    for (let i = chips.length - 1; i >= 0; i--) {
      const [ch, until] = chips[i];
      const info = POWERUP_INFO[ch];
      const dur = POWERUP_DURATION[ch];
      const remain = clamp((until - tNow) / dur, 0, 1);
      cx -= 30;
      ctx.fillStyle = 'rgba(5,5,20,0.8)';
      roundRect(cx, HUD_H + 6, 26, 20, 5);
      ctx.fill();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 1.5;
      roundRect(cx, HUD_H + 6, 26, 20, 5);
      ctx.stroke();
      drawText(ch, cx + 13, HUD_H + 14, 9, info.color, 'center');
      ctx.fillStyle = info.color;
      ctx.fillRect(cx + 3, HUD_H + 22, 20 * remain, 2);
    }
  }

  function drawBanner() {
    if (!banner || tNow > banner.until) return;
    const a = clamp((banner.until - tNow) / 0.4, 0, 1);
    ctx.globalAlpha = a;
    const pulse = 1 + 0.05 * Math.sin(tNow * 8);
    ctx.save();
    ctx.translate(W / 2, H / 2 - 40);
    ctx.scale(pulse, pulse);
    drawText(banner.text, 0, 0, 22, '#00eeff', 'center', 18);
    drawText(banner.sub, 0, 34, 11, '#ffcc00', 'center', 10);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.save();
    if (shake > 0) {
      ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    }
    drawBackground();

    if (state === 'title') {
      // attract mode: just starfield behind DOM overlay
      ctx.restore();
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
      }
      return;
    }

    for (const b of bricks) if (b.alive) drawBrick(b);
    for (const c of capsules) drawCapsule(c);
    for (const rd of raiders) drawRaider(rd);
    for (const o of orbs) drawOrb(o);

    // lasers
    ctx.save();
    ctx.shadowColor = '#ff3355';
    ctx.shadowBlur = lowFx ? 0 : 8;
    ctx.fillStyle = '#ff6680';
    for (const l of lasers) ctx.fillRect(l.x - 1.5, l.y - 10, 3, 12);
    ctx.restore();

    for (const b of balls) drawBall(b);
    drawPaddle();

    // particles
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / 0.5, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // floating texts
    for (const ft of floatTexts) {
      ctx.globalAlpha = clamp(ft.life, 0, 1);
      drawText(ft.text, ft.x, ft.y, 8, ft.color, 'center', 6);
    }
    ctx.globalAlpha = 1;

    // combo indicator
    if (combo >= 3 && state === 'playing') {
      drawText(`COMBO x${Math.min(combo, 8)}`, W / 2, HUD_H + 44, 10, '#ffcc00', 'center', 8);
    }

    drawHUD();
    drawBanner();

    if (state === 'levelclear') {
      ctx.fillStyle = 'rgba(4,4,16,0.55)';
      ctx.fillRect(0, 0, W, H);
      drawText('LEVEL CLEAR!', W / 2, H / 2 - 30, 20, '#33ff99', 'center', 20);
      drawText(`BONUS +${levelBonus}`, W / 2, H / 2 + 10, 12, '#ffcc00', 'center', 10);
    }

    if (state === 'bossdown') {
      ctx.fillStyle = 'rgba(4,4,16,0.7)';
      ctx.fillRect(0, 0, W, H);
      drawText('DÖOH DEFEATED', W / 2, H / 2 - 60, 18, '#ff3355', 'center', 22);
      drawText('TIME FLOWS BACKWARDS…', W / 2, H / 2 - 20, 10, '#00eeff', 'center', 12);
      drawText('THE VAUS RETURNS TO THE', W / 2, H / 2 + 10, 9, '#9fb8d8', 'center');
      drawText('STARSHIP ARKANOID', W / 2, H / 2 + 28, 9, '#9fb8d8', 'center');
      drawText('BUT THE JOURNEY HAS ONLY', W / 2, H / 2 + 56, 8, '#ffcc00', 'center');
      drawText('JUST BEGUN — LOOP ' + (loop + 2), W / 2, H / 2 + 72, 8, '#ffcc00', 'center');
    }

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(flash * 0.8).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- loop
  let lastT = performance.now();
  let frameEma = 1 / 60; // EMA of raw frame time (s), for adaptive quality
  let lowFx = false;
  let cursorHidden = false;
  function frame(now) {
    const raw = (now - lastT) / 1000;
    // clamp generously: slow devices must run at real-time speed, not slow-mo
    const dt = Math.min(raw, 0.1);
    lastT = now;
    if (raw > 0 && raw < 0.5) frameEma += (raw - frameEma) * 0.08;
    // hysteresis so quality doesn't flicker around the threshold
    if (frameEma > 0.026) lowFx = true;
    else if (frameEma < 0.020) lowFx = false;
    if (state !== 'paused') update(dt);
    render();
    // hide the mouse cursor while the ball is in play; menus and overlays
    // keep it visible so buttons stay clickable
    const hideCursor = state === 'playing' || state === 'levelclear' || state === 'bossdown';
    if (hideCursor !== cursorHidden) {
      cursorHidden = hideCursor;
      canvas.classList.toggle('hide-cursor', hideCursor);
    }
    requestAnimationFrame(frame);
  }

  // boot
  buildSprites();
  $('title-hiscore').textContent = hiscore;
  showOverlay('title');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  requestAnimationFrame(frame);

  // debug/test hook — read-only getters plus a few helpers for the smoke test
  window.__ark = {
    state: () => state,
    level: () => levelIndex,
    loop: () => loop,
    score: () => score,
    lives: () => lives,
    ballX: () => (balls.length ? balls[0].x : paddle.x),
    ballsStuck: () => balls.filter((b) => b.stuck).length,
    ballSpeed: () => (balls.length ? Math.hypot(balls[0].vx, balls[0].vy) : 0),
    _power: (ch) => applyPowerup(ch),
    paddleX: () => paddle.x,
    brickCount: () => bricks.filter((b) => b.alive).length,
    _clearDestructibles() {
      for (const b of bricks) if (b.alive && b.ch !== 'X') destroyBrick(b, false);
    },
    _jumpToBoss() { levelIndex = LEVELS.length; loadLevel(); },
    _killAllCores() { for (const b of bricks) if (b.isCore) b.alive = false; },
  };

  // ---------------------------------------------------------------- attract mode
  // Sequential screens: title (own overlay) → scores → rules → demo, looping.
  // During the 'demo' screen the paddle perfectly tracks the ball, stuck balls
  // auto-launch, and a silent restart replaces game over (no SFX, no hiscore
  // write, no overlay, no HighScores.check).
  let offAttract = null;
  let attractLive = false;
  let demoLaunchT = 0;

  function demoReset() {
    score = 0;
    lives = 3;
    loop = 0;
    levelIndex = 0;
    loadLevel();
    state = 'playing';
  }

  function demoAI(dt) {
    if (state !== 'playing') { demoLaunchT = 0; return; }
    // launch stuck balls after a short beat (looks intentional, not robotic)
    let stuck = 0;
    for (const b of balls) if (b.stuck) stuck++;
    if (stuck > 0) {
      demoLaunchT += dt;
      if (demoLaunchT > 0.7) { launchBalls(); demoLaunchT = 0; }
    } else {
      demoLaunchT = 0;
    }
    // perfect paddle tracking: follow the lowest ball
    if (balls.length) {
      let target = balls[0].x;
      let lowest = -1;
      for (const b of balls) { if (b.y > lowest) { lowest = b.y; target = b.x; } }
      paddle.x = clamp(target, paddle.w / 2, W - paddle.w / 2);
    }
  }

  const origUpdate = update;
  update = function (dt) {
    if (demoActive) {
      try { demoAI(dt); } catch (err) { /* demo must never break the page */ }
    }
    return origUpdate(dt);
  };

  const origGameOver = gameOver;
  gameOver = function () {
    if (demoActive) { demoReset(); return; }
    origGameOver();
  };

  // Start a fresh demo game. The demo only runs while the 'demo' screen is up.
  function demoStart() {
    if (demoActive) return;
    demoActive = true;
    demoReset();
    hideOverlays(); // the component hides its own screens for 'demo'
  }

  // Stop the demo and return to the title state (starfield + own title overlay).
  function demoStop() {
    demoActive = false;
    state = 'title'; // starfield-only render branch; demo entities freeze but are never drawn
    showOverlay('title');
  }

  function onAttractScreen(name) {
    if (name === 'demo') demoStart();
    else if (name === 'title') demoStop();
    else hideOverlays(); // scores/rules: hosted screen covers the stage — hide own overlays
  }

  function startAttract() {
    if (attractLive || !window.HighScores) return;
    attractLive = true;
    HighScores.attract('ark', {
      rules: [
        '← → / A D move · SPACE or CLICK launch',
        'MOUSE moves the paddle · TOUCH: drag to move, tap to launch',
        'Smash the crystal grid. Catch the capsules.',
        "Don't let the ball fall — you have 3 lives",
      ],
      tagline: 'A Neon Brick Breaker Tribute',
      prompt: 'INSERT COIN',
      ownTitle: true, // ark has its own title overlay — the game draws it
      host: '#stage', // attract screens draw inside the game stage, not the viewport
      onScreen: onAttractScreen,
    });
    offAttract = HighScores.onFirstInput(endAttract);
  }

  function endAttract() {
    if (!attractLive) return;
    attractLive = false;
    HighScores.attractStop();
    if (offAttract) { offAttract(); offAttract = null; }
    demoStop(); // back to the title state — the INSERT COIN button takes it from here
  }

  startAttract();
})();