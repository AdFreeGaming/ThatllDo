/* That'll do! — a border collie herding puzzler. Rendering: three.js. Physics: small custom 2D herding sim. */
(function () {
  'use strict';
  const stage = document.getElementById('stage');
  if (!window.THREE) {
    stage.innerHTML = '<div class="fatal">That\'ll do! needs an internet connection the first time, to fetch three.js.</div>';
    return;
  }
  const T = THREE, TEST = !!window.TEST_MODE, LEVELS = window.LEVELS, Sfx = window.Sfx;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hash = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const $ = s => stage.querySelector(s);

  // ------------------------------------------------------------------ save
  const KEY = 'thatlldo.save.v1';
  const Save = {
    d: null,
    load() {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* no storage */ }
      this.d = Object.assign({ v: 1, unlocked: 1, current: 0, levels: {}, upgrades: {}, settings: {} }, d || {});
      this.d.settings = Object.assign({ tapMove: false, music: true, sfx: true }, this.d.settings);
    },
    store() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) { /* ignore */ } },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } this.load(); },
  };
  Save.load();

  const SPEC = {
    sheep: { r: 0.3, speed: 3.0, fearR: 3.4, flee: 15, damp: 3.6, mass: 1, emoji: '🐑', name: 'sheep' },
    pig: { r: 0.3, speed: 2.6, fearR: 2.8, flee: 13, damp: 3.2, mass: 1.6, emoji: '🐖', name: 'pig' },
    cow: { r: 0.42, speed: 1.8, fearR: 2.5, flee: 9, damp: 2.2, mass: 4, emoji: '🐄', name: 'cow' },
  };
  const UPG = {
    bark: { emoji: '📣', color: '#ff8a5c', title: 'Big Woof!', text: 'Tap WOOF to send animals scurrying from afar. Great for stubborn cows.' },
    swift: { emoji: '⚡', color: '#ffd84a', title: 'Swift Paws!', text: 'Pip runs faster now. Remember: slow near the edges!' },
    whistle: { emoji: '🎵', color: '#7ad0ff', title: 'Steady Whistle!', text: 'Tap STEADY and every animal freezes for a moment while you reposition.' },
  };
  const DOG_BASE = 4.6, DOG_SWIFT = 6.0, PANIC_SPEED = 3.7, DOG_R = 0.22;

  // ------------------------------------------------------------------ DOM
  stage.innerHTML = `
  <canvas id="c"></canvas>
  <div id="hud" class="hidden">
    <div id="top">
      <button id="btnPause" class="round" aria-label="Menu">☰</button>
      <div id="lvlName" class="patch"></div>
      <div id="counters" class="patch"></div>
    </div>
    <div id="abilities">
      <button id="btnBark" class="ability hidden">📣<span>Woof</span></button>
      <button id="btnWhistle" class="ability hidden">🎵<span>Steady</span></button>
    </div>
    <div id="camBtns">
      <button id="btnRotL" class="round" aria-label="Rotate left">↺</button>
      <button id="btnView" class="round" aria-label="Reset view">⌂</button>
      <button id="btnRotR" class="round" aria-label="Rotate right">↻</button>
    </div>
    <div id="hint" class="patch hidden"></div>
    <div id="toast" class="patch hidden"></div>
  </div>
  <div id="title" class="screen">
    <div class="logo"><span>That'll</span><span>do!</span></div>
    <div class="sub">a border collie's herding tale</div>
    <div class="col">
      <button id="btnPlay" class="big">Play</button>
      <button id="btnLevels" class="big alt">Levels</button>
      <button id="btnSettings" class="big alt2">Controls</button>
    </div>
  </div>
  <div id="levels" class="screen hidden">
    <div class="panel wide"><h2>Pick a pasture</h2><div id="lvlGrid"></div>
      <div class="row"><span id="boneTotal"></span><button class="big small back">Back</button></div></div>
  </div>
  <div id="settings" class="screen hidden">
    <div class="panel"><h2>Controls</h2>
      <label class="toggle"><input type="checkbox" id="optTap"><i></i><b>One-tap movement</b><small>Tap a spot and Pip beelines for it</small></label>
      <label class="toggle"><input type="checkbox" id="optMusic"><i></i><b>Music</b></label>
      <label class="toggle"><input type="checkbox" id="optSfx"><i></i><b>Animal noises</b></label>
      <ul class="how">
        <li><b>Drag one finger</b> — Pip follows it. The closer and faster she is, the harder animals run.</li>
        <li><b>Two fingers up / down</b> — camera lower / higher.</li>
        <li><b>Two fingers sideways or twist</b> — spin the island. <b>Pinch</b> — zoom.</li>
        <li>Mouse: right-drag to spin and tilt, wheel to zoom.</li>
      </ul>
      <div class="row"><button id="btnReset" class="big small alt2">Reset progress</button><button class="big small back">Done</button></div>
    </div>
  </div>
  <div id="pause" class="screen hidden">
    <div class="panel"><h2>Paws'd</h2><div class="col">
      <button id="btnResume" class="big">Resume</button>
      <button id="btnRestart" class="big alt">Restart level</button>
      <button id="btnPSettings" class="big alt2">Controls</button>
      <button id="btnQuit" class="big alt2">Level select</button></div></div>
  </div>
  <div id="result" class="screen hidden">
    <div class="panel"><h2 id="resTitle"></h2><div id="resPaws"></div><p id="resText"></p><div class="col">
      <button id="btnNext" class="big">Next pasture</button>
      <button id="btnRetry" class="big alt">Play again</button>
      <button id="btnResLevels" class="big alt2">Level select</button></div></div>
  </div>`;

  const canvas = $('#c');
  const screens = ['title', 'levels', 'settings', 'pause', 'result'];
  let settingsBack = 'title';
  function show(name) {
    screens.forEach(s => $('#' + s).classList.toggle('hidden', s !== name));
    $('#hud').classList.toggle('hidden', !(mode === 'play' && !name));
  }

  // ------------------------------------------------------------------ three setup
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.5, 400);
  scene.add(new T.HemisphereLight(0xffffff, 0xbfd9ff, 2.3));
  const sun = new T.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);

  const G = {
    sphere: new T.SphereGeometry(1, 18, 14), box: new T.BoxGeometry(1, 1, 1),
    cyl: new T.CylinderGeometry(1, 1, 1, 14), cone: new T.ConeGeometry(1, 1, 12),
    cone6: new T.ConeGeometry(1, 1, 6), ico: new T.IcosahedronGeometry(1, 1),
    torus: new T.TorusGeometry(1, 0.28, 8, 18), ring: new T.RingGeometry(0.7, 1, 24), disc: new T.CircleGeometry(1, 20),
  };
  const matCache = {};
  const mat = c => matCache[c] || (matCache[c] = new T.MeshLambertMaterial({ color: c }));
  function mk(geo, color, sx, sy, sz, x, y, z, parent, noShadow) {
    const m = new T.Mesh(geo, typeof color === 'string' ? mat(color) : color);
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    if (!noShadow) m.castShadow = true;
    if (parent) parent.add(m);
    return m;
  }

  // quilt fabric textures
  function fabricTex(base, accent, pattern) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    g.fillStyle = accent; g.strokeStyle = accent;
    if (pattern === 'dots') {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(16 + x * 32 + (y % 2) * 16, 16 + y * 32, 5, 0, 7); g.fill(); }
    } else if (pattern === 'gingham') {
      g.globalAlpha = 0.4;
      for (let k = 0; k < 4; k++) { g.fillRect(k * 32, 0, 16, 128); g.fillRect(0, k * 32, 128, 16); }
    } else if (pattern === 'stripes') {
      g.globalAlpha = 0.45;
      for (let k = 0; k < 6; k++) g.fillRect(k * 22 + 4, 0, 9, 128);
    } else if (pattern === 'flowers') {
      for (let n = 0; n < 5; n++) {
        const x = 20 + (n * 53) % 96, y = 18 + (n * 37) % 92;
        for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.257) * 6, y + Math.sin(p * 1.257) * 6, 4, 0, 7); g.fill(); }
        g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.fillStyle = accent;
      }
    } else if (pattern === 'waves') {
      g.lineWidth = 4; g.globalAlpha = 0.7;
      for (let y = 16; y < 128; y += 32) { g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + Math.sin(x / 128 * Math.PI * 4) * 6); g.stroke(); }
    }
    g.globalAlpha = 0.05;
    for (let n = 0; n < 500; n++) { g.fillStyle = n % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
    if (pattern !== 'waves') {
      g.globalAlpha = 0.85; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.setLineDash([9, 7]); g.strokeRect(7, 7, 114, 114);
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const FAB = {};
  function fab(key, base, accent, pattern, side) {
    const top = new T.MeshLambertMaterial({ map: fabricTex(base, accent, pattern) });
    const s = mat(side);
    FAB[key] = [s, s, top, s, s, s];
  }
  fab('g0', '#8fd46b', '#b9ea92', 'dots', '#6cb352');
  fab('g1', '#7dc95c', '#a8e080', 'gingham', '#62a94a');
  fab('g2', '#9bdb78', '#7fc95f', 'stripes', '#6cb352');
  fab('g3', '#86cf70', '#ffffff', 'flowers', '#62a94a');
  fab('sheep', '#f7ecd0', '#7fb2ee', 'gingham', '#9fc0e8');
  fab('pig', '#fbd3dd', '#f291b3', 'dots', '#f0a3bb');
  fab('cow', '#e2d6f7', '#9d82d6', 'gingham', '#b8a3e0');
  fab('any', '#ffe89a', '#ffb44d', 'dots', '#f5c86a');
  fab('soil', '#dcbd72', '#c39f55', 'stripes', '#b99554');
  fab('bed', '#cdb692', '#b89e78', 'dots', '#a88f6c');
  const waterMat = new T.MeshLambertMaterial({ map: fabricTex('#5fc3f2', '#c9efff', 'waves'), transparent: true, opacity: 0.9 });
  const fallsMat = new T.MeshLambertMaterial({ color: '#9bdcfa', transparent: true, opacity: 0.75 });
  const earthMat = new T.MeshLambertMaterial({ color: '#ffffff' });

  const emojiCache = {};
  function emojiTex(e, badge) {
    const k = e + (badge || '');
    if (emojiCache[k]) return emojiCache[k];
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d');
    if (badge) {
      g.fillStyle = badge; g.beginPath(); g.arc(48, 48, 44, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(48, 48, 37, 0, 7); g.stroke();
    }
    g.font = (badge ? 50 : 70) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 48, 53);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (emojiCache[k] = t);
  }

  // clouds live in the sky, outside the island
  const clouds = [];
  (function () {
    // see-through, so a cloud drifting in front of the island never hides the flock
    const m = new T.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false });
    for (let n = 0; n < 16; n++) {
      const g = new T.Group();
      const k = 3 + (n % 3);
      for (let p = 0; p < k; p++) {
        const s = 1 + Math.random() * 1.2;
        mk(G.sphere, m, s * 1.3, s * 0.75, s, (p - k / 2) * 1.5, Math.random() * 0.5, Math.random() * 0.8, g, true);
      }
      const a = Math.random() * 6.28, r = 16 + Math.random() * 26;
      g.position.set(Math.cos(a) * r, -9 + Math.random() * 11, Math.sin(a) * r);
      g.userData.v = 0.15 + Math.random() * 0.3;
      scene.add(g); clouds.push(g);
    }
  })();

  // ------------------------------------------------------------------ plush animal models (forward = +z)
  function leg(parent, x, y, z, r, h, color, hoof) {
    const p = new T.Group(); p.position.set(x, y, z);
    mk(G.cyl, color, r, h, r, 0, -h / 2, 0, p);
    if (hoof) mk(G.sphere, hoof, r * 1.2, r * 0.9, r * 1.3, 0, -h + r * 0.4, r * 0.2, p);
    parent.add(p); return p;
  }
  function eyes(parent, x, y, z, s) {
    for (const sx of [-1, 1]) {
      mk(G.sphere, '#ffffff', s, s, s * 0.6, sx * x, y, z, parent, true);
      mk(G.sphere, '#1b1b22', s * 0.55, s * 0.6, s * 0.4, sx * x, y, z + s * 0.5, parent, true);
    }
  }
  function buildSheep() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const wool = '#fffaf0', face = '#4b413b';
    mk(G.sphere, wool, 0.3, 0.27, 0.36, 0, 0.4, 0, body);
    [[0.18, 0.52, 0.1], [-0.18, 0.52, 0.1], [0.16, 0.52, -0.17], [-0.16, 0.52, -0.17], [0, 0.6, -0.02], [0, 0.44, -0.33], [0.22, 0.38, -0.05], [-0.22, 0.38, -0.05], [0, 0.5, 0.24]]
      .forEach(p => mk(G.sphere, wool, 0.15, 0.15, 0.15, p[0], p[1], p[2], body));
    const head = new T.Group(); head.position.set(0, 0.46, 0.36); body.add(head);
    mk(G.sphere, face, 0.13, 0.15, 0.16, 0, 0, 0.02, head);
    mk(G.sphere, wool, 0.1, 0.08, 0.1, 0, 0.13, -0.03, head);
    for (const s of [-1, 1]) mk(G.sphere, face, 0.08, 0.035, 0.05, s * 0.16, 0.03, -0.02, head);
    eyes(head, 0.065, 0.04, 0.14, 0.04);
    mk(G.sphere, '#f4a6b4', 0.03, 0.022, 0.02, 0, -0.05, 0.175, head, true);
    const legs = [[0.13, 0.17], [-0.13, 0.17], [0.13, -0.17], [-0.13, -0.17]].map(p => leg(body, p[0], 0.24, p[1], 0.045, 0.24, face));
    const tail = mk(G.sphere, wool, 0.08, 0.08, 0.08, 0, 0.44, -0.39, body);
    return { g, body, head, legs, tail, headY: 0.46 };
  }
  function buildPig() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const pink = '#f8adbd', dark = '#ec8ea6';
    mk(G.sphere, pink, 0.3, 0.27, 0.38, 0, 0.36, 0, body);
    const head = new T.Group(); head.position.set(0, 0.42, 0.34); body.add(head);
    mk(G.sphere, pink, 0.2, 0.19, 0.19, 0, 0, 0, head);
    const sn = mk(G.cyl, dark, 0.09, 0.08, 0.075, 0, -0.03, 0.2, head); sn.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      mk(G.sphere, '#b85f78', 0.018, 0.025, 0.012, s * 0.035, -0.03, 0.242, head, true);
      const e = mk(G.cone, dark, 0.07, 0.13, 0.04, s * 0.13, 0.17, 0.0, head); e.rotation.z = -s * 0.5; e.rotation.x = 0.35;
    }
    eyes(head, 0.085, 0.06, 0.155, 0.035);
    const legs = [[0.14, 0.2], [-0.14, 0.2], [0.14, -0.2], [-0.14, -0.2]].map(p => leg(body, p[0], 0.2, p[1], 0.055, 0.2, dark));
    const tail = mk(G.torus, dark, 0.05, 0.05, 0.05, 0, 0.44, -0.39, body); tail.rotation.y = Math.PI / 2;
    return { g, body, head, legs, tail, headY: 0.42 };
  }
  function buildCow() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const white = '#fffdf6', black = '#2f2c33', pink = '#f5b9b3';
    mk(G.sphere, white, 0.4, 0.36, 0.55, 0, 0.58, 0, body);
    [[0.3, 0.68, 0.12, 0.14, 0.17, 0.22], [-0.29, 0.62, -0.2, 0.15, 0.2, 0.2], [0.02, 0.89, -0.15, 0.24, 0.08, 0.24], [0.22, 0.5, -0.36, 0.17, 0.16, 0.16], [-0.2, 0.8, 0.25, 0.16, 0.1, 0.16]]
      .forEach(p => mk(G.sphere, black, p[3], p[4], p[5], p[0], p[1], p[2], body));
    mk(G.sphere, pink, 0.13, 0.07, 0.13, 0, 0.26, -0.18, body);
    const head = new T.Group(); head.position.set(0, 0.74, 0.6); body.add(head);
    mk(G.sphere, white, 0.2, 0.2, 0.23, 0, 0, 0, head);
    mk(G.sphere, pink, 0.17, 0.115, 0.12, 0, -0.09, 0.17, head);
    mk(G.sphere, black, 0.1, 0.11, 0.08, 0.1, 0.07, 0.12, head);
    for (const s of [-1, 1]) {
      const h = mk(G.cone, '#f3e2b5', 0.035, 0.13, 0.035, s * 0.13, 0.22, -0.02, head); h.rotation.z = -s * 0.5;
      mk(G.sphere, s > 0 ? black : white, 0.1, 0.05, 0.06, s * 0.26, 0.08, -0.04, head);
      mk(G.sphere, '#a8756f', 0.02, 0.025, 0.012, s * 0.06, -0.08, 0.285, head, true);
    }
    eyes(head, 0.09, 0.08, 0.19, 0.04);
    mk(G.sphere, '#ffcf3f', 0.065, 0.065, 0.065, 0, -0.24, 0.04, head);
    const legs = [[0.2, 0.32], [-0.2, 0.32], [0.2, -0.32], [-0.2, -0.32]].map(p => leg(body, p[0], 0.36, p[1], 0.07, 0.34, white, black));
    const tail = new T.Group(); tail.position.set(0, 0.72, -0.53); body.add(tail);
    mk(G.cyl, white, 0.02, 0.3, 0.02, 0, -0.15, 0, tail); mk(G.sphere, black, 0.05, 0.07, 0.05, 0, -0.32, 0, tail);
    return { g, body, head, legs, tail, headY: 0.74 };
  }
  function buildDog() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const black = '#2a2a33', white = '#ffffff';
    mk(G.sphere, black, 0.17, 0.17, 0.3, 0, 0.31, 0, body);
    mk(G.sphere, white, 0.15, 0.16, 0.15, 0, 0.29, 0.19, body);
    const band = mk(G.torus, '#ef4f4f', 0.115, 0.115, 0.14, 0, 0.4, 0.25, body); band.rotation.x = 1.1;
    const head = new T.Group(); head.position.set(0, 0.5, 0.33); body.add(head);
    mk(G.sphere, black, 0.15, 0.145, 0.15, 0, 0, 0, head);
    mk(G.sphere, white, 0.045, 0.13, 0.12, 0, 0.035, 0.05, head);
    mk(G.sphere, white, 0.085, 0.075, 0.115, 0, -0.045, 0.12, head);
    mk(G.sphere, '#1b1b22', 0.032, 0.028, 0.03, 0, -0.015, 0.235, head, true);
    mk(G.sphere, '#f58aa0', 0.035, 0.012, 0.05, 0, -0.105, 0.16, head, true);
    for (const s of [-1, 1]) {
      const e = mk(G.cone, black, 0.06, 0.14, 0.04, s * 0.1, 0.15, -0.03, head); e.rotation.z = -s * 0.45;
      mk(G.sphere, '#ffffff', 0.032, 0.034, 0.02, s * 0.07, 0.035, 0.122, head, true);
      mk(G.sphere, '#5a3418', 0.02, 0.022, 0.014, s * 0.07, 0.035, 0.136, head, true);
    }
    const legs = [[0.09, 0.17], [-0.09, 0.17], [0.09, -0.19], [-0.09, -0.19]].map(p => leg(body, p[0], 0.22, p[1], 0.04, 0.22, white));
    const tail = new T.Group(); tail.position.set(0, 0.36, -0.27); body.add(tail);
    const tb = mk(G.cyl, black, 0.035, 0.22, 0.035, 0, 0.07, -0.08, tail); tb.rotation.x = -0.9;
    mk(G.sphere, white, 0.045, 0.045, 0.045, 0, 0.14, -0.17, tail);
    return { g, body, head, legs, tail, headY: 0.5 };
  }
  const BUILD = { sheep: buildSheep, pig: buildPig, cow: buildCow };

  function animate(m, speed, dt, time, seed, mood) {
    m.phase = (m.phase || 0) + dt * (4 + speed * 5) * (speed > 0.1 ? 1 : 0);
    const amp = Math.min(0.85, speed * 0.4), s = Math.sin(m.phase);
    m.legs[0].rotation.x = s * amp; m.legs[3].rotation.x = s * amp;
    m.legs[1].rotation.x = -s * amp; m.legs[2].rotation.x = -s * amp;
    let hop = Math.abs(s) * 0.05 * Math.min(1, speed);
    if (mood === 'happy') hop += Math.max(0, Math.sin(time * 6 + seed * 9)) * 0.06;
    m.body.position.y = hop;
    m.body.rotation.z = s * 0.06 * Math.min(1, speed);
    // idle: graze / look around
    const idle = speed < 0.15 ? 1 : 0;
    const graze = idle && mood === 'graze' ? Math.max(0, Math.sin(time * 0.6 + seed * 20)) : 0;
    m.head.rotation.x += ((graze * 0.7) - m.head.rotation.x) * Math.min(1, dt * 5);
    m.head.rotation.y = idle ? Math.sin(time * 0.9 + seed * 7) * 0.25 * (1 - graze) : 0;
  }

  // ------------------------------------------------------------------ level state
  let world = null, L = null, dog = null, mode = 'menu', particles = [], resultTimer = 0;
  const cam = { az: Math.PI / 4, azT: Math.PI / 4, el: 0.6155, elT: 0.6155, zoom: 1, zoomT: 1, R: 8 };

  const cellAt = (i, j) => (i < 0 || j < 0 || i >= L.W || j >= L.H) ? null : L.grid[j][i];
  const isWet = c => c.ground === 'water' && c.wet && !c.bridge;
  const isHaz = c => !c || c.ground === 'void' || isWet(c);
  const LINK = { fence: 1, gate: 1, rock: 1, mount: 1, dam: 1 };
  const links = (i, j) => { const n = cellAt(i, j); return !!(n && LINK[n.block]); };

  function fenceArms(c) {
    return { e: links(c.i + 1, c.j), w: links(c.i - 1, c.j), s: links(c.i, c.j + 1), n: links(c.i, c.j - 1) };
  }
  function rebuildBoxes(c) {
    const i = c.i, j = c.j; c.boxes = [];
    if (c.block === 'rock' || c.block === 'mount' || c.block === 'dam') c.boxes.push([i, j, i + 1, j + 1]);
    else if (c.block === 'tree') c.boxes.push([i + 0.28, j + 0.28, i + 0.72, j + 0.72]);
    else if (c.block === 'fence' || (c.block === 'gate' && !L.gatesOpen)) {
      const a = fenceArms(c);
      c.boxes.push([i + 0.38, j + 0.38, i + 0.62, j + 0.62]);
      if (a.e) c.boxes.push([i + 0.5, j + 0.4, i + 1, j + 0.6]);
      if (a.w) c.boxes.push([i, j + 0.4, i + 0.5, j + 0.6]);
      if (a.s) c.boxes.push([i + 0.4, j + 0.5, i + 0.6, j + 1]);
      if (a.n) c.boxes.push([i + 0.4, j, i + 0.6, j + 0.5]);
    }
  }

  function puff(e, x, y, z, o) {
    o = o || {};
    const s = new T.Sprite(new T.SpriteMaterial({ map: emojiTex(e), transparent: true, depthWrite: false }));
    const sc = o.scale || 0.45;
    s.position.set(x, y, z); s.scale.set(sc, sc, sc); world.add(s);
    particles.push({ s, vx: o.vx || 0, vy: o.vy === undefined ? 1 : o.vy, vz: o.vz || 0, g: o.g || 0, life: o.life || 1, t: 0 });
  }
  function burst(e, x, y, z, n, sp) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28;
      puff(e, x, y, z, { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 1.5 + Math.random() * 1.5, g: 6, life: 0.8, scale: 0.28 });
    }
  }

  // ---------- props
  function propFence(c, gate) {
    const g = new T.Group(); g.position.set(c.i + 0.5, 0, c.j + 0.5);
    const col = gate ? '#ee6a5d' : '#fff3da', a = fenceArms(c);
    mk(G.cyl, col, 0.06, 0.56, 0.06, 0, 0.28, 0, g);
    mk(G.sphere, gate ? '#ffd35a' : col, 0.075, 0.075, 0.075, 0, 0.58, 0, g);
    const rail = (dx, dz) => { for (const y of [0.22, 0.42]) mk(G.box, col, dx ? 0.5 : 0.05, 0.07, dz ? 0.5 : 0.05, dx * 0.25, y, dz * 0.25, g); };
    if (a.e) rail(1, 0); if (a.w) rail(-1, 0); if (a.s) rail(0, 1); if (a.n) rail(0, -1);
    world.add(g); return g;
  }
  function propBridge(c, logs) {
    const g = new T.Group(); g.position.set(c.i + 0.5, 0, c.j + 0.5);
    const riverNS = (cellAt(c.i, c.j - 1) || {}).ground === 'water' || (cellAt(c.i, c.j + 1) || {}).ground === 'water';
    for (let k = 0; k < 4; k++) {
      const o = -0.375 + k * 0.25;
      let m;
      if (logs) { m = mk(G.cyl, k % 2 ? '#b98556' : '#a97848', 0.12, 1.02, 0.12, 0, -0.1, o, g); m.rotation.z = Math.PI / 2; }
      else m = mk(G.box, k % 2 ? '#d9a871' : '#c99a63', 1.04, 0.1, 0.22, 0, -0.05, o, g);
      m.receiveShadow = true;
    }
    if (riverNS) g.rotation.y = Math.PI / 2;
    world.add(g); c.bridgeMesh = g;
  }
  function makeBone(x, z, hidden) {
    const g = new T.Group(), gold = new T.MeshLambertMaterial({ color: '#ffd45c', emissive: '#7a5200' });
    const b = mk(G.cyl, gold, 0.045, 0.26, 0.045, 0, 0, 0, g); b.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) mk(G.sphere, gold, 0.065, 0.065, 0.065, sx * 0.14, sy * 0.045, 0, g);
    g.position.set(x, 0.45, z); g.visible = !hidden; world.add(g);
    L.bones.push({ x, z, g, hidden, got: false });
  }

  // ------------------------------------------------------------------ build a level
  function loadLevel(idx) {
    if (world) scene.remove(world);
    particles = [];
    world = new T.Group(); scene.add(world);
    const def = LEVELS[idx], rows = def.map;
    const H = rows.length, W = Math.max.apply(null, rows.map(r => r.length));
    L = {
      idx, def, W, H, grid: [], regions: [], animals: [], logs: [], bones: [], gates: [], plates: [], waters: [], corns: [],
      lever: null, upgrade: null, time: 0, lost: 0, total: 0, need: 0, bonesGot: 0, gatesOpen: false, leverOn: false,
      done: false, failed: false, barkCd: 0, whistleCd: 0, dam: null, dogOnLever: false, plateDown: false,
    };
    world.position.set(-W / 2, 0, -H / 2);
    const spawns = [];
    let dogStart = { x: 1.5, z: 1.5 };
    for (let j = 0; j < H; j++) {
      const row = [];
      for (let i = 0; i < W; i++) {
        const ch = rows[j][i] || ' ';
        const c = { i, j, ch, ground: 'land', pen: null, block: null, corn: 0, wet: false, drain: false, bridge: false, boxes: [], hidden: false, region: -1 };
        switch (ch) {
          case ' ': c.ground = 'void'; break;
          case '~': c.ground = 'water'; c.wet = c.drain = true; break;
          case 'W': c.ground = 'water'; c.wet = true; break;
          case 'H': c.ground = 'water'; c.wet = c.drain = c.bridge = true; break;
          case '#': c.block = 'rock'; break;
          case '^': c.block = 'mount'; break;
          case 'T': c.block = 'tree'; break;
          case 'F': c.block = 'fence'; break;
          case 'G': c.block = 'gate'; break;
          case 'M': c.block = 'dam'; break;
          case 'B': c.block = 'bush'; break;
          case 'h': c.block = 'bush'; c.hidden = true; break;
          case 'C': c.corn = 1; break;
          case 'k': c.corn = 1; c.hidden = true; break;
          case '1': c.pen = 'sheep'; break;
          case '2': c.pen = 'pig'; break;
          case '3': c.pen = 'cow'; break;
          case '0': c.pen = 'any'; break;
          case '=': c.plate = true; break;
          case '!': c.lever = true; break;
          case 'D': dogStart = { x: i + 0.5, z: j + 0.5 }; break;
          case 's': spawns.push(['sheep', i, j]); break;
          case 'p': spawns.push(['pig', i, j]); break;
          case 'c': spawns.push(['cow', i, j]); break;
          case 'b': c.boneAt = true; break;
          case 'U': c.upg = true; break;
          case 'L': c.logAt = true; break;
        }
        row.push(c);
      }
      L.grid.push(row);
    }
    const cells = [].concat.apply([], L.grid);

    // distance from the island rim (for a chunky tapered underside)
    cells.forEach(c => { c.edge = c.ground === 'void' ? 0 : 9; });
    for (let pass = 0; pass < 5; pass++) cells.forEach(c => {
      if (!c.edge) return;
      let m = 9;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { const n = cellAt(c.i + d[0], c.j + d[1]); m = Math.min(m, n ? n.edge : 0); });
      c.edge = Math.min(c.edge, m + 1);
    });

    // pen regions (flood fill)
    cells.forEach(c => {
      if (!c.pen || c.region >= 0) return;
      const reg = { id: L.regions.length, kind: c.pen, cells: [] }, st = [c];
      c.region = reg.id;
      while (st.length) {
        const q = st.pop(); reg.cells.push(q);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => {
          const n = cellAt(q.i + d[0], q.j + d[1]);
          if (n && n.pen === c.pen && n.region < 0) { n.region = reg.id; st.push(n); }
        });
      }
      L.regions.push(reg);
    });

    // ground tiles (instanced quilt patches) + earth
    const lists = {}, earth = [];
    cells.forEach(c => {
      if (c.ground === 'void') return;
      const water = c.ground === 'water';
      let key = water ? 'bed' : c.pen ? c.pen : c.corn ? 'soil' : 'g' + (hash(c.i, c.j) > 0.82 ? 3 : hash(c.j, c.i) > 0.8 ? 2 : (c.i + c.j) % 2);
      (lists[key] = lists[key] || []).push({ x: c.i + 0.5, y: water ? -0.5 : -0.2, z: c.j + 0.5 });
      const top = water ? -0.7 : -0.4, d = 0.35 + (c.edge - 1) * 0.75 + hash(c.i + 3, c.j + 7) * 0.5;
      earth.push({ x: c.i + 0.5, y: top - d / 2, z: c.j + 0.5, d, k: hash(c.i * 3, c.j * 5) });
    });
    const M4 = new T.Matrix4();
    Object.keys(lists).forEach(key => {
      const im = new T.InstancedMesh(G.box, FAB[key], lists[key].length);
      lists[key].forEach((p, n) => { M4.makeScale(1, 0.4, 1); M4.setPosition(p.x, p.y, p.z); im.setMatrixAt(n, M4); });
      im.receiveShadow = true; world.add(im);
    });
    const em = new T.InstancedMesh(G.box, earthMat, earth.length), colr = new T.Color();
    earth.forEach((p, n) => {
      M4.makeScale(1, p.d, 1); M4.setPosition(p.x, p.y, p.z); em.setMatrixAt(n, M4);
      em.setColorAt(n, colr.set(p.k > 0.66 ? '#c08a5e' : p.k > 0.33 ? '#b17d54' : '#cf9a6c'));
    });
    world.add(em);

    // props
    cells.forEach(c => {
      const x = c.i + 0.5, z = c.j + 0.5, h = hash(c.i + 11, c.j + 5);
      if (c.ground === 'water') {
        const wm = mk(G.box, waterMat, 1, 0.24, 1, x, -0.2, z, world, true);
        c.waterMesh = wm; L.waters.push(c);
        // waterfall where the river runs off the island
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => {
          const n = cellAt(c.i + d[0], c.j + d[1]);
          if (n && n.ground !== 'void') return;
          const f = mk(G.box, fallsMat, d[0] ? 0.08 : 0.9, 3.2, d[1] ? 0.08 : 0.9, x + d[0] * 0.5, -1.7, z + d[1] * 0.5, world, true);
          (c.falls = c.falls || []).push(f);
        });
        if (c.bridge) propBridge(c, false);
      }
      if (c.block === 'rock') {
        const r = mk(G.ico, '#bdb7c9', 0.5, 0.36, 0.48, x, 0.25, z, world); r.rotation.y = h * 6;
        mk(G.ico, '#cfc9da', 0.24, 0.18, 0.24, x + 0.2, 0.52, z - 0.1, world);
      } else if (c.block === 'mount') {
        const ht = 1.4 + h * 0.9;
        const m = mk(G.cone6, h > 0.5 ? '#a99dc8' : '#b6abd2', 0.68, ht, 0.68, x, ht / 2, z, world); m.rotation.y = h * 3;
        const s = mk(G.cone6, '#ffffff', 0.24, ht * 0.34, 0.24, x, ht * 0.84, z, world); s.rotation.y = h * 3;
      } else if (c.block === 'tree') {
        mk(G.cyl, '#a9744a', 0.1, 0.6, 0.1, x, 0.3, z, world);
        mk(G.sphere, '#5fbf6a', 0.42, 0.4, 0.42, x, 0.9, z, world); mk(G.sphere, '#74cf7c', 0.3, 0.3, 0.3, x + 0.18, 1.2, z + 0.1, world);
      } else if (c.block === 'fence') propFence(c, false);
      else if (c.block === 'gate') L.gates.push({ c, g: propFence(c, true) });
      else if (c.block === 'dam') {
        const g = new T.Group(); g.position.set(x, 0, z);
        mk(G.box, '#b98556', 1.02, 0.7, 0.7, 0, 0.2, 0, g);
        for (const s of [-1, 1]) mk(G.cyl, '#8f6238', 0.09, 1.0, 0.09, s * 0.4, 0.4, 0.3, g);
        const board = mk(G.box, '#ee6a5d', 0.7, 0.5, 0.1, 0, 0.75, 0.3, g);
        world.add(g); L.dam = { c, board };
      } else if (c.block === 'bush') {
        const g = new T.Group(); g.position.set(x, 0, z);
        mk(G.sphere, '#4fae5c', 0.36, 0.32, 0.36, 0, 0.28, 0, g);
        mk(G.sphere, '#62c06c', 0.26, 0.24, 0.26, 0.2, 0.36, 0.14, g); mk(G.sphere, '#58b864', 0.26, 0.24, 0.26, -0.2, 0.32, -0.12, g);
        for (let k = 0; k < 4; k++) mk(G.sphere, '#f0506a', 0.045, 0.045, 0.045, Math.cos(k * 1.9 + h) * 0.3, 0.38 + (k % 2) * 0.14, Math.sin(k * 1.9 + h) * 0.3, g, true);
        world.add(g); c.bush = g; c.shake = 0;
      }
      if (c.corn) {
        const g = new T.Group(); g.position.set(x, 0, z);
        for (let k = 0; k < 3; k++) {
          const ox = (hash(c.i + k, c.j) - 0.5) * 0.6, oz = (hash(c.i, c.j + k * 3) - 0.5) * 0.6, ht = 0.75 + hash(c.i + k, c.j + k) * 0.25;
          mk(G.cyl, '#6fb64f', 0.03, ht, 0.03, ox, ht / 2, oz, g);
          mk(G.sphere, '#ffd84a', 0.06, 0.14, 0.06, ox + 0.05, ht * 0.7, oz, g);
          const lf = mk(G.sphere, '#84c95c', 0.16, 0.025, 0.05, ox - 0.08, ht * 0.5, oz, g, true); lf.rotation.z = 0.6;
        }
        world.add(g); c.cornMesh = g; L.corns.push(c);
      }
      if (c.plate) {
        const g = new T.Group(); g.position.set(x, 0, z);
        mk(G.cyl, '#ef5b5b', 0.38, 0.1, 0.38, 0, 0.05, 0, g).receiveShadow = true;
        mk(G.torus, '#ff8a8a', 0.3, 0.3, 0.12, 0, 0.1, 0, g, true).rotation.x = Math.PI / 2;
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(p => mk(G.cyl, '#8f2f2f', 0.045, 0.02, 0.045, p[0] * 0.1, 0.105, p[1] * 0.1, g, true));
        world.add(g); L.plates.push({ c, g, down: false });
      }
      if (c.lever) {
        const g = new T.Group(); g.position.set(x, 0, z);
        mk(G.box, '#8f6238', 0.4, 0.14, 0.3, 0, 0.07, 0, g);
        const arm = new T.Group(); arm.position.y = 0.12; g.add(arm);
        mk(G.cyl, '#fff3da', 0.035, 0.5, 0.035, 0, 0.25, 0, arm); mk(G.sphere, '#ef5b5b', 0.09, 0.09, 0.09, 0, 0.52, 0, arm);
        arm.rotation.z = 0.6; world.add(g); L.lever = { c, arm };
      }
      if (c.boneAt) makeBone(x, z, false);
      if (c.hidden) makeBone(x, z, true);
      if (c.logAt) {
        const g = new T.Group(), roll = new T.Group(); g.add(roll);
        const m = mk(G.cyl, '#b98556', 0.3, 0.8, 0.3, 0, 0, 0, roll); m.rotation.z = Math.PI / 2;
        for (const s of [-1, 1]) { const e = mk(G.cyl, '#f0d3a2', 0.24, 0.02, 0.24, s * 0.4, 0, 0, roll, true); e.rotation.z = Math.PI / 2; }
        mk(G.sphere, '#8f6238', 0.06, 0.03, 0.08, 0.1, 0.29, 0, roll, true);
        g.position.set(x, 0.3, z); world.add(g);
        L.logs.push({ x, z, vx: 0, vz: 0, r: 0.4, g, roll, gone: false, y: 0.3, vy: 0 });
      }
      if (c.upg && def.upgrade && !Save.d.upgrades[def.upgrade]) {
        const u = UPG[def.upgrade], g = new T.Group();
        mk(G.box, u.color, 0.34, 0.3, 0.34, 0, 0, 0, g);
        mk(G.box, '#ffffff', 0.36, 0.31, 0.08, 0, 0, 0, g, true); mk(G.box, '#ffffff', 0.08, 0.31, 0.36, 0, 0, 0, g, true);
        const sp = new T.Sprite(new T.SpriteMaterial({ map: emojiTex(u.emoji), transparent: true })); sp.scale.set(0.4, 0.4, 0.4); sp.position.y = 0.42; g.add(sp);
        g.position.set(x, 0.42, z); world.add(g);
        L.upgrade = { x, z, g, name: def.upgrade };
      }
      // little flowers / sewn buttons on empty grass
      if (c.ground === 'land' && c.ch === '.' && h > 0.86) {
        const colf = ['#ff8fb3', '#ffd84a', '#ffffff', '#b79cff'][Math.floor(h * 97) % 4], ox = (hash(c.j, c.i) - 0.5) * 0.6, oz = (h - 0.93) * 6;
        if (h > 0.95) { const b = mk(G.cyl, colf, 0.11, 0.03, 0.11, x + ox, 0.015, z + oz, world, true); b.receiveShadow = true; }
        else { mk(G.cyl, '#5fae4f', 0.012, 0.14, 0.012, x + ox, 0.07, z + oz, world, true); mk(G.sphere, colf, 0.055, 0.04, 0.055, x + ox, 0.15, z + oz, world, true); }
      }
    });
    cells.forEach(rebuildBoxes);

    // pen signs
    L.regions.forEach(r => {
      let sx = 0, sz = 0; r.cells.forEach(c => { sx += c.i + 0.5; sz += c.j + 0.5; });
      const e = r.kind === 'any' ? '🏡' : SPEC[r.kind].emoji, bc = { sheep: '#7fb2ee', pig: '#f291b3', cow: '#9d82d6', any: '#ffb44d' }[r.kind];
      const sp = new T.Sprite(new T.SpriteMaterial({ map: emojiTex(e, bc), transparent: true, depthTest: false, opacity: 0.92 }));
      sp.scale.set(0.6, 0.6, 0.6); sp.position.set(sx / r.cells.length, 1.5, sz / r.cells.length); sp.renderOrder = 5;
      world.add(sp); r.sign = sp;
    });

    // animals
    spawns.forEach((s, n) => {
      const spec = SPEC[s[0]], model = BUILD[s[0]]();
      const a = {
        type: s[0], spec, x: s[1] + 0.5, z: s[2] + 0.5, vx: 0, vz: 0, y: 0, vy: 0, r: spec.r, heading: hash(n, 5) * 6.28, model,
        panic: 0, calm: 0, boost: 0, alert: 0, home: false, slot: null, region: -1, lost: false, lostT: 0, eat: 0,
        seed: hash(n * 7, 3), wanderT: 1 + hash(n, 9) * 3, wa: 0, wd: 0, voice: 3 + hash(n, 2) * 8,
      };
      world.add(model.g); L.animals.push(a);
    });
    L.total = L.animals.length;
    L.need = def.need || (L.total >= 4 ? L.total - 1 : L.total);

    // dog
    const dm = buildDog(); world.add(dm.g);
    dog = { x: dogStart.x, z: dogStart.z, vx: 0, vz: 0, y: 0, speed: 0, heading: 0.8, model: dm, target: null, sticky: false, hop: 0, pushing: false };
    const mk2 = new T.Mesh(G.ring, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }));
    mk2.rotation.x = -Math.PI / 2; mk2.scale.set(0.22, 0.22, 0.22); mk2.visible = false; world.add(mk2); L.marker = mk2;

    // camera + light fit
    cam.R = 0.44 * Math.hypot(W, H) + 1;
    cam.azT = cam.az = Math.PI / 4; cam.elT = cam.el = 0.6155; cam.zoomT = cam.zoom = 1;
    sun.position.set(cam.R * 0.6, cam.R * 1.6 + 6, cam.R * 0.35); sun.target.position.set(0, 0, 0);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -cam.R - 1; sc.right = sc.top = cam.R + 1; sc.near = 1; sc.far = cam.R * 4 + 20; sc.updateProjectionMatrix();
    updateHud();
  }

  // ------------------------------------------------------------------ physics helpers
  function pushOut(b, r, x0, z0, x1, z1) {
    const px = clamp(b.x, x0, x1), pz = clamp(b.z, z0, z1), dx = b.x - px, dz = b.z - pz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r || d2 < 1e-10) return false;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
    b.x = px + nx * r; b.z = pz + nz * r;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; }
    return true;
  }
  function collide(b, r, o) {
    const ci = Math.floor(b.x), cj = Math.floor(b.z);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const c = cellAt(i, j);
      if (o.haz && isHaz(c)) pushOut(b, o.hr, i, j, i + 1, j + 1);
      if (!c) continue;
      for (let k = 0; k < c.boxes.length; k++) { const x = c.boxes[k]; pushOut(b, r, x[0], x[1], x[2], x[3]); }
      if (o.bush && c.block === 'bush') {
        if (o.trample) {
          const px = clamp(b.x, i + 0.12, i + 0.88), pz = clamp(b.z, j + 0.12, j + 0.88);
          if (Math.hypot(b.x - px, b.z - pz) < r) flattenBush(c);
        } else pushOut(b, r, i + 0.12, j + 0.12, i + 0.88, j + 0.88);
      }
      if (o.region !== undefined && c.region !== o.region) pushOut(b, r * 0.5, i, j, i + 1, j + 1);
    }
  }
  function hazardDist(x, z) {
    const ci = Math.floor(x), cj = Math.floor(z); let m = 1;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      if (!isHaz(cellAt(i, j))) continue;
      const d = Math.hypot(x - clamp(x, i, i + 1), z - clamp(z, j, j + 1));
      if (d < m) m = d;
    }
    return m;
  }
  // Calm animals keep a comfy gap from the drop: a soft nudge back from the island's edge, so they
  // don't hug the rim where Pip can't get round them. A hard wall still sits closer in; panic skips both.
  const EDGE_GAP = 0.3;
  function edgeShy(a, dt) {
    const ci = Math.floor(a.x), cj = Math.floor(a.z), want = a.r + EDGE_GAP;
    let px = 0, pz = 0;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const c = cellAt(i, j);
      if (c && c.ground !== 'void') continue;
      const dx = a.x - clamp(a.x, i, i + 1), dz = a.z - clamp(a.z, j, j + 1), d = Math.hypot(dx, dz);
      if (d >= want || d < 1e-5) continue;
      const w = (want - d) / d; px += dx * w; pz += dz * w;
    }
    const p = Math.hypot(px, pz);
    if (p < 1e-4) return; // nothing near, or squeezed evenly on a one-tile-wide strip
    const nx = px / p, nz = pz / p, mv = Math.min(p, 2.2 * dt);
    a.x += nx * mv; a.z += nz * mv;
    const vn = a.vx * nx + a.vz * nz;
    if (vn < 0) { a.vx -= vn * nx; a.vz -= vn * nz; }
  }
  function flattenBush(c) {
    if (c.block !== 'bush') return;
    c.block = null; c.squash = 1; Sfx.play('rustle'); burst('🍃', c.i + 0.5, 0.4, c.j + 0.5, 5, 1.2);
  }
  function flattenCorn(c, how) {
    if (c.corn !== 1) return;
    c.corn = 2; Sfx.play(how === 'eat' ? 'munch' : 'rustle');
    if (how === 'eat') puff('🌽', c.i + 0.5, 0.8, c.j + 0.5, { life: 0.8 });
  }
  function startPanic(a, t) {
    a.panic = t; Sfx.play('panic'); Sfx.animal(a.type);
    puff('❗', a.x, a.model.headY + 0.5, a.z, { vy: 0.6, life: 0.7, scale: 0.4 });
  }
  function toast(text, ms) {
    const t = $('#toast'); t.textContent = text; t.classList.remove('hidden');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms || 2600);
  }

  function setGates() {
    const open = L.plateDown || (L.leverOn && !L.dam);
    if (open === L.gatesOpen) return;
    L.gatesOpen = open; Sfx.play('creak');
    L.gates.forEach(g => rebuildBoxes(g.c));
  }
  function pullLever() {
    L.leverOn = !L.leverOn; Sfx.play('click');
    if (L.dam) {
      Sfx.play(L.leverOn ? 'creak' : 'splash', 0.1);
      L.waters.forEach(c => { if (c.drain) c.wet = !L.leverOn; });
      toast(L.leverOn ? 'The dam is shut — the river runs dry.' : 'The dam is open — here comes the river!');
    } else setGates();
  }

  function loseAnimal(a, how) {
    a.lost = true; a.lostT = 0; a.how = how; a.vy = how === 'void' ? 1.5 : 0; L.lost++;
    if (a.slot) { a.slot.occ = null; a.slot = null; a.home = false; }
    Sfx.play(how === 'void' ? 'fall' : 'splash'); Sfx.animal(a.type);
    if (how !== 'void') burst('💧', a.x, 0, a.z, 7, 1.5);
    toast(how === 'void' ? 'Oh no — a ' + a.spec.name + ' tumbled off the edge!' : 'Oh no — a ' + a.spec.name + ' was swept away!');
    updateHud();
    if (L.total - L.lost < L.need && !L.failed && mode === 'play') { L.failed = true; resultTimer = 1.6; }
  }
  function goHome(a, c) {
    const reg = L.regions[c.region];
    let best = null, bd = -1;
    reg.cells.forEach(q => {
      if (q.occ) return;
      // prefer the tile farthest from where the animal walked in, so the doorway stays clear
      const d = Math.hypot(q.i - c.i, q.j - c.j) + hash(q.i, q.j) * 0.1;
      if (d > bd) { bd = d; best = q; }
    });
    if (!best) best = reg.cells[Math.floor(Math.random() * reg.cells.length)]; else best.occ = a;
    a.home = true; a.slot = best; a.region = c.region; a.panic = 0;
    Sfx.play('home'); Sfx.animal(a.type);
    puff('❤️', a.x, a.model.headY + 0.4, a.z, { vy: 0.9, life: 1.1 });
    updateHud();
  }

  // ------------------------------------------------------------------ simulation step
  function step(dt) {
    L.time += dt;
    const playing = mode === 'play' && !L.done;
    L.barkCd -= dt; L.whistleCd -= dt;

    // ---- dog
    const dmax = (Save.d.upgrades.swift ? DOG_SWIFT : DOG_BASE) * (dog.pushing ? 0.6 : 1);
    const dc = cellAt(Math.floor(dog.x), Math.floor(dog.z));
    let tx = 0, tz = 0;
    if (dog.target && playing) {
      const dx = dog.target.x - dog.x, dz = dog.target.z - dog.z, d = Math.hypot(dx, dz);
      if (d < 0.07) { if (dog.sticky) dog.target = null; }
      else { const sp = Math.min(dmax * (dc && dc.corn === 1 ? 0.75 : 1), d * 5); tx = dx / d * sp; tz = dz / d * sp; }
    }
    const k = 1 - Math.exp(-14 * dt);
    dog.vx += (tx - dog.vx) * k; dog.vz += (tz - dog.vz) * k;
    dog.x += dog.vx * dt; dog.z += dog.vz * dt;
    dog.speed = Math.hypot(dog.vx, dog.vz);
    dog.pushing = false;

    // ---- animals: steering
    const A = L.animals;
    for (let n = 0; n < A.length; n++) {
      const a = A[n];
      if (a.lost) continue;
      const sp = a.spec, cell = cellAt(Math.floor(a.x), Math.floor(a.z)), inCorn = cell && cell.corn === 1;
      let ax = 0, az = 0, maxSp = sp.speed;
      if (a.home) {
        ax = (a.slot.i + 0.5 - a.x) * 9; az = (a.slot.j + 0.5 - a.z) * 9; maxSp = 1.5; a.alert = 0;
      } else if (a.calm > 0) {
        a.calm -= dt; a.alert = 0;
      } else {
        const dx = a.x - dog.x, dz = a.z - dog.z, d = Math.hypot(dx, dz) || 1e-3;
        const R = sp.fearR * (inCorn ? 0.6 : 1) * (a.eat > 0.3 ? 0.65 : 1);
        if (d < R && mode !== 'menu') {
          const s = 1 - d / R, urg = 0.5 + 0.5 * Math.min(1, dog.speed / DOG_BASE);
          let fx = dx / d, fz = dz / d;
          if (a.type === 'pig') { const jk = Math.sin(L.time * 2.3 + a.seed * 10) * 0.5, px = -fz, pz = fx; fx += px * jk; fz += pz * jk; }
          const f = sp.flee * Math.pow(s, 0.7) * urg; ax += fx * f; az += fz * f; a.alert = 1;
          if (s > 0.45) a.eat = 0;
          if (!L.def.gentle && L.time > 1.5 && a.panic <= 0 && d < 1.5 && dog.speed > PANIC_SPEED && (dog.vx * dx + dog.vz * dz) / (dog.speed * d) > 0.6) startPanic(a, 0.8);
        } else a.alert = Math.max(0, a.alert - dt * 1.5);

        if (a.type === 'sheep') { // flock: stay together, run together, panic together
          let cx = 0, cz = 0, cnt = 0, avx = 0, avz = 0;
          for (let m = 0; m < A.length; m++) {
            const b = A[m];
            if (b === a || b.lost || b.home || b.type !== 'sheep') continue;
            const ex = b.x - a.x, ez = b.z - a.z, dd = ex * ex + ez * ez;
            if (dd < 12) {
              cx += b.x; cz += b.z; avx += b.vx; avz += b.vz; cnt++;
              if (b.panic > 0.5 && a.panic <= 0 && dd < 2.5) startPanic(a, 0.5);
            }
          }
          if (cnt) {
            cx = cx / cnt - a.x; cz = cz / cnt - a.z; const cd = Math.hypot(cx, cz);
            if (cd > 0.8) { const kk = a.alert > 0.2 ? 5 : 1.0; ax += cx / cd * kk; az += cz / cd * kk; }
            ax += (avx / cnt - a.vx) * 1.2; az += (avz / cnt - a.vz) * 1.2;
          }
        }
        if (a.type === 'pig' && a.alert < 0.5) { // corn is irresistible
          if (inCorn) { a.eat += dt; if (a.eat > 2.4) { flattenCorn(cell, 'eat'); a.eat = 0; } }
          else {
            let best = null, bd = 3.3;
            for (let m = 0; m < L.corns.length; m++) { const c = L.corns[m]; if (c.corn !== 1) continue; const d2 = Math.hypot(c.i + 0.5 - a.x, c.j + 0.5 - a.z); if (d2 < bd) { bd = d2; best = c; } }
            if (best) { ax += (best.i + 0.5 - a.x) / bd * 4.5; az += (best.j + 0.5 - a.z) / bd * 4.5; }
          }
        }
        a.wanderT -= dt;
        if (a.wanderT <= 0) { a.wanderT = 2.5 + Math.random() * 4; a.wa = Math.random() * 6.28; a.wd = Math.random() < 0.5 ? 0.5 : 0; }
        if (a.alert <= 0 && a.wd > 0) { ax += Math.cos(a.wa) * 1.6; az += Math.sin(a.wa) * 1.6; a.wd -= dt; }
      }
      if (a.panic > 0) { a.panic -= dt; maxSp *= 1.3; }
      else if (!a.home) {
        const f = clamp((hazardDist(a.x, a.z) - 0.2) / 0.8, 0, 1);
        maxSp *= cell && cell.bridge ? 0.75 : 0.35 + 0.65 * f;
      }
      if (a.boost > 0) { a.boost -= dt; maxSp *= 2; }
      if (inCorn) maxSp *= 0.7;
      a.vx += ax * dt; a.vz += az * dt;
      const dm = Math.exp(-sp.damp * dt); a.vx *= dm; a.vz *= dm;
      const v = Math.hypot(a.vx, a.vz);
      if (v > maxSp) { a.vx *= maxSp / v; a.vz *= maxSp / v; }
      a.x += a.vx * dt; a.z += a.vz * dt;
    }

    // ---- pair collisions
    for (let n = 0; n < A.length; n++) {
      const a = A[n]; if (a.lost) continue;
      for (let m = n + 1; m < A.length; m++) {
        const b = A[m]; if (b.lost) continue;
        const dx = b.x - a.x, dz = b.z - a.z, min = (a.r + b.r) * 0.92, d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), o = (min - d) / d, wa = b.spec.mass / (a.spec.mass + b.spec.mass);
        a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * (1 - wa); b.z += dz * o * (1 - wa);
      }
      const dx = a.x - dog.x, dz = a.z - dog.z, min = a.r + DOG_R * 0.8, d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-8) {
        const d = Math.sqrt(d2), o = (min - d) / d, w = a.home ? 0 : 0.8;
        a.x += dx * o * w; a.z += dz * o * w; dog.x -= dx * o * (1 - w); dog.z -= dz * o * (1 - w);
      }
    }
    // ---- logs
    for (let n = 0; n < L.logs.length; n++) {
      const lg = L.logs[n]; if (lg.gone) continue;
      const ox = lg.x, oz = lg.z;
      const shove = (b, br, moves) => {
        let dx = lg.x - b.x, dz = lg.z - b.z, min = lg.r + br, d = Math.hypot(dx, dz);
        if (d >= min || d < 1e-5) return false;
        if (moves) {
          // Pip shoves the log the way she is running, so it rolls straight instead of squirting sideways
          let nx = dx / d, nz = dz / d;
          if (b === dog && dog.speed > 0.4 && (dog.vx * nx + dog.vz * nz) > 0) { nx = dog.vx / dog.speed; nz = dog.vz / dog.speed; }
          lg.x += nx * (min - d); lg.z += nz * (min - d); collide(lg, lg.r, {}); dx = lg.x - b.x; dz = lg.z - b.z; d = Math.hypot(dx, dz) || 1e-5; }
        if (d < min) { b.x -= dx / d * (min - d); b.z -= dz / d * (min - d); }
        return true;
      };
      if (shove(dog, DOG_R, true)) dog.pushing = true;
      for (let m = 0; m < A.length; m++) if (!A[m].lost) shove(A[m], A[m].r, A[m].type === 'cow' && !A[m].home);
      for (let m = n + 1; m < L.logs.length; m++) if (!L.logs[m].gone) shove(L.logs[m], L.logs[m].r, true);
      const mvx = lg.x - ox, mvz = lg.z - oz, mv = Math.hypot(mvx, mvz);
      if (mv > 1e-4) { lg.g.rotation.y = Math.atan2(mvx, mvz) + Math.PI / 2; lg.roll.rotation.x += mv / 0.3; }
      const c = cellAt(Math.floor(lg.x), Math.floor(lg.z));
      if (!c || c.ground === 'void') { lg.gone = true; lg.falling = true; Sfx.play('fall'); }
      else if (isWet(c)) {
        lg.gone = true; lg.g.visible = false; c.bridge = true; propBridge(c, true);
        Sfx.play('splash'); burst('💧', c.i + 0.5, 0, c.j + 0.5, 8, 1.6); toast('Splash! A log bridge!');
      }
    }

    // ---- world collisions + tile events
    collide(dog, DOG_R, { haz: true, hr: DOG_R });
    let plate = false, penned = 0, alive = 0;
    for (let n = 0; n < A.length; n++) {
      const a = A[n]; if (a.lost) continue;
      const o = { bush: true, trample: a.type === 'cow' };
      if (a.panic <= 0) { o.haz = true; o.hr = a.r * 0.7; if (!a.home) edgeShy(a, dt); }
      if (a.home) o.region = a.region;
      collide(a, a.r, o);
      const c = cellAt(Math.floor(a.x), Math.floor(a.z));
      if (isHaz(c)) { loseAnimal(a, c && c.ground === 'water' ? 'water' : 'void'); continue; }
      alive++;
      if (!a.home && c.pen && (c.pen === 'any' || c.pen === a.type) && mode !== 'menu') goHome(a, c);
      if (a.home) penned++;
      if (a.type === 'cow' && c.corn === 1) flattenCorn(c);
      for (let p = 0; p < L.plates.length; p++) { const pc = L.plates[p].c; if (Math.hypot(pc.i + 0.5 - a.x, pc.j + 0.5 - a.z) < 0.55) L.plates[p].hit = true; }
      // chatter
      a.voice -= dt; if (a.voice <= 0) { a.voice = 6 + Math.random() * 14; if (mode === 'play') Sfx.animal(a.type); }
    }
    for (let p = 0; p < L.plates.length; p++) {
      const pl = L.plates[p], pc = pl.c;
      if (Math.hypot(pc.i + 0.5 - dog.x, pc.j + 0.5 - dog.z) < 0.55) pl.hit = true;
      L.logs.forEach(lg => { if (!lg.gone && Math.hypot(pc.i + 0.5 - lg.x, pc.j + 0.5 - lg.z) < 0.78) pl.hit = true; });
      if (pl.hit !== pl.down) { pl.down = !!pl.hit; Sfx.play('click'); }
      if (pl.hit) plate = true; pl.hit = false;
    }
    if (L.plates.length) { L.plateDown = plate; setGates(); }

    // dog tile events
    const c = cellAt(Math.floor(dog.x), Math.floor(dog.z));
    if (c && playing) {
      if (c.corn === 1) flattenCorn(c);
      if (c.block === 'bush' && c.shake <= 0) { c.shake = 0.5; Sfx.play('rustle'); }
      const onLever = !!c.lever;
      if (onLever && !L.dogOnLever) pullLever();
      L.dogOnLever = onLever;
      for (let n = 0; n < L.bones.length; n++) {
        const b = L.bones[n]; if (b.got) continue;
        if (Math.hypot(b.x - dog.x, b.z - dog.z) < (b.hidden ? 0.5 : 0.6)) {
          b.got = true; b.g.visible = true; b.fly = 0; L.bonesGot++;
          Sfx.play(b.hidden ? 'secret' : 'bone'); burst('✨', b.x, 0.5, b.z, 6, 1.2);
          if (b.hidden) toast('Secret found! A golden bone!');
          updateHud();
        }
      }
      const u = L.upgrade;
      if (u && Math.hypot(u.x - dog.x, u.z - dog.z) < 0.6) {
        L.upgrade = null; u.g.visible = false; Save.d.upgrades[u.name] = true; Save.store();
        Sfx.play('upgrade'); burst('⭐', u.x, 0.5, u.z, 10, 1.6);
        toast(UPG[u.name].title + ' ' + UPG[u.name].text, 6000); updateHud();
      }
    }

    // win check
    if (playing && !L.failed && alive > 0 && penned === alive && alive >= L.need) { L.done = true; resultTimer = 1.1; Sfx.play('win'); }
  }

  // ------------------------------------------------------------------ visuals each frame
  function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
  function groundY(x, z) { const c = cellAt(Math.floor(x), Math.floor(z)); return c && c.ground === 'water' && !c.bridge ? (c.wet ? -0.22 : -0.3) : 0; }

  function draw(dt, time) {
    // dog
    if (dog.speed > 0.2) dog.heading = angLerp(dog.heading, Math.atan2(dog.vx, dog.vz), Math.min(1, dt * 14));
    dog.y += (groundY(dog.x, dog.z) - dog.y) * Math.min(1, dt * 12);
    dog.hop = Math.max(0, dog.hop - dt);
    const dm = dog.model;
    dm.g.position.set(dog.x, dog.y + Math.sin(dog.hop / 0.3 * Math.PI) * 0.25 * (dog.hop > 0 ? 1 : 0), dog.z);
    dm.g.rotation.y = dog.heading;
    animate(dm, dog.speed, dt, time, 0.3, L.done ? 'happy' : '');
    dm.tail.rotation.y = Math.sin(time * (dog.speed > 0.3 ? 16 : 7)) * 0.5;
    const mkr = L.marker;
    mkr.visible = !!dog.target && mode === 'play';
    if (dog.target) { mkr.position.set(dog.target.x, groundY(dog.target.x, dog.target.z) + 0.03, dog.target.z); const s = 0.2 + Math.sin(time * 8) * 0.03; mkr.scale.set(s, s, s); }

    // animals
    L.animals.forEach(a => {
      const m = a.model;
      if (a.lost) {
        a.lostT += dt;
        if (a.how === 'void') { a.vy -= 14 * dt; a.y += a.vy * dt; a.x += a.vx * dt; a.z += a.vz * dt; m.g.rotation.x += dt * 5; }
        else { a.y += (-0.45 - a.y) * dt * 4; const s = Math.max(0.01, 1 - a.lostT / 1.6); m.g.scale.set(s, s, s); m.g.rotation.y += dt * 4; }
        if (a.lostT > 2.2) m.g.visible = false;
      } else {
        const v = Math.hypot(a.vx, a.vz);
        if (v > 0.25) a.heading = angLerp(a.heading, Math.atan2(a.vx, a.vz), Math.min(1, dt * 9));
        a.y += (groundY(a.x, a.z) - a.y) * Math.min(1, dt * 12);
        animate(m, v, dt, time, a.seed, a.home ? 'happy' : a.alert > 0 ? '' : 'graze');
        if (a.type === 'cow') m.tail.rotation.z = Math.sin(time * 3 + a.seed * 5) * 0.4;
      }
      m.g.position.set(a.x, a.y, a.z); m.g.rotation.y = a.heading;
    });

    // logs falling
    L.logs.forEach(lg => {
      if (lg.falling) { lg.vy -= 14 * dt; lg.y += lg.vy * dt; if (lg.y < -30) { lg.falling = false; lg.g.visible = false; } }
      lg.g.position.set(lg.x, lg.y, lg.z);
    });

    // world bits
    L.bones.forEach(b => {
      if (b.got) { b.fly += dt; b.g.position.y = 0.45 + b.fly * 2.5; const s = Math.max(0, 1 - b.fly * 1.6); b.g.scale.set(s, s, s); if (s <= 0) b.g.visible = false; }
      else if (!b.hidden) b.g.position.y = 0.45 + Math.sin(time * 3 + b.x) * 0.06;
      else if (Math.random() < dt * 0.35 && mode === 'play') puff('✨', b.x + (Math.random() - 0.5) * 0.5, 0.7, b.z + (Math.random() - 0.5) * 0.5, { vy: 0.3, life: 0.7, scale: 0.2 });
      b.g.rotation.y = time * 2.2;
    });
    if (L.upgrade) { L.upgrade.g.rotation.y = time * 1.5; L.upgrade.g.position.y = 0.42 + Math.sin(time * 2.5) * 0.07; }
    L.gates.forEach(g => { g.g.position.y += ((L.gatesOpen ? -0.62 : 0) - g.g.position.y) * Math.min(1, dt * 8); });
    L.plates.forEach(p => { p.g.position.y += ((p.down ? -0.07 : 0) - p.g.position.y) * Math.min(1, dt * 15); });
    if (L.lever) L.lever.arm.rotation.z += ((L.leverOn ? -0.6 : 0.6) - L.lever.arm.rotation.z) * Math.min(1, dt * 10);
    if (L.dam) L.dam.board.position.y += ((L.leverOn ? 0.2 : 0.75) - L.dam.board.position.y) * Math.min(1, dt * 6);
    L.waters.forEach(c => {
      const wm = c.waterMesh, t = c.wet ? 1 : 0.02;
      wm.scale.y += (0.24 * t - wm.scale.y) * Math.min(1, dt * 3);
      wm.position.y = -0.32 + wm.scale.y / 2 + (c.wet ? Math.sin(time * 2 + c.i + c.j) * 0.012 : 0);
      wm.visible = wm.scale.y > 0.012;
      if (c.falls) c.falls.forEach(f => { f.visible = wm.visible; f.scale.y = 3.2 * Math.min(1, wm.scale.y / 0.2); f.position.y = -0.1 - f.scale.y / 2; });
    });
    L.corns.forEach(c => {
      const g = c.cornMesh, t = c.corn === 2 ? 0.14 : 1;
      g.scale.y += (t - g.scale.y) * Math.min(1, dt * 10);
      g.rotation.z = c.corn === 1 ? Math.sin(time * 1.5 + c.i * 0.7 + c.j) * 0.05 : 0;
    });
    L.grid.forEach(row => row.forEach(c => {
      if (!c.bush) return;
      if (c.squash) { c.squash = Math.max(0, c.squash - dt * 5); const s = 0.25 + c.squash * 0.75; c.bush.scale.set(1 + (1 - s) * 0.3, s, 1 + (1 - s) * 0.3); if (c.squash === 0) c.squash = null; }
      else if (c.shake > 0) { c.shake -= dt; c.bush.rotation.z = Math.sin(c.shake * 40) * 0.12 * c.shake * 2; }
    }));
    L.regions.forEach(r => { r.sign.position.y = 1.5 + Math.sin(time * 2 + r.id) * 0.06; });

    // particles
    for (let n = particles.length - 1; n >= 0; n--) {
      const p = particles[n]; p.t += dt; p.vy -= p.g * dt;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      p.s.material.opacity = clamp(1.4 * (1 - p.t / p.life), 0, 1);
      if (p.t >= p.life) { world.remove(p.s); p.s.material.dispose(); particles.splice(n, 1); }
    }
    clouds.forEach(cl => { cl.position.x += cl.userData.v * dt; if (cl.position.x > 46) cl.position.x = -46; });

    // camera
    if (mode === 'menu') cam.azT += dt * 0.12;
    const ck = Math.min(1, dt * 10);
    cam.az += (cam.azT - cam.az) * ck; cam.el += (cam.elT - cam.el) * ck; cam.zoom += (cam.zoomT - cam.zoom) * ck;
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    const dist = cam.R / Math.sin(Math.min(vf, hf) / 2) * cam.zoom, ce = Math.cos(cam.el);
    camera.position.set(Math.sin(cam.az) * ce * dist, Math.sin(cam.el) * dist - 0.4, Math.cos(cam.az) * ce * dist);
    camera.lookAt(0, -0.4, 0);
  }

  // ------------------------------------------------------------------ HUD / flow
  function updateHud() {
    if (!L) return;
    const parts = [];
    ['sheep', 'pig', 'cow'].forEach(t => {
      const all = L.animals.filter(a => a.type === t); if (!all.length) return;
      parts.push('<span>' + SPEC[t].emoji + ' ' + all.filter(a => a.home && !a.lost).length + '/' + all.filter(a => !a.lost).length + '</span>');
    });
    if (L.bones.length) parts.push('<span>🦴 ' + L.bonesGot + '/' + L.bones.length + '</span>');
    if (L.lost) parts.push('<span class="lost">💔 ' + L.lost + '</span>');
    $('#counters').innerHTML = parts.join('');
    $('#lvlName').textContent = (L.idx + 1) + '. ' + L.def.name;
    $('#btnBark').classList.toggle('hidden', !Save.d.upgrades.bark);
    $('#btnWhistle').classList.toggle('hidden', !Save.d.upgrades.whistle);
  }
  function startLevel(idx) {
    idx = clamp(idx, 0, LEVELS.length - 1);
    Sfx.init();
    loadLevel(idx); mode = 'play'; show(null);
    Save.d.current = idx; Save.store();
    Sfx.music(L.def.music);
    const h = $('#hint'); h.textContent = L.def.hint; h.classList.remove('hidden');
    clearTimeout(startLevel.h); startLevel.h = setTimeout(() => h.classList.add('hidden'), 9000);
    $('#toast').classList.add('hidden');
    if (TEST) markTest();
  }
  function finish() {
    const win = L.done && !L.failed;
    mode = 'result';
    let paws = 0;
    if (win) {
      paws = 1 + (L.lost === 0 ? 1 : 0) + (L.bonesGot === L.bones.length ? 1 : 0);
      // checkpoint: every cleared pasture is saved straight away
      const old = Save.d.levels[L.idx] || { paws: 0, bones: 0 };
      Save.d.levels[L.idx] = { done: true, paws: Math.max(old.paws, paws), bones: Math.max(old.bones, L.bonesGot) };
      Save.d.unlocked = Math.max(Save.d.unlocked, Math.min(LEVELS.length, L.idx + 2));
      Save.d.current = Math.min(LEVELS.length - 1, L.idx + 1);
      Save.store();
    } else Sfx.play('lose');
    const last = L.idx === LEVELS.length - 1;
    $('#resTitle').textContent = win ? "That'll do!" : 'Oh dear…';
    $('#resPaws').innerHTML = win ? [0, 1, 2].map(n => '<span class="' + (n < paws ? 'on' : '') + '">🐾</span>').join('') : '🐑💨';
    $('#resText').textContent = !win ? 'Too many of the flock wandered off. Slow and steady, Pip!'
      : last ? 'The whole farm is tucked in. Pip has earned the comfiest spot by the fire. Thank you for playing!'
        : paws === 3 ? 'A perfect roundup — every animal safe and every bone found!'
          : L.lost ? 'Penned! (Though ' + L.lost + ' went on an unplanned adventure.)'
            : 'Everyone is home. There are still bones hiding out there…';
    $('#btnNext').classList.toggle('hidden', !win || last);
    show('result');
  }
  function buildLevelGrid() {
    const grid = $('#lvlGrid'); grid.innerHTML = '';
    let bones = 0;
    LEVELS.forEach((lv, i) => {
      const s = Save.d.levels[i], locked = !TEST && i >= Save.d.unlocked;
      if (s) bones += s.bones || 0;
      const b = document.createElement('button');
      b.className = 'lvl p' + (i % 4) + (locked ? ' locked' : '');
      b.innerHTML = '<em>' + (locked ? '🔒' : i + 1) + '</em><span>' + lv.name + '</span><i>' + [0, 1, 2].map(n => '<u class="' + (s && n < s.paws ? 'on' : '') + '">🐾</u>').join('') + '</i>';
      if (!locked) b.onclick = () => startLevel(i);
      grid.appendChild(b);
    });
    $('#boneTotal').textContent = '🦴 ' + bones + ' golden bones found';
  }
  function toMenu(name) {
    mode = 'menu'; Sfx.music('pastoral');
    if (name === 'levels') buildLevelGrid();
    show(name);
  }
  function openSettings(back) {
    settingsBack = back;
    $('#optTap').checked = Save.d.settings.tapMove; $('#optMusic').checked = Save.d.settings.music; $('#optSfx').checked = Save.d.settings.sfx;
    show('settings');
  }

  function doBark() {
    if (mode !== 'play' || !Save.d.upgrades.bark || L.barkCd > 0 || L.done) return;
    L.barkCd = 1.2; dog.hop = 0.3; Sfx.play('bark');
    puff('💥', dog.x, 0.9, dog.z, { vy: 0.4, life: 0.5, scale: 0.7 });
    L.animals.forEach(a => {
      if (a.lost || a.home) return;
      const dx = a.x - dog.x, dz = a.z - dog.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < 5) { const k = (1 - d / 5) * 7; a.vx += dx / d * k; a.vz += dz / d * k; a.alert = 1; a.calm = 0; a.boost = 0.5; a.eat = 0; }
    });
  }
  function doWhistle() {
    if (mode !== 'play' || !Save.d.upgrades.whistle || L.whistleCd > 0 || L.done) return;
    L.whistleCd = 5; Sfx.play('whistle');
    L.animals.forEach(a => { if (a.lost || a.home) return; a.calm = 3; a.vx = a.vz = 0; a.panic = 0; puff('🎵', a.x, a.model.headY + 0.4, a.z, { vy: 0.5, life: 1.2, scale: 0.3 }); });
  }

  // ------------------------------------------------------------------ input
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function groundAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: clamp(hit.x - world.position.x, -1, L.W + 1), z: clamp(hit.z - world.position.z, -1, L.H + 1) };
  }
  const ptrs = new Map();
  let drag = null, gest = null, orbit = null;
  function gestureState() {
    const p = Array.from(ptrs.values());
    const dx = p[1].x - p[0].x, dy = p[1].y - p[0].y;
    return { cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2, d: Math.hypot(dx, dy) || 1, a: Math.atan2(dy, dx) };
  }
  canvas.addEventListener('pointerdown', e => {
    Sfx.init();
    if (mode !== 'play') return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    $('#hint').classList.add('hidden');
    if (e.pointerType === 'mouse' && e.button !== 0) { orbit = { x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
    else { drag = null; dog.target = null; gest = gestureState(); }
  });
  canvas.addEventListener('pointermove', e => {
    if (orbit) {
      cam.azT -= (e.clientX - orbit.x) * 0.008; cam.elT = clamp(cam.elT + (e.clientY - orbit.y) * 0.006, 0.12, 1.45);
      orbit.x = e.clientX; orbit.y = e.clientY; return;
    }
    const p = ptrs.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size >= 2) {
      const g = gestureState();
      if (gest) {
        cam.zoomT = clamp(cam.zoomT * gest.d / g.d, 0.35, 1.7);
        let da = g.a - gest.a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
        cam.azT -= da + (g.cx - gest.cx) * 0.007;
        // two fingers up = camera lower, two fingers down = camera higher
        cam.elT = clamp(cam.elT + (g.cy - gest.cy) * 0.006, 0.12, 1.45);
      }
      gest = g;
    } else if (drag && drag.id === e.pointerId) {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
      if (drag.moved) { const t = groundAt(e.clientX, e.clientY); if (t) { dog.target = t; dog.sticky = false; } }
    }
  });
  function ptrUp(e) {
    if (orbit && e.pointerType === 'mouse') { orbit = null; return; }
    if (!ptrs.has(e.pointerId)) return;
    if (drag && drag.id === e.pointerId) {
      if (!drag.moved) {
        if (Save.d.settings.tapMove && e.type === 'pointerup') { const t = groundAt(e.clientX, e.clientY); if (t) { dog.target = t; dog.sticky = true; Sfx.play('yip'); } }
      } else if (Save.d.settings.tapMove) dog.sticky = true;   // keep trotting to the last spot
      else dog.target = null;                                   // finger lifted: Pip stops
      drag = null;
    }
    ptrs.delete(e.pointerId); gest = null;
  }
  canvas.addEventListener('pointerup', ptrUp);
  canvas.addEventListener('pointercancel', ptrUp);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); cam.zoomT = clamp(cam.zoomT * (e.deltaY > 0 ? 1.1 : 0.9), 0.35, 1.7); }, { passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault()));
  document.addEventListener('touchmove', e => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { doBark(); e.preventDefault(); }
    else if (e.code === 'KeyQ') cam.azT -= Math.PI / 4;
    else if (e.code === 'KeyE') cam.azT += Math.PI / 4;
    else if (e.code === 'KeyS' && mode === 'play') doWhistle();
    else if (e.code === 'Escape' && mode === 'play') { mode = 'paused'; show('pause'); }
  });

  const on = (id, fn) => $(id).addEventListener('click', () => { Sfx.init(); Sfx.play('pop'); fn(); });
  on('#btnPlay', () => startLevel(Math.min(Save.d.current, Save.d.unlocked - 1)));
  on('#btnLevels', () => toMenu('levels'));
  on('#btnSettings', () => openSettings('title'));
  on('#btnPSettings', () => openSettings('pause'));
  on('#btnPause', () => { mode = 'paused'; show('pause'); });
  on('#btnResume', () => { mode = 'play'; show(null); });
  on('#btnRestart', () => startLevel(L.idx));
  on('#btnQuit', () => toMenu('levels'));
  on('#btnNext', () => startLevel(L.idx + 1));
  on('#btnRetry', () => startLevel(L.idx));
  on('#btnResLevels', () => toMenu('levels'));
  on('#btnBark', doBark);
  on('#btnWhistle', doWhistle);
  on('#btnRotL', () => { cam.azT -= Math.PI / 4; });
  on('#btnRotR', () => { cam.azT += Math.PI / 4; });
  on('#btnView', () => { cam.azT = Math.round(cam.azT / (Math.PI * 2)) * Math.PI * 2 + Math.PI / 4; cam.elT = 0.6155; cam.zoomT = 1; });
  on('#btnReset', () => { if (confirm('Erase all progress, bones and upgrades?')) { Save.reset(); applySettings(); openSettings(settingsBack); if (TEST) markTest(); } });
  stage.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => {
    Sfx.play('pop');
    if ($('#settings').classList.contains('hidden')) { toMenu('title'); return; }
    if (settingsBack === 'pause') show('pause'); else toMenu('title');
  }));
  function applySettings() { Sfx.setMusic(Save.d.settings.music); Sfx.setSfx(Save.d.settings.sfx); }
  [['#optTap', 'tapMove'], ['#optMusic', 'music'], ['#optSfx', 'sfx']].forEach(p => $(p[0]).addEventListener('change', e => {
    Save.d.settings[p[1]] = e.target.checked; Save.store(); applySettings();
  }));
  applySettings();

  // ------------------------------------------------------------------ test side menu (test.html)
  function markTest() {
    const m = document.getElementById('testMenu'); if (!m) return;
    m.querySelectorAll('[data-lvl]').forEach(b => b.classList.toggle('cur', L && +b.dataset.lvl === L.idx && mode !== 'menu'));
    m.querySelectorAll('[data-upg]').forEach(b => b.classList.toggle('cur', !!Save.d.upgrades[b.dataset.upg]));
  }
  if (TEST) {
    const m = document.getElementById('testMenu');
    if (m) {
      m.innerHTML = '<h3>Levels</h3>' + LEVELS.map((lv, i) => '<button data-lvl="' + i + '">' + (i + 1) + '. ' + lv.name + '</button>').join('') +
        '<h3>Upgrades</h3>' + Object.keys(UPG).map(k => '<button data-upg="' + k + '">' + UPG[k].emoji + ' ' + k + '</button>').join('') +
        '<h3>Tools</h3><button data-act="win">Win level now</button><button data-act="fail">Fail level now</button><button data-act="unlock">Unlock all levels</button><button data-act="reset">Reset save</button><button data-act="title">Title screen</button>';
      m.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.lvl) startLevel(+b.dataset.lvl);
        else if (b.dataset.upg) { Save.d.upgrades[b.dataset.upg] = !Save.d.upgrades[b.dataset.upg]; Save.store(); updateHud(); }
        else if (b.dataset.act === 'win' && mode === 'play') { L.done = true; resultTimer = 0.3; Sfx.play('win'); }
        else if (b.dataset.act === 'fail' && mode === 'play') { L.failed = true; resultTimer = 0.3; }
        else if (b.dataset.act === 'unlock') { Save.d.unlocked = LEVELS.length; Save.store(); }
        else if (b.dataset.act === 'reset') { Save.reset(); applySettings(); updateHud(); }
        else if (b.dataset.act === 'title') toMenu('title');
        markTest();
      });
    }
  }

  // ------------------------------------------------------------------ main loop
  function resize() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);

  let lastT = performance.now(), acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    if (mode !== 'paused') {
      acc += dt; let n = 0;
      while (acc >= STEP && n < 5) { step(STEP); acc -= STEP; n++; }
      if (n === 5) acc = 0;
      if (mode === 'play' && (L.done || L.failed)) { resultTimer -= dt; if (resultTimer <= 0) finish(); }
    }
    draw(mode === 'paused' ? 0 : dt, now / 1000);
    renderer.render(scene, camera);
  }

  loadLevel(Math.min(Save.d.current, LEVELS.length - 1));
  resize();
  if (TEST) markTest();
  requestAnimationFrame(frame);

  window.Game = { startLevel, get L() { return L; }, get dog() { return dog; }, get mode() { return mode; }, Save, cam, step };
})();
