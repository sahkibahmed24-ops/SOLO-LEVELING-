(() => {
  'use strict';

  const CFG = window.GAME_CONFIG || {
    virtualWidth: 640,
    virtualHeight: 360, // Exact 16:9
    gravity: 1200,
    groundY: 292,
    saveKey: 'shadow_king_save_v1',
    colors: {
      skyTop: '#070414',
      skyMid: '#180c3a',
      skyBottom: '#2b1358',
      moon: '#f3e8ff',
      groundTop: '#2a1a4f',
      groundBody: '#100921'
    }
  };

  CFG.virtualWidth = 640;
  CFG.virtualHeight = 360;
  CFG.groundY = 292;

  const frame = document.getElementById('game-frame');
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const mainMenu = document.getElementById('mainMenu');
  const pauseMenu = document.getElementById('pauseMenu');
  const settingsMenu = document.getElementById('settingsMenu');
  const creditsMenu = document.getElementById('creditsMenu');
  const hud = document.getElementById('hud');
  const touchControls = document.getElementById('touchControls');
  const debugBadge = document.getElementById('debugBadge');
  const btnContinue = document.getElementById('btnContinue');

  const state = {
    mode: 'menu',
    lastTime: 0,
    fps: 60,
    fpsTimer: 0,
    frameCount: 0,
    time: 0,
    joystickSensitivity: 1.1,
    showTouch: true,
    cameraX: 0,
    slashTimer: 0,
    slashHeavy: false,
    dashTimer: 0
  };

  const input = {
    moveX: 0,
    jump: false,
    attack: false,
    heavy: false,
    dash: false,
    skill1: false,
    skill2: false,
    skill3: false,
    keys: {}
  };

  const hero = {
    x: 160,
    y: CFG.groundY - 46,
    vx: 0,
    vy: 0,
    w: 24,
    h: 46,
    facing: 1,
    grounded: true
  };

  const particles = Array.from({ length: 32 }, () => ({
    x: Math.random() * CFG.virtualWidth,
    y: Math.random() * CFG.groundY,
    r: 1 + Math.random() * 2,
    speed: 10 + Math.random() * 18,
    alpha: 0.25 + Math.random() * 0.55
  }));

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = frame.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function checkSaveData() {
    try {
      btnContinue.disabled = !localStorage.getItem(CFG.saveKey);
    } catch {
      btnContinue.disabled = true;
    }
  }

  function showScreen(mode) {
    state.mode = mode;
    mainMenu.classList.toggle('hidden', mode !== 'menu');
    pauseMenu.classList.toggle('hidden', mode !== 'paused');
    hud.classList.toggle('hidden', mode === 'menu');
    touchControls.classList.toggle('hidden', mode !== 'playing' || !state.showTouch);
  }

  document.getElementById('btnNewGame').addEventListener('click', () => showScreen('playing'));
  btnContinue.addEventListener('click', () => showScreen('playing'));
  document.getElementById('btnPause').addEventListener('click', () => state.mode === 'playing' && showScreen('paused'));
  document.getElementById('btnResume').addEventListener('click', () => showScreen('playing'));
  document.getElementById('btnReturnMenu').addEventListener('click', () => showScreen('menu'));

  document.getElementById('btnSettings').addEventListener('click', () => settingsMenu.classList.remove('hidden'));
  document.getElementById('btnCloseSettings').addEventListener('click', () => settingsMenu.classList.add('hidden'));
  document.getElementById('btnCredits').addEventListener('click', () => creditsMenu.classList.remove('hidden'));
  document.getElementById('btnCloseCredits').addEventListener('click', () => creditsMenu.classList.add('hidden'));

  document.getElementById('joystickSens').addEventListener('input', (e) => {
    state.joystickSensitivity = parseFloat(e.target.value);
  });
  document.getElementById('showTouch').addEventListener('change', (e) => {
    state.showTouch = e.target.checked;
    if (state.mode === 'playing') {
      touchControls.classList.toggle('hidden', !state.showTouch);
    }
  });

  window.addEventListener('keydown', (e) => {
    input.keys[e.code] = true;
    if (e.code === 'Escape' && state.mode !== 'menu') {
      showScreen(state.mode === 'playing' ? 'paused' : 'playing');
    }
    if (e.code === 'Space') input.jump = true;
    if (e.code === 'KeyJ') triggerAttack(false);
    if (e.code === 'KeyK') triggerAttack(true);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') triggerDash();
  });

  window.addEventListener('keyup', (e) => {
    input.keys[e.code] = false;
    if (e.code === 'Space') input.jump = false;
  });

  // Joystick
  const joyZone = document.getElementById('joystickZone');
  const joyKnob = document.getElementById('joystickKnob');
  let joyTouchId = null;
  let joyOrigin = { x: 0, y: 0 };

  joyZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    const rect = joyZone.getBoundingClientRect();
    joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(t.clientX, t.clientY, rect.width * 0.35);
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (joyTouchId === null) return;
    const maxR = joyZone.getBoundingClientRect().width * 0.35;
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        updateJoystick(t.clientX, t.clientY, maxR);
        break;
      }
    }
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null;
        joyKnob.style.transform = 'translate(0px, 0px)';
        input.moveX = 0;
        break;
      }
    }
  });

  function updateJoystick(cx, cy, maxR) {
    let dx = (cx - joyOrigin.x) * state.joystickSensitivity;
    let dy = (cy - joyOrigin.y) * state.joystickSensitivity;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / maxR;
  }

  function triggerAttack(heavy) {
    state.slashTimer = heavy ? 0.24 : 0.16;
    state.slashHeavy = heavy;
  }

  function triggerDash() {
    if (state.dashTimer <= 0) {
      state.dashTimer = 0.18;
      hero.x += hero.facing * 42;
    }
  }

  document.querySelectorAll('.touch-btn').forEach((btn) => {
    const action = btn.dataset.action;
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      btn.classList.add('active');
      if (action === 'jump') input.jump = true;
      if (action === 'attack') triggerAttack(false);
      if (action === 'heavy') triggerAttack(true);
      if (action === 'dash') triggerDash();
      if (action === 'skill1' || action === 'skill2' || action === 'skill3') triggerAttack(true);
    }, { passive: false });

    btn.addEventListener('touchend', (e) => {
      e.preventDefault();
      btn.classList.remove('active');
      if (action === 'jump') input.jump = false;
    }, { passive: false });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'playing') showScreen('paused');
  });

  function update(dt) {
    state.time += dt;
    if (state.slashTimer > 0) state.slashTimer = Math.max(0, state.slashTimer - dt);
    if (state.dashTimer > 0) state.dashTimer = Math.max(0, state.dashTimer - dt);

    let mx = input.moveX;
    if (input.keys['KeyA'] || input.keys['ArrowLeft']) mx = -1;
    if (input.keys['KeyD'] || input.keys['ArrowRight']) mx = 1;

    const speed = state.dashTimer > 0 ? 340 : 190;
    hero.vx = mx * speed;
    if (Math.abs(mx) > 0.12) hero.facing = mx > 0 ? 1 : -1;

    if (input.jump && hero.grounded) {
      hero.vy = -430;
      hero.grounded = false;
    }

    hero.vy += CFG.gravity * dt;
    hero.x += hero.vx * dt;
    hero.y += hero.vy * dt;

    if (hero.y >= CFG.groundY - hero.h) {
      hero.y = CFG.groundY - hero.h;
      hero.vy = 0;
      hero.grounded = true;
    }

    hero.x = Math.max(24, Math.min(CFG.virtualWidth - 48, hero.x));

    for (const p of particles) {
      p.y -= p.speed * dt;
      if (p.y < -4) {
        p.y = CFG.groundY;
        p.x = Math.random() * CFG.virtualWidth;
      }
    }
  }

  function render() {
    const rect = frame.getBoundingClientRect();
    const scaleX = rect.width / CFG.virtualWidth;
    const scaleY = rect.height / CFG.virtualHeight;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    const grad = ctx.createLinearGradient(0, 0, 0, CFG.groundY);
    grad.addColorStop(0, CFG.colors.skyTop);
    grad.addColorStop(0.55, CFG.colors.skyMid);
    grad.addColorStop(1, CFG.colors.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CFG.virtualWidth, CFG.groundY);

    // Moon
    ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
    ctx.beginPath();
    ctx.arc(520, 72, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CFG.colors.moon;
    ctx.beginPath();
    ctx.arc(520, 72, 20, 0, Math.PI * 2);
    ctx.fill();

    // Castle Silhouettes
    ctx.fillStyle = '#130a2b';
    ctx.fillRect(90, 170, 95, 122);
    ctx.fillRect(112, 130, 22, 40);
    ctx.fillRect(390, 185, 150, 107);
    ctx.fillRect(435, 140, 28, 45);

    // Particles
    for (const p of particles) {
      ctx.fillStyle = `rgba(192, 132, 252, ${p.alpha})`;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(p.r), Math.ceil(p.r));
    }

    // Ground
    ctx.fillStyle = CFG.colors.groundBody;
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, CFG.virtualHeight - CFG.groundY);
    ctx.fillStyle = CFG.colors.groundTop;
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, 8);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, 2);

    // Hero (Sung Jin-Woo 16:9 Pixel Silhouette)
    const x = Math.floor(hero.x);
    const y = Math.floor(hero.y);
    const bob = hero.grounded && Math.abs(hero.vx) > 5 ? Math.sin(state.time * 16) * 2 : 0;

    ctx.fillStyle = 'rgba(124, 58, 237, 0.35)';
    ctx.fillRect(x - 4, y - 4, hero.w + 8, hero.h + 6);

    ctx.fillStyle = '#0d081c';
    ctx.fillRect(x + 2, y + 14 + bob, 20, 22);
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(x + 2, y + 14 + bob, 2, 22);
    ctx.fillRect(x + 20, y + 14 + bob, 2, 22);

    ctx.fillStyle = '#1d1338';
    ctx.fillRect(x + 4, y + 36, 6, 10);
    ctx.fillRect(x + 14, y + 36, 6, 10);

    ctx.fillStyle = '#f5d0b5';
    ctx.fillRect(x + 6, y + 5 + bob, 12, 9);
    ctx.fillStyle = '#090612';
    ctx.fillRect(x + 4, y + bob, 16, 6);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(hero.facing > 0 ? x + 13 : x + 8, y + 8 + bob, 3, 2);

    if (state.slashTimer > 0) {
      ctx.fillStyle = state.slashHeavy ? 'rgba(168, 85, 247, 0.88)' : 'rgba(56, 189, 248, 0.88)';
      const sx = hero.facing > 0 ? x + hero.w : x - 34;
      ctx.fillRect(sx, y + 10, 34, state.slashHeavy ? 22 : 12);
    }

    ctx.restore();
  }

  function loop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
    state.lastTime = timestamp;

    state.frameCount++;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 0.5) {
      state.fps = Math.round(state.frameCount / state.fpsTimer);
      debugBadge.textContent = `16:9 • FPS: ${state.fps}`;
      state.frameCount = 0;
      state.fpsTimer = 0;
    }

    if (state.mode === 'playing') update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 150));
  resizeCanvas();
  checkSaveData();
  requestAnimationFrame(loop);
})();
