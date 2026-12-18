(() => {
  'use strict';

  const CFG = window.GAME_CONFIG;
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
    joystickSensitivity: 1.0,
    showTouch: true,
    cameraX: 0
  };

  const input = {
    moveX: 0,
    moveY: 0,
    jump: false,
    attack: false,
    heavy: false,
    dash: false,
    skill1: false,
    skill2: false,
    skill3: false,
    keys: {}
  };

  const previewHero = {
    x: 200,
    y: CFG.groundY - 40,
    vx: 0,
    vy: 0,
    w: 22,
    h: 40,
    facing: 1,
    grounded: true
  };

  const particles = Array.from({ length: 28 }, () => ({
    x: Math.random() * CFG.virtualWidth,
    y: Math.random() * CFG.groundY,
    r: 1 + Math.random() * 2,
    speed: 8 + Math.random() * 18,
    alpha: 0.25 + Math.random() * 0.55
  }));

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function checkSaveData() {
    try {
      const saved = localStorage.getItem(CFG.saveKey);
      btnContinue.disabled = !saved;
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
  document.getElementById('btnPause').addEventListener('click', () => {
    if (state.mode === 'playing') showScreen('paused');
  });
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
    const code = e.code;
    input.keys[code] = true;
    if (code === 'Escape' && state.mode !== 'menu') {
      showScreen(state.mode === 'playing' ? 'paused' : 'playing');
    }
    if (code === 'Space') input.jump = true;
    if (code === 'KeyJ') input.attack = true;
    if (code === 'KeyK') input.heavy = true;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.dash = true;
    if (code === 'KeyQ') input.skill1 = true;
    if (code === 'KeyE') input.skill2 = true;
    if (code === 'KeyR') input.skill3 = true;
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;
    input.keys[code] = false;
    if (code === 'Space') input.jump = false;
    if (code === 'KeyJ') input.attack = false;
    if (code === 'KeyK') input.heavy = false;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.dash = false;
    if (code === 'KeyQ') input.skill1 = false;
    if (code === 'KeyE') input.skill2 = false;
    if (code === 'KeyR') input.skill3 = false;
  });

  const joyZone = document.getElementById('joystickZone');
  const joyKnob = document.getElementById('joystickKnob');
  let joyTouchId = null;
  let joyOrigin = { x: 0, y: 0 };
  const joyMaxRadius = 38;

  joyZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    const rect = joyZone.getBoundingClientRect();
    joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(t.clientX, t.clientY);
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (joyTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        updateJoystick(t.clientX, t.clientY);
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
        input.moveY = 0;
        break;
      }
    }
  });

  function updateJoystick(clientX, clientY) {
    let dx = (clientX - joyOrigin.x) * state.joystickSensitivity;
    let dy = (clientY - joyOrigin.y) * state.joystickSensitivity;
    const dist = Math.hypot(dx, dy);
    if (dist > joyMaxRadius) {
      dx = (dx / dist) * joyMaxRadius;
      dy = (dy / dist) * joyMaxRadius;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / joyMaxRadius;
    input.moveY = dy / joyMaxRadius;
  }

  document.querySelectorAll('.touch-btn').forEach((btn) => {
    const action = btn.dataset.action;
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      btn.classList.add('active');
      input[action] = true;
    }, { passive: false });
    btn.addEventListener('touchend', (e) => {
      e.preventDefault();
      btn.classList.remove('active');
      input[action] = false;
    }, { passive: false });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'playing') {
      showScreen('paused');
    }
  });

  function update(dt) {
    state.time += dt;

    let mx = input.moveX;
    if (input.keys['KeyA'] || input.keys['ArrowLeft']) mx = -1;
    if (input.keys['KeyD'] || input.keys['ArrowRight']) mx = 1;

    const speed = input.dash ? 310 : 185;
    previewHero.vx = mx * speed;
    if (Math.abs(mx) > 0.1) previewHero.facing = mx > 0 ? 1 : -1;

    if (input.jump && previewHero.grounded) {
      previewHero.vy = -420;
      previewHero.grounded = false;
    }

    previewHero.vy += CFG.gravity * dt;
    previewHero.x += previewHero.vx * dt;
    previewHero.y += previewHero.vy * dt;

    if (previewHero.y >= CFG.groundY - previewHero.h) {
      previewHero.y = CFG.groundY - previewHero.h;
      previewHero.vy = 0;
      previewHero.grounded = true;
    }

    previewHero.x = Math.max(20, Math.min(CFG.virtualWidth - 40, previewHero.x));

    for (const p of particles) {
      p.y -= p.speed * dt;
      if (p.y < -4) {
        p.y = CFG.groundY;
        p.x = Math.random() * CFG.virtualWidth;
      }
    }
  }

  function render() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.max(vw / CFG.virtualWidth, vh / CFG.virtualHeight);
    const offsetX = (vw - CFG.virtualWidth * scale) / 2;
    const offsetY = (vh - CFG.virtualHeight * scale) / 2;

    ctx.fillStyle = '#070412';
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const grad = ctx.createLinearGradient(0, 0, 0, CFG.groundY);
    grad.addColorStop(0, CFG.colors.skyTop);
    grad.addColorStop(0.55, CFG.colors.skyMid);
    grad.addColorStop(1, CFG.colors.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CFG.virtualWidth, CFG.groundY);

    ctx.fillStyle = 'rgba(233, 213, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(510, 74, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CFG.colors.moon;
    ctx.beginPath();
    ctx.arc(510, 74, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#140b2d';
    ctx.fillRect(140, 150, 110, 150);
    ctx.fillRect(160, 110, 26, 40);
    ctx.fillRect(204, 120, 22, 30);
    ctx.fillRect(380, 175, 160, 125);
    ctx.fillRect(420, 130, 30, 45);

    for (const p of particles) {
      ctx.fillStyle = `rgba(168, 85, 247, ${p.alpha})`;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(p.r), Math.ceil(p.r));
    }

    ctx.fillStyle = CFG.colors.groundBody;
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, CFG.virtualHeight - CFG.groundY);
    ctx.fillStyle = CFG.colors.groundTop;
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, 8);
    ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.fillRect(0, CFG.groundY, CFG.virtualWidth, 2);

    drawPreviewHero(ctx, previewHero);
    ctx.restore();
  }

  function drawPreviewHero(c, h) {
    const x = Math.floor(h.x);
    const y = Math.floor(h.y);

    c.fillStyle = 'rgba(124, 58, 237, 0.32)';
    c.fillRect(x - 4, y - 4, h.w + 8, h.h + 6);

    c.fillStyle = '#0f0b1f';
    c.fillRect(x + 3, y + 12, 16, 20);
    c.fillStyle = '#6d28d9';
    c.fillRect(x + 3, y + 12, 2, 20);
    c.fillRect(x + 17, y + 12, 2, 20);

    c.fillStyle = '#191230';
    c.fillRect(x + 4, y + 32, 5, 8);
    c.fillRect(x + 13, y + 32, 5, 8);

    c.fillStyle = '#f5d0b5';
    c.fillRect(x + 6, y + 4, 10, 9);
    c.fillStyle = '#0b0816';
    c.fillRect(x + 4, y, 14, 6);

    c.fillStyle = '#38bdf8';
    const eyeX = h.facing > 0 ? x + 12 : x + 7;
    c.fillRect(eyeX, y + 7, 3, 2);

    if (input.attack || input.heavy) {
      c.fillStyle = input.heavy ? 'rgba(168, 85, 247, 0.85)' : 'rgba(56, 189, 248, 0.85)';
      const sx = h.facing > 0 ? x + h.w : x - 28;
      c.fillRect(sx, y + 8, 28, input.heavy ? 18 : 10);
    }
  }

  function loop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
    state.lastTime = timestamp;

    state.frameCount++;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 0.5) {
      state.fps = Math.round(state.frameCount / state.fpsTimer);
      debugBadge.textContent = `STAGE 1 • FPS: ${state.fps}`;
      state.frameCount = 0;
      state.fpsTimer = 0;
    }

    if (state.mode === 'playing') {
      update(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  checkSaveData();
  requestAnimationFrame(loop);
})();
