/* That'll do! — tiny WebAudio synth: animal noises, effects and looping film-style tunes */
window.Sfx = (function () {
  'use strict';
  let ctx = null, out, mG, sG, nb;
  let musicOn = true, sfxOn = true;
  let timer = null, song = null, songName = null, step = 0, nextT = 0;
  const lastF = {};

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      mG = ctx.createGain(); mG.gain.value = musicOn ? 0.42 : 0; mG.connect(out);
      sG = ctx.createGain(); sG.gain.value = sfxOn ? 0.9 : 0; sG.connect(out);
      nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function osc(dest, type, f0, f1, t, dur, vol, o) {
    o = o || {};
    const os = ctx.createOscillator(), g = ctx.createGain();
    os.type = type;
    os.frequency.setValueAtTime(o.from || f0, t);
    if (o.from) os.frequency.exponentialRampToValueAtTime(f0, t + (o.glide || 0.12));
    if (f1 && f1 !== f0) os.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const a = o.attack || 0.012;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (o.hold) g.gain.setValueAtTime(vol, t + dur * o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = os;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.ff || 1000, t);
      if (o.ff1) f.frequency.exponentialRampToValueAtTime(o.ff1, t + dur);
      os.connect(f); node = f;
    }
    node.connect(g); g.connect(dest);
    if (o.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.vib; lg.gain.value = o.vibD || 6;
      l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    if (o.trem) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.trem; lg.gain.value = vol * 0.45;
      l.connect(lg); lg.connect(g.gain); l.start(t + a); l.stop(t + dur * 0.8);
    }
    os.start(t); os.stop(t + dur + 0.06);
  }

  function noise(dest, t, dur, vol, type, f0, f1, q) {
    const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0 || 1000, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  const rnd = (a, b) => a + Math.random() * (b - a);

  const FX = {
    baa(t) {
      const p = rnd(0.85, 1.2);
      osc(sG, 'sawtooth', 430 * p, 370 * p, t, rnd(0.4, 0.6), 0.16, { filter: 'bandpass', ff: 1150 * p, q: 2.2, trem: 9, attack: 0.03 });
    },
    oink(t) {
      const p = rnd(0.85, 1.15);
      for (let i = 0; i < 2; i++) {
        const tt = t + i * 0.13;
        osc(sG, 'sawtooth', 230 * p, 120 * p, tt, 0.11, 0.2, { filter: 'bandpass', ff: 800, q: 3 });
        noise(sG, tt, 0.09, 0.08, 'bandpass', 1400, 700, 2);
      }
    },
    moo(t) {
      const p = rnd(0.9, 1.1);
      osc(sG, 'sawtooth', 185 * p, 118 * p, t, 1.0, 0.22, { from: 140 * p, glide: 0.25, filter: 'lowpass', ff: 500, ff1: 900, q: 4, attack: 0.08, hold: 0.6 });
    },
    bark(t) {
      for (let i = 0; i < 2; i++) {
        const tt = t + i * 0.16;
        osc(sG, 'sawtooth', 560, 250, tt, 0.1, 0.25, { filter: 'bandpass', ff: 1100, q: 1.5 });
        noise(sG, tt, 0.08, 0.2, 'bandpass', 1800, 900, 1);
      }
    },
    yip(t) { osc(sG, 'triangle', 700, 1000, t, 0.09, 0.12); },
    bone(t) { [988, 1319, 1760].forEach((f, i) => osc(sG, 'sine', f, f, t + i * 0.07, 0.28, 0.16)); },
    secret(t) { [784, 988, 1175, 1568, 1976].forEach((f, i) => osc(sG, 'triangle', f, f, t + i * 0.06, 0.3, 0.14)); },
    upgrade(t) { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => osc(sG, 'square', f, f, t + i * 0.08, 0.35, 0.07, { filter: 'lowpass', ff: 2500 })); },
    home(t) { osc(sG, 'sine', 660, 660, t, 0.15, 0.14); osc(sG, 'sine', 990, 990, t + 0.1, 0.25, 0.14); },
    fall(t) { osc(sG, 'sine', 1300, 160, t, 0.9, 0.16, { vib: 7, vibD: 20 }); },
    splash(t) { noise(sG, t, 0.45, 0.35, 'lowpass', 2600, 350, 0.7); osc(sG, 'sine', 300, 90, t, 0.25, 0.15); },
    click(t) { osc(sG, 'square', 320, 200, t, 0.06, 0.12); noise(sG, t, 0.04, 0.12, 'highpass', 3000); },
    creak(t) { osc(sG, 'sawtooth', 90, 140, t, 0.5, 0.12, { filter: 'bandpass', ff: 600, q: 5, vib: 13, vibD: 14 }); },
    rustle(t) { noise(sG, t, 0.2, 0.1, 'highpass', 3500, 5000); },
    munch(t) { for (let i = 0; i < 3; i++) noise(sG, t + i * 0.1, 0.05, 0.14, 'bandpass', 900, 500, 2); },
    whistle(t) { osc(sG, 'sine', 1500, 2200, t, 0.22, 0.14); osc(sG, 'sine', 2200, 1650, t + 0.2, 0.35, 0.14, { vib: 6, vibD: 25 }); },
    thud(t) { osc(sG, 'sine', 140, 50, t, 0.18, 0.3); },
    pop(t) { osc(sG, 'sine', 500, 900, t, 0.07, 0.14); },
    panic(t) { osc(sG, 'square', 900, 1300, t, 0.1, 0.06); },
    win(t) { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => osc(sG, 'triangle', f, f, t + i * 0.12, 0.4, 0.2)); },
    lose(t) { [392, 370, 349, 262].forEach((f, i) => osc(sG, 'sawtooth', f, f * 0.97, t + i * 0.22, 0.4, 0.1, { filter: 'lowpass', ff: 900, vib: 5, vibD: 6 })); },
  };

  function play(name, delay) {
    if (!sfxOn || !init()) return;
    const f = FX[name]; if (f) f(ctx.currentTime + (delay || 0) + 0.005);
  }

  // ---------- music ----------
  const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function parse(str) {
    return str.trim().split(/\s+/).map(tok => {
      if (tok === '-') return null;
      if (tok === 'x' || tok === 's' || tok === 'k' || tok === 'n') return tok;
      const m = /^([a-g])([#b]?)(\d)$/.exec(tok);
      if (!m) return null;
      const midi = 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      return 440 * Math.pow(2, (midi - 69) / 12);
    });
  }
  const bars = arr => arr.reduce((a, s) => a.concat(parse(s)), []);

  const SONGS = {
    // gentle farmyard waltz-ish tune
    pastoral: {
      bpm: 92, tracks: [
        ['flute', bars([
          'e5 - g5 - c6 - g5 - a5 - g5 - e5 - - -',
          'd5 - f5 - a5 - f5 - g5 - e5 - d5 - - -',
          'e5 - g5 - c6 - e6 - d6 - c6 - a5 - - -',
          'g5 - e5 - d5 - e5 - c5 - - - - - - -'])],
        ['pluck', bars([
          'c3 - - - g3 - e3 - c3 - - - g3 - e3 -',
          'd3 - - - a3 - f3 - g2 - - - d3 - b2 -',
          'c3 - - - g3 - e3 - f3 - - - c3 - a2 -',
          'g2 - - - d3 - b2 - c3 - - - g2 - - -'])],
        ['perc', bars(['- - s - - - s - - - s - - - s -'])],
      ],
    },
    // dusty trail: clip-clop, twang and a lonesome whistle
    western: {
      bpm: 104, tracks: [
        ['whistle', bars([
          'a4 - - c5 e5 - - - d5 - c5 - a4 - - -',
          'g4 - - a4 c5 - - - a4 - - - - - - -',
          'a4 - - c5 e5 - - - g5 - e5 - d5 - - -',
          'e5 - d5 - c5 - a4 - a4 - - - - - - -'])],
        ['pluck', bars([
          'a2 - e3 a2 a2 - e3 - a2 - e3 a2 a2 - e3 -',
          'g2 - d3 g2 g2 - d3 - g2 - d3 g2 g2 - d3 -',
          'f2 - c3 f2 f2 - c3 - f2 - c3 f2 f2 - c3 -',
          'e2 - b2 e2 e2 - b2 - a2 - e3 a2 a2 - - -'])],
        ['perc', bars(['x - x x x - x x x - x x x - x x'])],
      ],
    },
    // flying-saucer theremin over blinking computer bleeps
    scifi: {
      bpm: 96, tracks: [
        ['theremin', bars([
          'd5 - - - - - a5 - - - - - g5 - - -',
          'f5 - - - - - e5 - - - - - - - - -',
          'd5 - - - - - c6 - - - - - a5 - - -',
          'bb5 - - - a5 - - - - - - - - - - -'])],
        ['bleep', bars([
          'd4 a4 d5 a4 d4 a4 d5 a4 d4 a4 d5 a4 d4 a4 d5 a4',
          'bb3 f4 bb4 f4 bb3 f4 bb4 f4 a3 e4 a4 e4 a3 e4 a4 e4',
          'd4 a4 d5 a4 d4 a4 d5 a4 f4 c5 f5 c5 f4 c5 f5 c5',
          'g3 d4 g4 d4 g3 d4 g4 d4 a3 e4 a4 e4 a3 e4 a4 e4'])],
        ['sub', bars([
          'd2 - - - - - - - - - - - - - - -',
          'bb1 - - - - - - - a1 - - - - - - -',
          'd2 - - - - - - - f2 - - - - - - -',
          'g1 - - - - - - - a1 - - - - - - -'])],
      ],
    },
    // sneaky caper: walking bass and finger snaps
    spy: {
      bpm: 116, tracks: [
        ['brass', bars([
          '- - - - e4 - - g4 - - e4 - - - - -',
          '- - - - e4 - - g4 - - bb4 - a4 - - -',
          '- - - - e4 - - g4 - - e4 - - - - -',
          '- - b4 - - bb4 - - a4 - - g4 - e4 - -'])],
        ['pluck', bars([
          'e2 - g2 - a2 - bb2 - b2 - bb2 - a2 - g2 -',
          'e2 - g2 - a2 - bb2 - b2 - d3 - b2 - g2 -'])],
        ['perc', bars(['- - - - n - - - - - - - n - - s'])],
      ],
    },
    // big-finish adventure march
    epic: {
      bpm: 112, tracks: [
        ['brass', bars([
          'c5 - - c5 g5 - - - f5 - e5 - d5 - - -',
          'c5 - - c5 a5 - - - g5 - - - - - - -',
          'f5 - - f5 e5 - - e5 d5 - - d5 c5 - - -',
          'd5 - e5 - c5 - - - - - - - g4 - g4 -'])],
        ['pluck', bars([
          'c3 - c3 - g2 - g2 - c3 - c3 - g2 - g2 -',
          'f2 - f2 - c3 - c3 - g2 - g2 - d3 - d3 -',
          'f2 - f2 - c3 - c3 - g2 - g2 - c3 - c3 -',
          'g2 - g2 - c3 - c3 - c3 - - - g2 - g2 -'])],
        ['perc', bars(['k - s s k - s - k - s s k s s s'])],
      ],
    },
  };

  function voice(inst, f, t, sd) {
    switch (inst) {
      case 'flute': osc(mG, 'triangle', f, f, t, sd * 2.6, 0.2, { attack: 0.04, vib: 5, vibD: 4, hold: 0.5 }); break;
      case 'whistle': osc(mG, 'sine', f * 2, f * 2, t, sd * 3.2, 0.14, { attack: 0.05, vib: 5.5, vibD: 10, hold: 0.6 }); break;
      case 'theremin': osc(mG, 'sine', f, f, t, sd * 7, 0.16, { attack: 0.1, vib: 6, vibD: 9, hold: 0.7, from: lastF.th || f, glide: 0.18 }); lastF.th = f; break;
      case 'pluck': osc(mG, 'sawtooth', f, f, t, sd * 2.2, 0.2, { filter: 'lowpass', ff: 2200, ff1: 300, q: 2 }); break;
      case 'bleep': osc(mG, 'square', f, f, t, sd * 0.8, 0.035, { filter: 'lowpass', ff: 3000 }); break;
      case 'brass': osc(mG, 'sawtooth', f, f, t, sd * 2.6, 0.13, { attack: 0.03, filter: 'lowpass', ff: 1700, q: 1, hold: 0.5 }); break;
      case 'sub': osc(mG, 'sine', f, f, t, sd * 8, 0.3, { attack: 0.05, hold: 0.7 }); break;
      case 'perc':
        if (f === 'x') osc(mG, 'sine', 950, 700, t, 0.05, 0.16);
        else if (f === 's') noise(mG, t, 0.06, 0.1, 'highpass', 5000);
        else if (f === 'k') osc(mG, 'sine', 130, 45, t, 0.16, 0.4);
        else if (f === 'n') noise(mG, t, 0.05, 0.25, 'bandpass', 2200, 1800, 3);
        break;
    }
  }

  function tick() {
    if (!ctx || !song) return;
    const sd = 60 / song.bpm / 4;
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.2) {
      for (const [inst, notes] of song.tracks) {
        const n = notes[step % notes.length];
        if (n) voice(inst, n, nextT, sd);
      }
      step++; nextT += sd;
    }
  }

  function music(name) {
    if (name === songName) return;
    songName = name; song = SONGS[name] || null; step = 0; nextT = 0;
    if (!timer) timer = setInterval(tick, 60);
  }

  return {
    init, play, music,
    setMusic(on) { musicOn = on; if (mG) mG.gain.value = on ? 0.42 : 0; },
    setSfx(on) { sfxOn = on; if (sG) sG.gain.value = on ? 0.9 : 0; },
    animal(type) { play(type === 'sheep' ? 'baa' : type === 'pig' ? 'oink' : 'moo'); },
  };
})();
