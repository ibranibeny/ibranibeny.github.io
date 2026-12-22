/* ============ El the Explorer — core, voice, music ============ */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.setAttribute('style', v);
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function shuffleNot(a, same) { let b = shuffle(a), n = 0; while (n++ < 20 && same(b)) b = shuffle(a); return b; }
const STOPS = D.stops, PRO = D.prologue;
const stopById = id => STOPS.find(s => s.id === id);
const stopIdx = id => STOPS.findIndex(s => s.id === id);

/* ---------- saved progress (this device only) ---------- */
const KEY = 'el-explorer-v1';
const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function defaults() {
  return { v: 1, name: '', proDone: false, mapIntro: false, stops: {}, attic: [], certAt: null, badges: [],
    settings: { music: true, vol: 0.55, sfx: true, voice: true, auto: true, slow: false, size: 'm', easy: false,
      calm: !!reduce, hl: true, breakMins: 15 } };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) { const d = defaults(); return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings || {}) }); }
  } catch (e) { /* private mode */ }
  return defaults();
}
let S = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
function st(id) { return S.stops[id] || (S.stops[id] = { stars: [0, 0, 0, 0, 0], next: 0, found: [], done: false, intro: false }); }
function unlocked(i) { return i === 0 ? S.proDone : !!(S.stops[STOPS[i - 1].id] || {}).done; }
function totalStars() { return STOPS.reduce((a, s) => a + st(s.id).stars.reduce((x, y) => x + y, 0), 0); }
function crystals() { return STOPS.filter(s => st(s.id).done).length; }
function foundCount() { return STOPS.reduce((a, s) => a + st(s.id).found.length, 0) + S.attic.length; }
const OBJ_TOTAL = STOPS.reduce((a, s) => a + s.objects.length, 0) + PRO.objects.length;

/* ---------- toast ---------- */
let toastT = 0;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

/* ---------- words for follow-along highlight ---------- */
function setSay(el, text) {
  el.innerHTML = '';
  String(text).split(/(\s+)/).forEach(tok => {
    if (!tok) return;
    if (/^\s+$/.test(tok)) el.append(document.createTextNode(tok));
    else el.append(h('span', { class: 'w' }, tok));
  });
}

/* ---------- Music + sound effects (Web Audio, made in code: no files) ---------- */
const Music = (() => {
  let ctx = null, master, mus, fx, timer = 0, theme = null, themeName = '', nextT = 0, step = 0, song = null, cont = [], noiseBuf = null, duckOn = false, birdT = 0;
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], pent: [0, 2, 4, 7, 9], pentmin: [0, 3, 5, 7, 10],
    phryg: [0, 1, 4, 5, 7, 8, 10], insen: [0, 1, 5, 7, 10], pelog: [0, 1, 3, 7, 8], dorian: [0, 2, 3, 5, 7, 9, 10] };
  const T = {
    title: { bpm: 104, m: 4, root: 60, sc: 'major', prog: [0, 4, 5, 3], lead: 'marimba', bass: 1, pad: 1, perc: 'shaker', seed: 7 },
    attic: { bpm: 76, m: 4, root: 65, sc: 'major', prog: [0, 5, 3, 4], lead: 'bell', bass: 0, pad: 1, perc: '', seed: 3, sparse: 1 },
    london: { bpm: 100, m: 4, root: 67, sc: 'major', prog: [0, 3, 4, 0], lead: 'bell', bass: 1, pad: 1, perc: 'tick', seed: 11 },
    paris: { bpm: 156, m: 3, root: 62, sc: 'minor', prog: [0, 3, 4, 0], lead: 'accordion', bass: 1, pad: 0, perc: '', seed: 5 },
    rome: { bpm: 108, m: 4, root: 57, sc: 'minor', prog: [0, 5, 6, 4], lead: 'mandolin', bass: 1, pad: 1, perc: '', seed: 13 },
    giza: { bpm: 96, m: 4, root: 64, sc: 'phryg', prog: [0, 1, 0, 6], lead: 'pluck', bass: 1, pad: 0, perc: 'drum', seed: 17 },
    kenya: { bpm: 112, m: 4, root: 60, sc: 'pent', prog: [0, 3, 4, 0], lead: 'marimba', bass: 1, pad: 0, perc: 'shaker', seed: 19 },
    india: { bpm: 88, m: 4, root: 62, sc: 'major', prog: [0, 0, 4, 0], lead: 'sitar', bass: 0, pad: 0, perc: 'tick', seed: 23, drone: 1 },
    china: { bpm: 92, m: 4, root: 67, sc: 'pent', prog: [0, 3, 4, 0], lead: 'pluck', bass: 1, pad: 1, perc: '', seed: 29 },
    japan: { bpm: 78, m: 4, root: 69, sc: 'insen', prog: [0, 0, 3, 0], lead: 'koto', bass: 0, pad: 1, perc: '', seed: 31, sparse: 1 },
    indonesia: { bpm: 84, m: 4, root: 64, sc: 'pelog', prog: [0, 0, 0, 0], lead: 'gamelan', bass: 0, pad: 0, perc: 'gong', seed: 37 },
    australia: { bpm: 100, m: 4, root: 65, sc: 'major', prog: [0, 4, 5, 3], lead: 'pluck', bass: 1, pad: 1, perc: 'shaker', seed: 41, waves: 1 },
    amazon: { bpm: 96, m: 4, root: 57, sc: 'pentmin', prog: [0, 3, 4, 0], lead: 'marimba', bass: 1, pad: 1, perc: 'shaker', seed: 43, birds: 1 },
    space: { bpm: 108, m: 4, root: 62, sc: 'minor', prog: [0, 5, 3, 4], lead: 'synth', bass: 1, pad: 1, perc: '', seed: 47, arp: 1 },
    win: { bpm: 120, m: 4, root: 60, sc: 'major', prog: [0, 3, 4, 0], lead: 'bell', bass: 1, pad: 1, perc: 'shaker', seed: 53 },
    calm: { bpm: 60, m: 4, root: 60, sc: 'major', prog: [0, 5, 3, 4], lead: 'bell', bass: 0, pad: 1, perc: '', seed: 59, sparse: 1 }
  };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.connect(ctx.destination);
    mus = ctx.createGain(); mus.gain.value = 0; mus.connect(master);
    fx = ctx.createGain(); fx.gain.value = 0.55; fx.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function resume() { if (init() && ctx.state !== 'running') ctx.resume().catch(() => {}); }
  function level() { return S.settings.music ? (S.settings.calm ? 0.55 : 1) * S.settings.vol * 0.42 * (duckOn ? 0.32 : 1) : 0; }
  function setVol() { if (!ctx) return; const t = ctx.currentTime; mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(level(), t, 0.25); }
  function duck(on) { duckOn = on; setVol(); }
  function env(g, t, a, d, s, r, peak, len) {
    const p = g.gain; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a);
    p.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t + a + d);
    const e = t + Math.max(len || 0, a + d); p.setValueAtTime(Math.max(0.0001, peak * s), e);
    p.exponentialRampToValueAtTime(0.0001, e + r); return e + r;
  }
  function osc(type, f, t, stop, out, det) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(out); o.start(t); o.stop(stop + 0.05); return o; }
  function gain(v, out) { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; }
  function lp(f, q, out) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(out); return b; }
  const INST = {
    bell(t, f, d, v, out) { const g = gain(0, out); const e = env(g, t, 0.004, 1.3, 0.001, 0.1, 0.2 * v, 0); osc('sine', f, t, e, g); osc('sine', f * 2.01, t, e, gain(0.22, g)); osc('sine', f * 3.98, t, e, gain(0.06, g)); },
    marimba(t, f, d, v, out) { const g = gain(0, out); const e = env(g, t, 0.003, 0.42, 0.001, 0.05, 0.26 * v, 0); osc('sine', f, t, e, g); osc('sine', f * 3.99, t, Math.min(e, t + 0.12), gain(0.12, g)); },
    pluck(t, f, d, v, out) { const fl = lp(3200, 2, out); fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(500, t + 0.5); const g = gain(0, fl); const e = env(g, t, 0.003, 0.55, 0.05, 0.2, 0.24 * v, 0); osc('triangle', f, t, e, g); osc('sawtooth', f, t, e, gain(0.08, g)); },
    koto(t, f, d, v, out) { const fl = lp(2600, 3, out); fl.frequency.setValueAtTime(2600, t); fl.frequency.exponentialRampToValueAtTime(420, t + 0.9); const g = gain(0, fl); const e = env(g, t, 0.002, 0.9, 0.04, 0.3, 0.22 * v, 0); const o = osc('sawtooth', f * 0.985, t, e, g); o.frequency.linearRampToValueAtTime(f, t + 0.08); },
    accordion(t, f, d, v, out) { const fl = lp(1700, 1, out); const g = gain(0, fl); const e = env(g, t, 0.03, 0.1, 0.75, 0.08, 0.11 * v, d * 0.85); osc('sawtooth', f, t, e, g, -7); osc('sawtooth', f, t, e, g, 7); osc('square', f / 2, t, e, gain(0.25, g)); },
    mandolin(t, f, d, v, out) { const n = Math.max(1, Math.round(d / 0.11)); for (let i = 0; i < n; i++) INST.pluck(t + i * 0.11, f, 0.1, v * (i ? 0.6 : 1), out); },
    gamelan(t, f, d, v, out) { const g = gain(0, out); const e = env(g, t, 0.003, 2.2, 0.001, 0.2, 0.18 * v, 0); osc('sine', f, t, e, g); osc('sine', f * 2.76, t, e, gain(0.3, g)); osc('sine', f * 5.4, t, Math.min(e, t + 0.6), gain(0.12, g)); osc('sine', f * 1.003, t, e, gain(0.5, g)); },
    sitar(t, f, d, v, out) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = Math.min(4000, f * 3); b.Q.value = 2.5; b.connect(out); const g = gain(0, b); const e = env(g, t, 0.004, 0.9, 0.15, 0.3, 0.5 * v, d * 0.6); const o = osc('sawtooth', f * 0.96, t, e, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); },
    synth(t, f, d, v, out) { const fl = lp(2600, 6, out); fl.frequency.setValueAtTime(2600, t); fl.frequency.exponentialRampToValueAtTime(380, t + 0.35); const g = gain(0, fl); const e = env(g, t, 0.004, 0.25, 0.2, 0.12, 0.13 * v, 0); osc('square', f, t, e, g); osc('sawtooth', f * 1.005, t, e, gain(0.5, g)); },
    bass(t, f, d, v, out) { const g = gain(0, out); const e = env(g, t, 0.005, 0.35, 0.35, 0.12, 0.3 * v, d * 0.7); osc('triangle', f, t, e, g); },
    pad(t, fs, d, v, out) { const fl = lp(900, 0.7, out); const g = gain(0, fl); const e = env(g, t, 0.5, 0.4, 0.8, 0.9, 0.045 * v, d); fs.forEach((f, i) => { osc('sawtooth', f, t, e, g, i % 2 ? 6 : -6); osc('triangle', f, t, e, g); }); }
  };
  function noise(t, dur, type, f, q, v, out) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = gain(0, out); b.connect(g); s.connect(b); const e = env(g, t, 0.002, dur, 0.001, 0.02, v, 0); s.start(t); s.stop(e + 0.05); }
  const PERC = {
    tick(t, i, out) { const g = gain(0, out); const e = env(g, t, 0.001, 0.05, 0.001, 0.01, 0.1, 0); osc('sine', i % 2 ? 1250 : 1650, t, e, g); },
    shaker(t, i, out) { noise(t, 0.05, 'highpass', 6500, 0.7, i % 2 ? 0.05 : 0.09, out); },
    drum(t, i, out) { const g = gain(0, out); const e = env(g, t, 0.002, 0.28, 0.001, 0.02, 0.32, 0); const o = osc('sine', 150, t, e, g); o.frequency.exponentialRampToValueAtTime(48, t + 0.25); },
    gong(t, i, out) { INST.gamelan(t, 98, 2, 0.9, out); }
  };
  function rng(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
  function compose(th) {
    const r = rng(th.seed), sc = SCALES[th.sc], n = sc.length, spb = th.m * 2;
    const deg = (d) => th.root + sc[((d % n) + n) % n] + 12 * Math.floor(d / n);
    const pats4 = [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 1, 0, 1, 0, 1, 1, 0], [1, 0, 1, 1, 0, 1, 0, 0], [1, 0, 0, 0, 1, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 1]];
    const pats3 = [[1, 0, 1, 0, 1, 0], [1, 0, 0, 0, 1, 1], [1, 1, 1, 0, 1, 0], [1, 0, 1, 1, 1, 0]];
    const sparse = [[1, 0, 0, 0, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0]];
    const pats = th.sparse ? sparse : (th.m === 3 ? pats3 : pats4);
    const bars = []; let cur = 7;
    for (let b = 0; b < 4; b++) {
      const chord = th.prog[b % th.prog.length], pat = pats[Math.floor(r() * pats.length)], notes = [];
      for (let s = 0; s < spb; s++) {
        if (!pat[s]) { notes.push(null); continue; }
        const strong = s % (th.m === 3 ? 2 : 4) === 0;
        if (strong) { const ct = [chord, chord + 2, chord + 4].map(x => x + n); let best = ct[0]; ct.forEach(c => { if (Math.abs(c - cur) < Math.abs(best - cur)) best = c; }); cur = best; }
        else cur += [-2, -1, -1, 1, 1, 2][Math.floor(r() * 6)];
        cur = Math.max(n - 2, Math.min(2 * n + 2, cur));
        notes.push(cur);
      }
      bars.push({ chord, notes });
    }
    // phrase 2 = phrase 1 with a new ending on the home note
    const b2 = bars.map((b, i) => ({ chord: b.chord, notes: b.notes.map((x, s) => (x == null ? null : (i === 3 && s >= spb - 4 ? null : x + (i % 2 && s % 3 === 1 ? 1 : 0)))) }));
    b2[3].notes[spb - 4] = n + 0 + 0; b2[3].notes[0] = b2[3].notes[0] == null ? n + 2 : b2[3].notes[0];
    return { bars: bars.concat(b2), deg, spb };
  }
  function schedule(t, i) {
    const th = theme, sp = song, bar = Math.floor(i / sp.spb) % sp.bars.length, s = i % sp.spb, B = sp.bars[bar], dur = 60 / th.bpm / 2;
    const note = B.notes[s];
    if (note != null) { let len = 1; while (s + len < sp.spb && B.notes[s + len] == null && len < 4) len++; INST[th.lead](t, mtof(sp.deg(note)), dur * len, 0.9 + Math.random() * 0.1, mus); }
    const root = sp.deg(B.chord) - 12;
    if (th.bass && (s === 0 || (th.m === 4 && s === 4))) INST.bass(t, mtof(root - 12), dur * 3, 1, mus);
    if (th.pad && s === 0) INST.pad(t, [mtof(sp.deg(B.chord)), mtof(sp.deg(B.chord + 2)), mtof(sp.deg(B.chord + 4))], dur * sp.spb, 1, mus);
    if (th.arp && s % 1 === 0) { const ns = [B.chord, B.chord + 2, B.chord + 4, B.chord + 7]; INST.synth(t, mtof(sp.deg(ns[s % 4]) + 12), dur, 0.35, mus); }
    if (th.perc === 'tick' && s % 2 === 0) PERC.tick(t, s / 2, mus);
    if (th.perc === 'shaker') PERC.shaker(t, s, mus);
    if (th.perc === 'drum' && (s === 0 || s === 5)) PERC.drum(t, s, mus);
    if (th.perc === 'gong' && s === 0 && bar % 2 === 0) PERC.gong(t, s, mus);
  }
  function tick() {
    if (!ctx || !theme) return;
    const dur = 60 / theme.bpm / 2;
    while (nextT < ctx.currentTime + 0.15) { schedule(nextT, step); nextT += dur; step++; }
    if (theme.birds && ctx.currentTime > birdT) { birdT = ctx.currentTime + 3 + Math.random() * 5; const t = ctx.currentTime + 0.05, f = 1800 + Math.random() * 1600; const g = gain(0, mus); const e = env(g, t, 0.01, 0.12, 0.001, 0.02, 0.05, 0); const o = osc('sine', f, t, e, g); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08); }
  }
  function stopCont() { cont.forEach(n => { try { n.stop(); } catch (e) { /* done */ } }); cont = []; }
  function startCont(th) {
    const t = ctx.currentTime;
    if (th.waves) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = lp(500, 0.5, mus); const g = gain(0.05, f); s.connect(g); const l = ctx.createOscillator(); l.frequency.value = 0.12; const lg = gain(0.04, g.gain); l.connect(lg); s.start(t); l.start(t); cont.push(s, l); }
    if (th.drone) { const f = lp(700, 0.8, mus); const g = gain(0.035, f); [0, 7, 12].forEach(iv => cont.push(osc('sawtooth', mtof(th.root - 12 + iv), t, t + 3600, g))); }
  }
  function play(name) {
    if (!name || !T[name] || name === themeName) return;
    themeName = name;
    if (!init()) return;
    clearInterval(timer); stopCont();
    theme = T[name]; song = compose(theme); step = 0; nextT = ctx.currentTime + 0.12; birdT = ctx.currentTime + 2;
    const t = ctx.currentTime; mus.gain.cancelScheduledValues(t); mus.gain.setValueAtTime(0.0001, t); mus.gain.linearRampToValueAtTime(level() || 0.0001, t + 0.9);
    startCont(theme);
    timer = setInterval(tick, 30); tick();
  }
  function stop() { clearInterval(timer); timer = 0; stopCont(); themeName = ''; theme = null; if (ctx) { const t = ctx.currentTime; mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(0.0001, t, 0.1); } }
  function sfx(kind) {
    if (!S.settings.sfx || !init()) return;
    resume();
    const t = ctx.currentTime + 0.01, o = fx;
    const notes = (arr, inst, gap, v) => arr.forEach((m, i) => INST[inst](t + i * gap, mtof(m), gap * 1.5, v, o));
    switch (kind) {
      case 'tap': { const g = gain(0, o); const e = env(g, t, 0.001, 0.04, 0.001, 0.01, 0.12, 0); osc('sine', 880, t, e, g); break; }
      case 'good': notes([84, 91], 'bell', 0.11, 1.3); break;
      case 'try': { const g = gain(0, o); const e = env(g, t, 0.01, 0.25, 0.2, 0.1, 0.16, 0.15); const x = osc('triangle', 330, t, e, g); x.frequency.linearRampToValueAtTime(247, t + 0.25); break; }
      case 'star': notes([84, 88, 91, 96], 'bell', 0.07, 1); break;
      case 'crystal': notes([72, 76, 79, 84, 88, 91, 96], 'bell', 0.09, 1.2); INST.pad(t, [mtof(60), mtof(64), mtof(67)], 1.6, 2.2, o); break;
      case 'pop': { const g = gain(0, o); const e = env(g, t, 0.001, 0.09, 0.001, 0.01, 0.2, 0); const x = osc('sine', 500, t, e, g); x.frequency.exponentialRampToValueAtTime(1400, t + 0.08); break; }
      case 'whoosh': noise(t, 0.5, 'bandpass', 900, 0.8, 0.22, o); break;
      case 'cling': notes([91, 96, 103], 'bell', 0.06, 1.1); break;
      case 'page': noise(t, 0.16, 'bandpass', 2600, 0.6, 0.08, o); break;
      case 'fanfare': notes([72, 76, 79, 84], 'marimba', 0.12, 1.4); break;
    }
  }
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (S.settings.music || S.settings.sfx) ctx.resume().catch(() => {}); });
  return { play, stop, sfx, resume, setVol, duck, get name() { return themeName; } };
})();

/* ---------- Voice: MAI-Voice clips (inside this file, or one small file per clip on the web), device voice as backup ---------- */
const Voice = (() => {
  const a = new Audio(); a.preload = 'auto';
  const WEB = !!D.web;
  let bytes = null, token = 0, raf = 0, hlWords = null, cur = null;
  const urls = {}, pre = {};
  const canClip = (() => { try { return a.canPlayType('audio/webm; codecs="opus"') !== ''; } catch (e) { return false; } })();
  function decode() {
    if (WEB || bytes) return true;
    const el = document.getElementById('vb'); if (!el) return false;
    try { const bin = atob(el.textContent.trim()); const n = bin.length; bytes = new Uint8Array(n); for (let i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i); el.textContent = ''; return true; }
    catch (e) { return false; }
  }
  function url(id) {
    const m = D.vidx[id]; if (!m || !canClip) return null;
    if (WEB) return `${D.vbase}${id}.webm?v=${m.h || ''}`;
    if (!urls[id]) { if (!decode()) return null; urls[id] = URL.createObjectURL(new Blob([bytes.subarray(m.o, m.o + m.n)], { type: 'audio/webm' })); }
    return urls[id];
  }
  function prefetch(ids) {
    if (!WEB || !canClip || !S.settings.voice || !window.fetch) return;
    ids.forEach(id => { if (!id || pre[id] || !D.vidx[id]) return; pre[id] = 1; fetch(url(id)).catch(() => { pre[id] = 0; }); });
  }
  function clearHL() { if (hlWords) hlWords.forEach(w => w.classList.remove('hl')); hlWords = null; cancelAnimationFrame(raf); }
  function follow(el, dur) {
    clearHL(); if (!el || !S.settings.hl) return;
    const ws = Array.from(el.querySelectorAll('.w')); if (!ws.length) return;
    hlWords = ws; const cum = []; let tot = 0; ws.forEach(w => { tot += w.textContent.length + 1; cum.push(tot); });
    let last = -1;
    const loop = () => {
      const p = Math.min(1, Math.max(0, (a.currentTime - 0.07) / Math.max(0.4, (dur || a.duration || 1) - 0.2)));
      let i = cum.findIndex(c => c >= p * tot); if (i < 0) i = ws.length - 1;
      if (i !== last) { if (last >= 0) ws[last].classList.remove('hl'); ws[i].classList.add('hl'); last = i; }
      if (!a.paused && !a.ended) raf = requestAnimationFrame(loop); else if (last >= 0) ws[last].classList.remove('hl');
    };
    raf = requestAnimationFrame(loop);
  }
  function tts(text, tk) {
    return new Promise(res => {
      if (!('speechSynthesis' in window) || !text || tk !== token) return res();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = S.settings.slow ? 0.85 : 0.95;
      const v = speechSynthesis.getVoices().find(x => /^en(-|_)/i.test(x.lang)); if (v) u.voice = v;
      u.onend = u.onerror = () => res(); speechSynthesis.speak(u);
    });
  }
  function one(item, tk) {
    return new Promise(res => {
      if (tk !== token) return res();
      const src = url(item.id);
      if (!src) { tts(D.vtext[item.id], tk).then(res); return; }
      let done = false;
      const end = fallback => {
        if (done) return; done = true;
        a.removeEventListener('ended', onEnd); a.removeEventListener('error', onErr);
        if (cur && cur.end === end) cur = null;
        clearHL();
        if (fallback && tk === token) tts(D.vtext[item.id], tk).then(res); else res();
      };
      const onEnd = () => end(false), onErr = () => end(true);
      cur = { end };
      a.addEventListener('ended', onEnd); a.addEventListener('error', onErr);
      a.src = src; a.playbackRate = S.settings.slow ? 0.85 : 1;
      try { a.preservesPitch = true; a.webkitPreservesPitch = true; } catch (e) { /* old browser */ }
      const d = (D.vidx[item.id] || {}).d;
      const p = a.play();
      if (p && p.then) p.then(() => { if (!done) follow(item.el, d); }).catch(err => end(!(err && err.name === 'AbortError')));
      else follow(item.el, d);
    });
  }
  function stop() {
    token++;
    if (cur) { const c = cur; cur = null; c.end(false); }
    try { a.pause(); } catch (e) { /* ignore */ }
    clearHL(); if ('speechSynthesis' in window) speechSynthesis.cancel(); Music.duck(false);
  }
  async function seq(items, force) {
    stop(); const tk = token;
    if (!S.settings.voice) return;
    if (!force && !S.settings.auto) return;
    Music.duck(true);
    for (const it of items) { if (tk !== token) return; if (it.pause) { await new Promise(r => setTimeout(r, it.pause)); continue; } await one(it, tk); }
    if (tk === token) Music.duck(false);
  }
  return { seq, stop, say: (id, el, force) => seq([{ id, el }], force), decode, prefetch, canClip, el: a };
})();

/* ============ El the Explorer — screens and story flow ============ */
let screen = '', backTo = 'map';
function show(id) {
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === 'scr-' + id));
  if (screen && screen !== id && screen !== 'pass') backTo = screen;
  screen = id;
  $('#toast').classList.remove('on');
  updateTimer();
}
function applySettings() {
  const a = $('#app'), s = S.settings;
  a.classList.toggle('calm', !!s.calm); a.classList.toggle('easy', !!s.easy); a.classList.toggle('no-hl', !s.hl);
  a.classList.remove('size-l', 'size-xl'); if (s.size === 'l') a.classList.add('size-l'); if (s.size === 'xl') a.classList.add('size-xl');
  a.classList.toggle('show-timer', s.breakMins > 0);
  $$('[data-act=music]').forEach(b => { b.classList.toggle('off', !s.music); b.setAttribute('aria-pressed', s.music ? 'true' : 'false'); });
  Music.setVol();
}

/* ---------- session timer: shows time passing, suggests a break at a natural stop ---------- */
let sessionStart = Date.now(), sessionOn = false;
function updateTimer() {
  const m = S.settings.breakMins; if (!m) return;
  const p = Math.min(1, (Date.now() - sessionStart) / (m * 60000));
  $$('.timebar i').forEach(i => { i.style.width = (p * 100).toFixed(1) + '%'; });
}
setInterval(updateTimer, 10000);
function timeUp() { return S.settings.breakMins > 0 && Date.now() - sessionStart >= S.settings.breakMins * 60000; }
function holdButton(label, cls, ms, done) {
  const b = h('button', { class: 'btn ' + cls + ' hold' }, h('span', { class: 'fill' }), h('span', { style: 'position:relative' }, label));
  let t0 = 0, raf = 0;
  const fill = b.querySelector('.fill');
  const tick = () => { const p = Math.min(1, (Date.now() - t0) / ms); fill.style.width = p * 100 + '%'; if (p >= 1) { t0 = 0; done(); } else raf = requestAnimationFrame(tick); };
  const start = e => { e.preventDefault(); t0 = Date.now(); raf = requestAnimationFrame(tick); };
  const end = () => { cancelAnimationFrame(raf); t0 = 0; fill.style.width = '0'; };
  b.addEventListener('pointerdown', start); b.addEventListener('pointerup', end); b.addEventListener('pointerleave', end); b.addEventListener('pointercancel', end);
  b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !t0) start(e); });
  b.addEventListener('keyup', end);
  return b;
}
function restCheck(cont) {
  if (!timeUp()) { cont(); return; }
  Voice.say('ui_timeup', null, true);
  openSheet(sh => {
    sh.append(h('h3', null, 'Time for a real-world break! 🌳'),
      h('img', { src: IMG.pip, alt: '', class: 'pipbob', style: 'width:120px;display:block;margin:4px auto' }),
      h('p', { class: 'obj-text' }, `You've explored for ${S.settings.breakMins} minutes. Stretch, get a drink of water, or play outside. Your progress is saved!`),
      h('div', { class: 'acts' },
        h('button', { class: 'btn go', onclick: () => { closeSheet(); sessionStart = Date.now(); Music.stop(); show('title'); } }, '🌳 Take a break'),
        holdButton('Grown-up: hold for 5 more minutes', 'alt small', 1500, () => { sessionStart = Date.now() - (S.settings.breakMins - 5) * 60000; closeSheet(); cont(); })));
  }, { lock: true });
}

/* ---------- modal sheet ---------- */
let sheetLock = false, sheetOnClose = null;
function openSheet(build, opts) {
  const sh = $('#sheet'); sh.innerHTML = ''; sheetLock = !!(opts && opts.lock); sheetOnClose = (opts && opts.onClose) || null;
  if (!sheetLock) sh.append(h('button', { class: 'ibtn x', 'aria-label': 'Close', onclick: closeSheet }, '✕'));
  build(sh); $('#modal').classList.add('on');
  const f = sh.querySelector('button:not(.x), [tabindex]'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 60);
}
function closeSheet() { $('#modal').classList.remove('on'); $('#sheet').innerHTML = ''; const c = sheetOnClose; sheetOnClose = null; if (c) c(); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !sheetLock) { Voice.stop(); closeSheet(); } });

/* ---------- settings + grown-ups ---------- */
function tog(label, sub, key, after) {
  const b = h('button', { class: 'tog', role: 'switch', 'aria-checked': S.settings[key] ? 'true' : 'false', 'aria-label': label });
  b.addEventListener('click', () => { S.settings[key] = !S.settings[key]; b.setAttribute('aria-checked', S.settings[key] ? 'true' : 'false'); save(); applySettings(); Music.sfx('tap'); if (after) after(); });
  return h('div', { class: 'setrow' }, h('div', { class: 'lbl' }, label, sub ? h('small', null, sub) : null), b);
}
function seg(label, key, opts) {
  const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  opts.forEach(([v, t]) => wrap.append(h('button', { 'aria-pressed': S.settings[key] === v ? 'true' : 'false', onclick: e => { S.settings[key] = v; save(); applySettings(); Music.sfx('tap'); $$('button', wrap).forEach(x => x.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); } }, t)));
  return h('div', { class: 'setrow' }, h('div', { class: 'lbl' }, label), wrap);
}
function openSettings() {
  openSheet(sh => {
    const vol = h('input', { type: 'range', class: 'vol', min: '0', max: '1', step: '0.05', value: String(S.settings.vol), 'aria-label': 'Music volume' });
    vol.addEventListener('input', () => { S.settings.vol = +vol.value; Music.setVol(); }); vol.addEventListener('change', save);
    sh.append(h('h3', null, '⚙️ Settings'),
      tog('🎵 Music', 'Gentle background tunes for each place', 'music', () => { if (S.settings.music) Music.resume(); }),
      h('div', { class: 'setrow' }, h('div', { class: 'lbl' }, '🔉 Music volume'), vol),
      tog('🔔 Sound effects', 'Dings and sparkles', 'sfx'),
      tog('🗣️ Voices', 'MAI-Voice narrators read everything', 'voice', () => { if (!S.settings.voice) Voice.stop(); }),
      tog('▶️ Read aloud automatically', 'Turn off to tap 🔊 when you want', 'auto'),
      tog('🐢 Slower voices', 'Speak a little slower', 'slow'),
      tog('✨ Follow-along highlight', 'Highlights each word as it is read', 'hl'),
      seg('🔤 Text size', 'size', [['m', 'A'], ['l', 'A+'], ['xl', 'A++']]),
      tog('📖 Easy-read font', 'Plain letters with extra spacing', 'easy'),
      tog('🌙 Calm mode', 'Less movement on screen, softer music', 'calm'),
      h('div', { class: 'acts' }, h('button', { class: 'btn alt small', onclick: openGrownups }, '👪 For grown-ups')));
  });
}
function openGrownups() {
  openSheet(sh => {
    const done = crystals();
    sh.append(h('h3', null, '👪 For grown-ups'),
      h('div', { class: 'chips' },
        h('span', { class: 'chip' }, `💎 ${done} / 12 places`), h('span', { class: 'chip' }, `⭐ ${totalStars()} / 180 stars`),
        h('span', { class: 'chip' }, `🔎 ${foundCount()} / ${OBJ_TOTAL} objects`),
        h('span', { class: 'chip' }, `✅ ${STOPS.reduce((a, s) => a + st(s.id).stars.filter(x => x > 0).length, 0)} / 60 challenges`)),
      seg('⏳ Break reminder', 'breakMins', [[0, 'Off'], [10, '10m'], [15, '15m'], [20, '20m'], [30, '30m']]),
      h('div', { class: 'note' }, h('b', null, 'How it is designed. '),
        'Short chunks (5 quick challenges per place), one step on screen at a time, instant friendly feedback, hints instead of penalties, a movement and breathing break after every place, a visible session timer with a gentle stop, and calm, flash-free animation. ',
        'It is a learning game, not a treatment or a diagnosis tool.'),
      h('div', { class: 'note' }, h('b', null, 'Privacy. '), 'No accounts, no ads, no tracking and no internet needed. Progress and the optional first name are saved only in this browser on this device.'),
      h('div', { class: 'note' }, h('b', null, 'Voices. '), 'Narration was made with Microsoft MAI-Voice (Azure AI Speech) and is stored inside this file. If a device cannot play it, the device\'s own voice reads the text instead.'),
      h('div', { class: 'acts' }, holdButton('Hold to reset all progress', 'alt small', 2000, () => { const keep = S.settings; S = defaults(); S.settings = keep; save(); closeSheet(); toast('Progress reset'); show('title'); renderTitle(); })));
  });
}

/* ---------- title ---------- */
function renderTitle() {
  $('#cover').style.backgroundImage = `url(${IMG.cover})`;
  const any = S.proDone;
  $('#b-start').textContent = any ? '▶ Continue the adventure' : '▶ Start the adventure';
  $('#b-map').style.display = any ? '' : 'none'; $('#b-pass').style.display = any ? '' : 'none';
}
function firstTouch() { Music.resume(); Voice.decode(); }
$('#b-start').addEventListener('click', () => {
  firstTouch(); Music.sfx('tap'); if (!sessionOn) { sessionOn = true; sessionStart = Date.now(); }
  if (S.proDone) { openMap(); return; }
  if (!S.name) { show('name'); setSay($('#name-say'), "I'm Pip. What should I call you?"); Voice.say('ui_name', $('#name-say')); Music.play('attic'); return; }
  startPrologue();
});
$('#b-map').addEventListener('click', () => { firstTouch(); openMap(); });
$('#b-pass').addEventListener('click', () => { firstTouch(); openPassport(); });
$('#b-grown').addEventListener('click', () => { firstTouch(); openGrownups(); });
function nameDone(skip) { if (!skip) { const v = $('#name-in').value.trim().slice(0, 18); S.name = v; } if (!S.name) S.name = ''; save(); startPrologue(); }
$('#name-go').addEventListener('click', () => nameDone(false));
$('#name-skip').addEventListener('click', () => nameDone(true));
$('#name-in').addEventListener('keydown', e => { if (e.key === 'Enter') nameDone(false); });

/* ---------- comic player ---------- */
const SPR = { 'el:happy': 'el_happy', 'el:wow': 'el_wow', 'el:think': 'el_think', 'el:cheer': 'el_cheer', 'el': 'el_happy', 'pip': 'pip', 'rascal:grin': 'rascal_grin', 'rascal:sheepish': 'rascal_sheepish', 'rascal': 'rascal_grin' };
const AV = { el: [IMG.el_face, '50% 50%', 'cover'], pip: [IMG.pip, '50% 22%', '165%'], rascal: [IMG.rascal_grin, '58% 14%', '215%'] };
const C = { panels: [], ids: [], i: 0, scene: '', done: null };
function playComic(o) {
  Object.assign(C, o, { i: 0 }); show('comic'); Music.play(o.music);
  $('#c-t1').textContent = o.title; $('#c-t2').textContent = o.sub;
  $('#panel-img').src = IMG['scene_' + o.scene]; $('#panel-img').alt = o.alt || '';
  renderPanel();
}
function renderPanel() {
  const p = C.panels[C.i], calm = S.settings.calm;
  const [fx, fy, fz] = p.focus || [50, 50, 1];
  const img = $('#panel-img');
  img.style.transition = 'none'; img.style.objectPosition = `${fx}% ${fy}%`; img.style.transformOrigin = `${fx}% ${fy}%`; img.style.transform = `scale(${fz})`;
  void img.offsetWidth; img.style.transition = '';
  if (!calm) requestAnimationFrame(() => { img.style.transform = `scale(${(fz * 1.06).toFixed(3)})`; });
  // characters
  const box = $('#panel-chars'); box.innerHTML = '';
  const hasEl = p.chars.some(c => c.startsWith('el'));
  p.chars.forEach((c, k) => {
    const [who, side] = c.split('@'); const base = who.split(':')[0];
    const im = h('img', { src: IMG[SPR[who]], alt: '', class: `ch ${base} ${side} enter` });
    if (base === 'pip' && hasEl) im.classList.add('with-el');
    if (p.who === base) im.classList.add('speak'); else if (['el', 'pip', 'rascal'].includes(p.who)) im.classList.add('dim');
    im.style.animationDelay = (k * 0.12) + 's';
    box.append(im);
  });
  // sfx + letter
  const sfx = $('#panel-sfx'); sfx.classList.remove('on'); sfx.textContent = p.sfx || '';
  if (p.sfx) { void sfx.offsetWidth; sfx.classList.add('on'); Music.sfx(/CLING|SHIMMER|LIFTOFF/.test(p.sfx) ? 'cling' : 'whoosh'); } else Music.sfx('page');
  const let_ = $('#panel-letter'); let_.classList.toggle('on', !!p.letter); let_.textContent = p.letter ? p.text : '';
  // bubble
  const bub = $('#bubble'), who = p.who, cast = D.cast[who];
  const side = (p.chars.find(c => c.split(':')[0].split('@')[0] === who) || '@L').split('@')[1] || 'L';
  bub.className = 'bubble ' + (who === 'narrator' ? 'cap' : who === 'vj' ? 'cap vj' : side);
  $('#bub-who').textContent = who === 'vj' ? "📜 VJ's letter" : cast.name;
  const av = $('#bub-av');
  av.removeAttribute('style'); av.textContent = '';
  if (AV[who]) { av.style.backgroundImage = `url(${AV[who][0]})`; av.style.backgroundPosition = AV[who][1]; av.style.backgroundSize = AV[who][2]; }
  else { av.style.cssText = `background:${who === 'vj' ? '#fff8e1' : '#ffe27a'};display:grid;place-items:center;font-size:28px`; av.textContent = who === 'vj' ? '✉️' : '📖'; }
  setSay($('#bub-text'), p.text);
  $('#panel').setAttribute('aria-label', `Panel ${C.i + 1} of ${C.panels.length}`);
  // dots + buttons
  const dots = $('#c-dots'); dots.innerHTML = ''; C.panels.forEach((_, k) => dots.append(h('i', { class: k === C.i ? 'on' : '' })));
  $('#c-prev').disabled = C.i === 0; $('#c-prev').style.visibility = C.i === 0 ? 'hidden' : '';
  $('#c-next').textContent = C.i === C.panels.length - 1 ? (C.lastLabel || 'Continue ▶') : 'Next ▶';
  Voice.say(C.ids[C.i], $('#bub-text'));
  Voice.prefetch([C.ids[C.i + 1], C.ids[C.i + 2]]);
}
function comicNext() { Voice.stop(); if (C.i < C.panels.length - 1) { C.i++; renderPanel(); } else { const d = C.done; C.done = null; if (d) d(); } }
function comicPrev() { if (C.i > 0) { Voice.stop(); C.i--; renderPanel(); } }
$('#c-next').addEventListener('click', comicNext);
$('#c-prev').addEventListener('click', comicPrev);
$('#panel').addEventListener('click', comicNext);
$('#c-say').addEventListener('click', () => Voice.say(C.ids[C.i], $('#bub-text'), true));

/* ---------- gems ---------- */
function gemSVG(c, on, cls) {
  return `<svg class="${cls || 'gem'}" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 1 L22 9 L18 28 L6 28 L2 9 Z" fill="${on ? c : '#e5e7eb'}" stroke="#1b1530" stroke-width="2" stroke-linejoin="round"/><path d="M2 9 L22 9 M12 1 L8 9 L12 28 L16 9 Z" fill="none" stroke="rgba(27,21,48,.3)" stroke-width="1.1"/>${on ? '<path d="M6.5 6 L9.5 3.5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>' : ''}</svg>`;
}
function bigGem(c) {
  return `<svg class="crystal-big grow" viewBox="0 0 120 150" role="img" aria-label="Crystal"><defs><linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".75"/></linearGradient></defs>
  <path d="M60 4 L112 44 L92 142 L28 142 L8 44 Z" fill="url(#bg1)" stroke="#1b1530" stroke-width="6" stroke-linejoin="round"/>
  <path d="M8 44 L112 44 M60 4 L40 44 L60 142 L80 44 Z M28 142 L40 44 M92 142 L80 44" fill="none" stroke="rgba(27,21,48,.28)" stroke-width="3" stroke-linejoin="round"/>
  <path d="M30 26 L44 14" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="96" cy="22" r="5" fill="#fff"/><circle cx="18" cy="96" r="3.5" fill="#fff"/></svg>`;
}

/* ---------- world map ---------- */
const BADGE = { london: [-40, -34], paris: [-52, 22], rome: [10, -46] };
function mapSVG(mode, choices) {
  const M = D.map, W = M.w, H = M.h;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="World map"><defs>
    <linearGradient id="oc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cc0f5"/><stop offset="1" stop-color="#2a8bd3"/></linearGradient>
    <pattern id="wv" width="46" height="22" patternUnits="userSpaceOnUse"><path d="M2 12 q10 -7 20 0 t20 0" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.6"/></pattern></defs>
    <rect width="${W}" height="${H}" fill="url(#oc)"/><rect width="${W}" height="${H}" fill="url(#wv)"/>
    <path d="${M.land}" fill="#f7d794" stroke="#6b4423" stroke-width="1.4" stroke-linejoin="round"/>
    <line x1="0" x2="${W}" y1="${M.equator}" y2="${M.equator}" stroke="#fff" stroke-width="1.5" stroke-dasharray="7 7" opacity=".75"/>
    <text x="10" y="${M.equator - 5}" font-size="12" font-weight="800" fill="#fff" font-family="sans-serif">Equator</text>
    <g transform="translate(70 ${H - 70})" opacity=".9"><circle r="30" fill="rgba(255,255,255,.25)" stroke="#fff" stroke-width="2"/><path d="M0 -26 L6 0 L0 26 L-6 0 Z" fill="#fff"/><path d="M0 -26 L6 0 L-6 0 Z" fill="#ef4444"/><text y="-32" text-anchor="middle" font-size="13" font-weight="900" fill="#fff" font-family="sans-serif">N</text></g>`;
  if (mode === 'journey') {
    let d = ''; STOPS.forEach((st_, i) => { if (!i) return; const a = M.pins[STOPS[i - 1].id], b = M.pins[st_.id]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - Math.min(60, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.22);
      const doneSeg = st(STOPS[i - 1].id).done && st(st_.id).done; d += `<path d="M${a[0]} ${a[1]} Q${mx.toFixed(1)} ${my.toFixed(1)} ${b[0]} ${b[1]}" fill="none" stroke="${doneSeg ? '#ffd23f' : '#fff'}" stroke-width="${doneSeg ? 4 : 2.5}" stroke-dasharray="${doneSeg ? '0' : '6 7'}" stroke-linecap="round" opacity=".95"/>`; });
    s += d;
    const nextI = STOPS.findIndex((x, i) => unlocked(i) && !st(x.id).done);
    STOPS.forEach((x, i) => {
      const [px, py] = M.pins[x.id], [dx, dy] = BADGE[x.id] || [0, 0], bx = px + dx, by = py + dy, sd = st(x.id), open = unlocked(i);
      s += `<g class="pin" data-id="${x.id}" tabindex="0" role="button" aria-label="${esc(x.name)}, ${esc(x.country)}${sd.done ? ', done' : open ? ', open' : ', locked'}">`;
      if (dx || dy) s += `<line x1="${px}" y1="${py}" x2="${bx}" y2="${by}" stroke="#1b1530" stroke-width="2"/><circle cx="${px}" cy="${py}" r="4" fill="#1b1530"/>`;
      if (i === nextI) s += `<circle class="pulse" cx="${bx}" cy="${by}" r="25" fill="#ffd23f"/>`;
      s += `<circle cx="${bx}" cy="${by}" r="19" fill="${sd.done ? x.crystal.color : open ? '#fff' : '#cbd5e1'}" stroke="#1b1530" stroke-width="3.5"/>`;
      s += `<text x="${bx}" y="${by + 6.5}" text-anchor="middle" font-size="${sd.done ? 17 : 17}" font-weight="900" font-family="sans-serif" fill="#1b1530">${sd.done ? '✓' : open ? i + 1 : '🔒'}</text></g>`;
    });
    if (nextI >= 0) { const [px, py] = M.pins[STOPS[nextI].id], [dx, dy] = BADGE[STOPS[nextI].id] || [0, 0]; s += `<image href="${IMG.el_face}" x="${px + dx + 12}" y="${py + dy - 46}" width="34" height="34" clip-path="circle(17px)"/>`; }
  } else {
    choices.forEach((id, k) => { const [px, py] = M.pins[id]; s += `<g class="pinq" data-id="${id}" tabindex="0" role="button" aria-label="Place ${k + 1}"><circle cx="${px}" cy="${py}" r="30" fill="rgba(255,210,63,.35)"/><circle cx="${px}" cy="${py}" r="21" fill="#fff" stroke="#1b1530" stroke-width="4"/><text x="${px}" y="${py + 8}" text-anchor="middle" font-size="22" font-weight="900" font-family="sans-serif" fill="#1b1530">${k + 1}</text></g>`; });
  }
  return s + '</svg>';
}
function openMap() {
  restCheck(() => {
    show('map'); Music.play('title');
    const g = $('#m-gems'); g.innerHTML = STOPS.map(x => gemSVG(x.crystal.color, st(x.id).done)).join('');
    g.setAttribute('aria-label', `${crystals()} of 12 crystals collected`);
    $('#m-stars').textContent = `⭐ ${totalStars()} / 180`;
    const nextI = STOPS.findIndex((x, i) => unlocked(i) && !st(x.id).done);
    $('#m-sub').textContent = nextI < 0 ? (crystals() === 12 ? 'All 12 crystals found! 🎉' : 'Pick your next stop') : `Next: ${STOPS[nextI].name}`;
    $('#map-inner').innerHTML = mapSVG('journey');
    $$('#map-inner .pin').forEach(p => { const go = () => stopSheet(p.dataset.id); p.addEventListener('click', go); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
    const J = $('#journey'); J.innerHTML = '';
    STOPS.forEach((x, i) => {
      const sd = st(x.id), open = unlocked(i), stars = sd.stars.reduce((a, b) => a + b, 0);
      const c = h('button', { class: 'jcard' + (open ? '' : ' locked') + (i === nextI ? ' next' : ''), onclick: () => stopSheet(x.id) },
        h('span', { class: 'num', style: sd.done ? `background:${x.crystal.color}` : '' }, sd.done ? '✓' : open ? String(i + 1) : '🔒'),
        h('span', { class: 'flag', 'aria-hidden': 'true' }, x.flag),
        h('span', { class: 'info' }, h('div', { class: 'nm' }, `${x.name}`), h('div', { class: 'sb' }, `${x.country} · ${x.sicon} ${x.subject}`),
          h('div', { class: 'st' }, sd.done || stars ? '★'.repeat(Math.round(stars / 5)) + '☆'.repeat(3 - Math.round(stars / 5)) + `  ${stars}/15` : open ? 'Ready to explore!' : 'Locked')));
      J.append(c);
    });
    if (crystals() === 12) J.append(h('button', { class: 'jcard', style: 'background:#fef3c7', onclick: openCert }, h('span', { class: 'num' }, '🏅'), h('span', { class: 'info' }, h('div', { class: 'nm' }, 'My World Explorer certificate'), h('div', { class: 'sb' }, 'All 12 crystals collected!'))));
    // scroll the map so the next stop is in view on narrow screens
    const sc = $('#map-scroll'); if (nextI >= 0 && sc.scrollWidth > sc.clientWidth) { const x = D.map.pins[STOPS[nextI].id][0] / D.map.w * sc.scrollWidth; sc.scrollLeft = Math.max(0, x - sc.clientWidth / 2); }
    if (!S.mapIntro) { S.mapIntro = true; save(); Voice.say('ui_map'); }
  });
}
function stopSheet(id) {
  const i = stopIdx(id), x = STOPS[i], sd = st(id), open = unlocked(i);
  Music.sfx('tap');
  openSheet(sh => {
    sh.append(h('img', { class: 'thumb', src: IMG['scene_' + id], alt: '' }),
      h('h3', null, `${x.flag} ${x.name}, ${x.country}`),
      h('div', { class: 'chips' }, h('span', { class: 'chip' }, `${x.sicon} ${x.subject}`), h('span', { class: 'chip' }, gemSVGInline(x), ` ${x.crystal.name} crystal`),
        h('span', { class: 'chip' }, `🔎 ${sd.found.length}/${x.objects.length} objects`), h('span', { class: 'chip' }, `⭐ ${sd.stars.reduce((a, b) => a + b, 0)}/15`)));
    const acts = h('div', { class: 'acts' });
    if (!open) acts.append(h('p', { class: 'obj-text' }, `🔒 Wake the crystal in ${STOPS[i - 1].name} first to unlock this stop.`));
    else {
      if (!sd.intro) acts.append(h('button', { class: 'btn go', onclick: () => { closeSheet(); startStop(id); } }, '▶ Start this stop'));
      else if (!sd.done) acts.append(h('button', { class: 'btn go', onclick: () => { closeSheet(); startChallenges(id, Math.min(4, sd.next)); } }, `▶ Continue: challenge ${Math.min(5, sd.next + 1)} of 5`));
      else acts.append(h('button', { class: 'btn go', onclick: () => { closeSheet(); startChallenges(id, 0); } }, '🔁 Play the challenges again'));
      if (sd.intro) acts.append(h('button', { class: 'btn alt', onclick: () => { closeSheet(); openExplore(id); } }, '🔎 Explore the picture'),
        h('button', { class: 'btn alt', onclick: () => { closeSheet(); storyOnly(id); } }, '📖 Read the story again'));
    }
    sh.append(acts);
  });
}
function gemSVGInline(x) { const s = h('span', { html: gemSVG(x.crystal.color, true) }); s.style.display = 'inline-flex'; return s; }
function storyOnly(id) {
  const x = stopById(id), sd = st(id);
  const panels = x.intro.concat(sd.done ? x.outro : []), ids = x.intro.map((_, i) => `${id}_i${i}`).concat(sd.done ? x.outro.map((_, i) => `${id}_o${i}`) : []);
  playComic({ panels, ids, scene: id, music: x.music, title: `${x.flag} ${x.name}`, sub: `${x.sicon} ${x.subject}`, lastLabel: 'Back to map ▶', done: openMap });
}

/* ---------- stop flow ---------- */
function startStop(id) {
  const x = stopById(id);
  playComic({ panels: x.intro, ids: x.intro.map((_, i) => `${id}_i${i}`), scene: id, music: x.music, title: `${x.flag} ${x.name}`, sub: `${x.sicon} ${x.subject}`,
    lastLabel: 'Explore! ▶', done: () => { st(id).intro = true; save(); openExplore(id, true); } });
}
function startPrologue() {
  playComic({ panels: PRO.panels, ids: PRO.panels.map((_, i) => `pro_${i}`), scene: 'attic', music: 'attic', title: "VJ's attic", sub: '📜 The adventure begins',
    lastLabel: 'Explore the attic ▶', done: () => openExplore('attic', true) });
}

/* ============ El the Explorer — explore, challenges, rewards ============ */
/* ---------- explore: tap-to-learn hotspots on every scene ---------- */
const X = { id: '', objs: [], first: false };
function sceneData(id) { return id === 'attic' ? { name: "VJ's attic", flag: '🏠', objects: PRO.objects, music: 'attic' } : stopById(id); }
function foundList(id) { return id === 'attic' ? S.attic : st(id).found; }
function openExplore(id, first) {
  const x = sceneData(id); X.id = id; X.objs = x.objects; X.first = !!first;
  show('explore'); Music.play(x.music);
  $('#x-t1').textContent = `${x.flag} ${x.name}`;
  $('#x-img').src = IMG['scene_' + id]; $('#x-img').alt = `Picture of ${x.name}`;
  $('#x-go').textContent = id === 'attic' ? 'Open the world map 🗺️' : 'Start the challenges ▶';
  renderExplore();
  $('#x-wrap').scrollTop = 0;
  if (first) Voice.say('ui_explore');
  Voice.prefetch(X.objs.map(o => `o_${id}_${o.id}`).concat(['ui_explore_all']));
}
function renderExplore() {
  const sc = $('#x-scene'); $$('.hot', sc).forEach(e => e.remove());
  const found = foundList(X.id);
  X.objs.forEach(o => {
    const f = found.includes(o.id);
    const b = h('button', { class: 'hot' + (f ? ' found' : ''), style: `left:${o.m[0]}%;top:${o.m[1]}%`, 'aria-label': `${o.name}${f ? ' (discovered)' : ''}`, onclick: e => { e.stopPropagation(); openObject(X.id, o); } },
      f ? h('span', { 'aria-hidden': 'true' }, o.icon) : h('span', { class: 'q', 'aria-hidden': 'true' }, '?'));
    sc.append(b);
  });
  $('#x-count').textContent = `🔎 ${found.length} / ${X.objs.length} discovered` + (found.length === X.objs.length ? ' · Explorer badge! 🏅' : '');
  const chips = $('#x-chips'); chips.innerHTML = '';
  X.objs.forEach(o => { const f = found.includes(o.id); chips.append(h('button', { class: 'objchip' + (f ? ' found' : ''), 'aria-label': f ? o.name : 'Mystery object', onclick: () => openObject(X.id, o) }, h('span', { class: 'ic', 'aria-hidden': 'true' }, f ? o.icon : '❔'), f ? o.name : 'Mystery')); });
}
function cropStyle(sceneId, o) {
  const xs = o.r.map(r => r[0]), ys = o.r.map(r => r[1]), x2 = o.r.map(r => r[0] + r[2]), y2 = o.r.map(r => r[1] + r[3]);
  let x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...x2) - x, hh = Math.max(...y2) - y;
  const cx = x + w / 2, cy = y + hh / 2; w = Math.max(w, 30); hh = Math.max(hh, 20);
  const z = Math.min(100 / w, 100 / (hh * 1.95)) * 1.0; const sz = Math.max(100, z * 100);
  const px = Math.min(100, Math.max(0, (cx - 50 / (sz / 100)) / (100 - 100 / (sz / 100)) * 100)) || 50;
  const py = Math.min(100, Math.max(0, (cy - 50 / (sz / 100)) / (100 - 100 / (sz / 100)) * 100)) || 50;
  return `background-image:url(${IMG['scene_' + sceneId]});background-size:${sz.toFixed(0)}% auto;background-position:${px.toFixed(1)}% ${py.toFixed(1)}%`;
}
function openObject(sceneId, o) {
  Music.sfx('pop');
  const list = foundList(sceneId), isNew = !list.includes(o.id);
  if (isNew) { list.push(o.id); save(); }
  const all = list.length === sceneData(sceneId).objects.length;
  openSheet(sh => {
    const txt = h('p', { class: 'obj-text say' }); setSay(txt, o.text);
    sh.append(h('div', { class: 'obj-head' }, h('div', { class: 'obj-ic', 'aria-hidden': 'true' }, o.icon), h('div', null, h('h3', { style: 'margin:0' }, o.name), h('div', { class: 'obj-where' }, `${sceneData(sceneId).flag} ${sceneData(sceneId).name}`))),
      h('div', { class: 'obj-crop', role: 'img', 'aria-label': `Close-up of the ${o.name}`, style: cropStyle(sceneId, o) }),
      txt,
      h('div', { class: 'row-c' }, h('button', { class: 'ibtn', 'aria-label': 'Read aloud again', onclick: () => Voice.say(`o_${sceneId}_${o.id}`, txt, true) }, '🔊'),
        h('button', { class: 'btn go', onclick: () => { Voice.stop(); closeSheet(); } }, 'Got it! 👍')));
    const items = [{ id: `o_${sceneId}_${o.id}`, el: txt }];
    if (isNew && all) items.push({ pause: 400 }, { id: 'ui_explore_all' });
    Voice.seq(items);
  }, { onClose: () => { if (screen === 'explore') renderExplore(); if (isNew && all) { toast('🏅 Explorer badge: everything discovered here!'); Music.sfx('fanfare'); } } });
}
$('#x-go').addEventListener('click', () => {
  Voice.stop();
  if (X.id === 'attic') { S.proDone = true; save(); openMap(); return; }
  startChallenges(X.id, Math.min(4, st(X.id).done ? 0 : st(X.id).next));
});

/* ---------- challenges ---------- */
const KIND = { find: '🔎 Find it', mc: '🤔 Pick one', tf: '🧐 Fact or fib?', keypad: '🔢 Number puzzle', count: '🔢 Count them', clock: '🕰️ Tell the time',
  slider: '📏 Best guess', order: '🔢 Put in order', match: '🧩 Match them', sort: '🗂️ Sort them', scramble: '🔤 Unscramble', map: '🗺️ Map puzzle', memory: '🃏 Memory game' };
const PRAISE = [['ui_correct1', 'Brilliant!'], ['ui_correct2', 'You got it!'], ['ui_correct3', 'Super explorer!'], ['ui_correct4', "Hoo-hoo! That's right!"], ['ui_correct5', 'Amazing thinking!'], ['ui_correct6', 'Nailed it!']];
const OOPS = [['ui_wrong1', 'Not quite. Have another go!'], ['ui_wrong2', 'Ooh, so close! Try again.'], ['ui_wrong3', "Hmm, let's think about it again."]];
const Q = { id: '', n: 0, ch: null, miss: 0, locked: false, ui: null };
function startChallenges(id, n) { Q.id = id; Q.n = n || 0; restCheck(renderQ); }
function renderQ() {
  const x = stopById(Q.id), ch = x.challenges[Q.n];
  Q.ch = ch; Q.miss = 0; Q.locked = false; Q.ui = null; Q.key = null; Q.fbItems = null;
  show('chal'); Music.play(x.music);
  $('#q-t1').textContent = `${x.flag} ${x.name}`; $('#q-t2').textContent = `Challenge ${Q.n + 1} of 5 · ${x.sicon} ${x.subject}`;
  const pips = $('#q-pips'); pips.innerHTML = ''; pips.style.setProperty('--cr', x.crystal.color);
  for (let k = 0; k < 5; k++) pips.append(h('b', { class: k < Q.n ? 'done' : k === Q.n ? 'cur' : '' }));
  pips.setAttribute('aria-label', `Challenge ${Q.n + 1} of 5`);
  $('#q-pip').src = IMG.pip; $('#q-kind').textContent = KIND[ch.type] || 'Challenge';
  setSay($('#q-text'), ch.type === 'tf' ? ch.q : ch.q);
  $('#fb').classList.remove('on');
  const body = $('#q-body'); body.innerHTML = ''; body.className = 'q-body';
  Q.ui = (BUILD[ch.type] || BUILD.mc)(body, ch, x) || {};
  $('#q-wrap').scrollTop = 0;
  Voice.say(`q_${Q.id}_${Q.n}`, $('#q-text'));
  Voice.prefetch([`x_${Q.id}_${Q.n}`, `h_${Q.id}_${Q.n}`, `q_${Q.id}_${Q.n + 1}`].concat(PRAISE.map(p => p[0]), OOPS.map(p => p[0]), ['ui_reveal', 'ui_crystal']));
}
$('#q-say').addEventListener('click', () => Voice.say(`q_${Q.id}_${Q.n}`, $('#q-text'), true));
function starsFor(miss) { return miss === 0 ? 3 : miss === 1 ? 2 : 1; }
function fb(kind, title, text, stars, extra, btn, items) {
  const box = $('#fb-box'); box.className = 'fb ' + kind;
  $('#fb-icon').textContent = kind === 'good' ? '🎉' : kind === 'try' ? '💡' : '📘';
  $('#fb-title').textContent = title; $('#fb-stars').textContent = stars ? '⭐'.repeat(stars) : '';
  setSay($('#fb-text'), text); $('#fb-extra').textContent = extra || ''; $('#fb-extra').style.display = extra ? '' : 'none';
  $('#fb-btn').textContent = btn; $('#fb').classList.add('on');
  Q.fbItems = items; Voice.seq(items);
  setTimeout(() => $('#fb-btn').focus({ preventScroll: true }), 50);
}
function win(starsOverride) {
  if (Q.locked) return; Q.locked = true;
  const stars = starsOverride || starsFor(Q.miss), sd = st(Q.id);
  sd.stars[Q.n] = Math.max(sd.stars[Q.n] || 0, stars); sd.next = Math.max(sd.next, Q.n + 1); save();
  Music.sfx('good'); setTimeout(() => Music.sfx('star'), 260);
  const [pid, ptxt] = pick(PRAISE);
  fb('good', ptxt, Q.ch.explain, stars, '', Q.n < 4 ? 'Next ▶' : 'Wake the crystal! 💎',
    [{ id: pid }, { id: `x_${Q.id}_${Q.n}`, el: $('#fb-text') }]);
}
function oops(extra) {
  if (Q.locked) return;
  Q.miss++; Music.sfx('try');
  if (Q.miss >= 3) { reveal(); return; }
  const [pid, ptxt] = pick(OOPS);
  fb('try', ptxt, '💡 Hint: ' + Q.ch.hint, 0, extra, 'Try again', [{ id: pid }, { id: `h_${Q.id}_${Q.n}`, el: $('#fb-text') }]);
  Q.retry = true;
}
function reveal() {
  Q.locked = true; if (Q.ui.reveal) Q.ui.reveal();
  const sd = st(Q.id); sd.stars[Q.n] = Math.max(sd.stars[Q.n] || 0, 1); sd.next = Math.max(sd.next, Q.n + 1); save();
  fb('reveal', "Let's learn it together!", Q.ch.explain, 1, '', Q.n < 4 ? 'Next ▶' : 'Wake the crystal! 💎',
    [{ id: 'ui_reveal' }, { id: `x_${Q.id}_${Q.n}`, el: $('#fb-text') }]);
}
$('#fb-btn').addEventListener('click', () => {
  Voice.stop(); $('#fb').classList.remove('on');
  if (!Q.locked) { if (Q.ui.reset) Q.ui.reset(); return; }
  if (Q.n < 4) { Q.n++; restCheck(renderQ); } else finishStop(Q.id);
});
$('#fb-say').addEventListener('click', () => Voice.seq((Q.fbItems || []).filter(i => i.el), true));

function optButtons(body, opts, cls, onPick) {
  const grid = h('div', { class: 'opts ' + (opts.length === 2 ? 'c2' : 'c3') });
  const btns = opts.map((o, k) => h('button', { class: 'opt ' + (cls || ''), onclick: () => onPick(k, btns[k]) }, o[1] ? h('span', { class: 'em', 'aria-hidden': 'true' }, o[1]) : null, o[0]));
  btns.forEach(b => grid.append(b)); body.append(grid); return btns;
}
function sceneBox(body, id, tap) {
  const box = h('div', { class: 'qscene' + (tap ? ' tap' : '') }, h('img', { src: IMG['scene_' + id], alt: `Picture of ${stopById(id).name}` }));
  body.append(box); return box;
}
function inRect(px, py, r, pad) { return px >= r[0] - pad && px <= r[0] + r[2] + pad && py >= r[1] - pad && py <= r[1] + r[3] + pad; }
const BUILD = {
  mc(body, ch) {
    const order = shuffle(ch.options.map((o, k) => k));
    const btns = optButtons(body, order.map(k => ch.options[k]), ch.big ? 'bigletter' : '', (k, b) => {
      if (Q.locked) return;
      if (order[k] === ch.answer) { b.classList.add('good'); win(); } else { b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); oops(); }
    });
    return { reveal() { btns[order.indexOf(ch.answer)].classList.add('good'); } };
  },
  tf(body, ch) {
    const btns = optButtons(body, [['Fact', '✅'], ['Fib', '❌']], '', (k, b) => {
      if (Q.locked) return;
      if ((k === 0) === ch.answer) { b.classList.add('good'); win(); } else { b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); oops(); }
    });
    btns[0].classList.add('tf-f'); btns[1].classList.add('tf-x');
    return { reveal() { btns[ch.answer ? 0 : 1].classList.add('good'); } };
  },
  clock(body, ch) {
    const [hh, mm] = ch.time, ha = ((hh % 12) + mm / 60) * 30, ma = mm * 6;
    let nums = ''; for (let i = 1; i <= 12; i++) { const a = i * 30 * Math.PI / 180; nums += `<text x="${100 + 72 * Math.sin(a)}" y="${100 - 72 * Math.cos(a) + 8}" text-anchor="middle" font-size="22" font-weight="900" font-family="sans-serif" fill="#1b1530">${i}</text>`; }
    let ticks = ''; for (let i = 0; i < 60; i++) { const a = i * 6 * Math.PI / 180, r1 = i % 5 ? 86 : 82; ticks += `<line x1="${100 + r1 * Math.sin(a)}" y1="${100 - r1 * Math.cos(a)}" x2="${100 + 90 * Math.sin(a)}" y2="${100 - 90 * Math.cos(a)}" stroke="#1b1530" stroke-width="${i % 5 ? 1.5 : 3}"/>`; }
    body.append(h('div', { html: `<svg class="clockface" viewBox="0 0 200 200" role="img" aria-label="A clock face"><circle cx="100" cy="100" r="95" fill="#fffaf0" stroke="#1b1530" stroke-width="8"/>${ticks}${nums}
      <line x1="100" y1="100" x2="${100 + 46 * Math.sin(ha * Math.PI / 180)}" y2="${100 - 46 * Math.cos(ha * Math.PI / 180)}" stroke="#1b1530" stroke-width="9" stroke-linecap="round"/>
      <line x1="100" y1="100" x2="${100 + 74 * Math.sin(ma * Math.PI / 180)}" y2="${100 - 74 * Math.cos(ma * Math.PI / 180)}" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="100" r="7" fill="#1b1530"/></svg>` }));
    return BUILD.mc(body, ch);
  },
  find(body, ch, x) {
    const box = sceneBox(body, Q.id, true);
    const targets = x.objects.filter(o => ch.target.includes(o.id));
    box.addEventListener('click', e => {
      if (Q.locked) return;
      const r = box.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 100, py = (e.clientY - r.top) / r.height * 100;
      const hit = targets.some(o => o.r.some(rc => inRect(px, py, rc, 2.5)));
      const rp = h('span', { class: 'ripple' + (hit ? '' : ' bad'), style: `left:${px}%;top:${py}%` }); box.append(rp); setTimeout(() => rp.remove(), 700);
      if (hit) { showTargets(box, targets); win(); } else oops();
    });
    return { reveal() { showTargets(box, targets); } };
  },
  count(body, ch) { body.classList.add('split'); sceneBox(body, Q.id, false); const side = h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:12px' }); body.append(side); return BUILD.keypad(side, ch); },
  keypad(body, ch) {
    let val = '';
    const disp = h('div', { class: 'numdisp', 'aria-live': 'polite' }); const draw = () => { disp.innerHTML = ''; disp.append(val ? h('span', null, Number(val).toLocaleString('en-US')) : h('span', { class: 'ph' }, '?')); if (ch.unit) disp.append(h('span', { class: 'unit' }, ch.unit)); };
    draw();
    const pad = h('div', { class: 'keypad' });
    const press = k => { if (Q.locked) return; Music.sfx('tap'); if (k === 'del') val = val.slice(0, -1); else if (k === 'ok') { check(); return; } else if (val.length < 6) val = (val + k).replace(/^0+(?=\d)/, ''); draw(); };
    const check = () => { if (!val) { disp.classList.remove('shake'); void disp.offsetWidth; disp.classList.add('shake'); return; } const v = +val;
      if (v === ch.answer) win(); else { oops(v < ch.answer ? 'Your number is too small. Try a bigger one!' : 'Your number is too big. Try a smaller one!'); } };
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].forEach(k => pad.append(h('button', { class: 'key' + (k === 'ok' ? ' ok' : k === 'del' ? ' del' : ''), 'aria-label': k === 'del' ? 'Delete' : k === 'ok' ? 'Check my answer' : k, onclick: () => press(k) }, k === 'del' ? '⌫' : k === 'ok' ? '✔' : k)));
    body.append(disp, pad);
    Q.key = e => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') press('ok'); };
    return { reset() { val = ''; draw(); }, reveal() { val = String(ch.answer); draw(); disp.style.background = '#bbf7d0'; } };
  },
  slider(body, ch) {
    const mid = Math.round((ch.min + ch.max) / 2 / ch.step) * ch.step;
    const inp = h('input', { type: 'range', min: ch.min, max: ch.max, step: ch.step, value: mid, 'aria-label': 'Your guess' });
    const val = h('div', { class: 'val' }), tw = h('span', { class: 'tw', 'aria-hidden': 'true' }, '🗼');
    const upd = () => { val.textContent = `${(+inp.value).toLocaleString('en-US')} ${ch.unit}`; tw.style.transform = `scale(${0.6 + inp.value / ch.max * 1.9})`; };
    inp.addEventListener('input', upd); upd();
    const btn = h('button', { class: 'btn go', onclick: () => { if (Q.locked) return; const v = +inp.value; if (Math.abs(v - ch.answer) <= ch.tol) win(); else oops(v < ch.answer ? 'A bit higher!' : 'A bit lower!'); } }, 'Check my guess ✔');
    body.append(h('div', { class: 'slidebox' }, h('div', { class: 'tower-vis' }, h('span', { class: 'per', 'aria-hidden': 'true' }, '🧍'), tw), val, inp, h('div', { class: 'ends' }, h('span', null, `${ch.min} ${ch.unit}`), h('span', null, `${ch.max} ${ch.unit}`))), btn);
    return { reveal() { inp.value = ch.answer; upd(); } };
  },
  order(body, ch) {
    const n = ch.items.length, slots = [], placed = new Array(n).fill(null);
    const sl = h('div', { class: 'slots' }), pool = h('div', { class: 'pool' });
    for (let k = 0; k < n; k++) { const s = h('button', { class: 'slot', 'aria-label': `Place ${k + 1}`, onclick: () => unplace(k) }, h('span', { class: 'n' }, String(k + 1))); slots.push(s); sl.append(s); }
    const order = shuffleNot(ch.items.map((_, k) => k), a => a.every((v, i) => v === i));
    const tiles = {};
    order.forEach(k => { const t = h('button', { class: 'tile', onclick: () => place(k) }, h('span', { class: 'em', 'aria-hidden': 'true' }, ch.items[k][1]), ch.items[k][0]); tiles[k] = t; pool.append(t); });
    function drawSlot(k) { const s = slots[k]; s.className = 'slot' + (placed[k] != null ? ' filled' : ''); s.innerHTML = ''; s.append(h('span', { class: 'n' }, String(k + 1))); if (placed[k] != null) s.append(h('span', { class: 'em', 'aria-hidden': 'true' }, ch.items[placed[k]][1]), ch.items[placed[k]][0]); }
    function place(k) { if (Q.locked) return; const free = placed.indexOf(null); if (free < 0) return; Music.sfx('tap'); placed[free] = k; tiles[k].classList.add('used'); drawSlot(free); if (placed.indexOf(null) < 0) setTimeout(check, 250); }
    function unplace(i) { if (Q.locked || placed[i] == null) return; tiles[placed[i]].classList.remove('used'); placed[i] = null; drawSlot(i); }
    function check() {
      if (placed.every((v, i) => v === i)) { slots.forEach(s => s.classList.add('good')); win(); return; }
      placed.forEach((v, i) => { if (v !== i) slots[i].classList.add('bad'); });
      setTimeout(() => { placed.forEach((v, i) => { if (v !== i && v != null) { tiles[v].classList.remove('used'); placed[i] = null; } drawSlot(i); }); }, 900);
      oops('The red ones are in the wrong place.');
    }
    body.append(h('div', { class: 'obj-where' }, 'Tap them in order: first one goes in box 1.'), sl, pool);
    return { reveal() { for (let i = 0; i < n; i++) { if (placed[i] != null) tiles[placed[i]].classList.remove('used'); placed[i] = i; tiles[i].classList.add('used'); drawSlot(i); slots[i].classList.add('good'); } } };
  },
  match(body, ch) {
    const colors = ['#fde68a', '#bfdbfe', '#fbcfe8', '#bbf7d0'];
    const L = h('div', { class: 'col' }), R = h('div', { class: 'col' }); let sel = null, done = 0;
    const ls = ch.pairs.map((p, k) => h('button', { class: 'mitem', onclick: () => { if (Q.locked || ls[k].classList.contains('done')) return; Music.sfx('tap'); ls.forEach(b => b.classList.remove('sel')); sel = k; ls[k].classList.add('sel'); } }, p[0]));
    const rOrder = shuffleNot(ch.pairs.map((_, k) => k), a => a.every((v, i) => v === i));
    const rs = {};
    rOrder.forEach(k => { rs[k] = h('button', { class: 'mitem', onclick: () => tryPair(k) }, ch.pairs[k][1]); R.append(rs[k]); });
    ls.forEach(b => L.append(b));
    function tryPair(k) {
      if (Q.locked || rs[k].classList.contains('done')) return;
      if (sel == null) { toast('First tap something on the left 👈'); return; }
      if (sel === k) { const c = colors[done % colors.length]; [ls[k], rs[k]].forEach(b => { b.classList.remove('sel'); b.classList.add('done'); b.style.background = c; }); done++; sel = null; Music.sfx('pop'); if (done === ch.pairs.length) win(); }
      else { [ls[sel], rs[k]].forEach(b => { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }); ls[sel].classList.remove('sel'); sel = null; oops(); }
    }
    body.append(h('div', { class: 'obj-where' }, 'Tap one on the left, then its partner on the right.'), h('div', { class: 'match' }, L, R));
    return { reveal() { ch.pairs.forEach((_, k) => { [ls[k], rs[k]].forEach(b => { b.classList.add('done'); b.style.background = colors[k % colors.length]; }); }); } };
  },
  sort(body, ch) {
    let sel = null, left = ch.items.length;
    const bins = ch.buckets.map((b, k) => { const inn = h('div', { class: 'in' }); const el = h('button', { class: 'bucket', onclick: () => drop(k) }, h('div', { class: 'bh' }, h('span', { class: 'em', 'aria-hidden': 'true' }, b[1]), b[0]), inn); el._in = inn; return el; });
    const pool = h('div', { class: 'pool' });
    const items = shuffle(ch.items.map((it, k) => k)).map(k => { const it = ch.items[k]; const t = h('button', { class: 'tile', onclick: () => { if (Q.locked) return; Music.sfx('tap'); Object.values(tiles).forEach(x => x.classList.remove('sel')); sel = k; t.classList.add('sel'); bins.forEach(b => b.classList.add('pick')); } }, h('span', { class: 'em', 'aria-hidden': 'true' }, it[1]), it[0]); return [k, t]; });
    const tiles = Object.fromEntries(items); items.forEach(([, t]) => pool.append(t));
    function drop(b) {
      if (Q.locked) return;
      if (sel == null) { toast('First tap one of the cards 👇'); return; }
      const it = ch.items[sel], t = tiles[sel];
      bins.forEach(x => x.classList.remove('pick'));
      if (it[2] === b) { t.remove(); delete tiles[sel]; bins[b]._in.append(placedChip(it)); Music.sfx('pop'); sel = null; if (--left === 0) win(); }
      else { t.classList.remove('sel', 'shake'); void t.offsetWidth; t.classList.add('shake'); sel = null; oops(); }
    }
    body.append(h('div', { class: 'obj-where' }, 'Tap a card, then tap the box where it belongs.'), h('div', { class: 'buckets' }, bins), pool);
    function placedChip(it) { return h('span', { class: 'tile placed' }, h('span', { class: 'em', 'aria-hidden': 'true' }, it[1]), it[0]); }
    return { reveal() { Object.entries(tiles).forEach(([k, t]) => { t.remove(); bins[ch.items[k][2]]._in.append(placedChip(ch.items[k])); }); } };
  },
  scramble(body, ch) {
    const word = ch.word, n = word.length, got = [];
    const slots = h('div', { class: 'lslots' }), pool = h('div', { class: 'pool letters' });
    const sl = []; for (let i = 0; i < n; i++) { const s = h('button', { class: 'lslot', 'aria-label': `Letter ${i + 1}`, onclick: () => back(i) }); sl.push(s); slots.append(s); }
    const letters = (ch.shuffle || shuffleNot(word.split(''), a => a.join('') === word).join('')).split('');
    const tiles = letters.map((c, k) => h('button', { class: 'tile', onclick: () => add(k) }, c));
    tiles.forEach(t => pool.append(t));
    function draw() { sl.forEach((s, i) => { s.textContent = got[i] != null ? letters[got[i]] : ''; s.classList.toggle('filled', got[i] != null); }); }
    function add(k) { if (Q.locked || got.length >= n || got.includes(k)) return; Music.sfx('tap'); got.push(k); tiles[k].classList.add('used'); draw(); if (got.length === n) setTimeout(check, 250); }
    function back(i) { if (Q.locked || got[i] == null) return; const k = got.splice(i, 1)[0]; tiles[k].classList.remove('used'); draw(); }
    function check() { if (got.map(k => letters[k]).join('') === word) win(); else { slots.classList.remove('shake'); void slots.offsetWidth; slots.classList.add('shake'); setTimeout(() => { got.splice(0).forEach(k => tiles[k].classList.remove('used')); draw(); }, 600); oops(); } }
    body.append(slots, pool);
    return { reveal() { got.splice(0); tiles.forEach(t => t.classList.add('used')); word.split('').forEach((c, i) => { sl[i].textContent = c; sl[i].classList.add('filled'); sl[i].style.background = '#bbf7d0'; }); } };
  },
  map(body, ch) {
    const wrap = h('div', { class: 'mapq' }, h('div', { class: 'mapbox' }, h('div', { class: 'map-scroll' }, h('div', { class: 'map-inner', html: mapSVG('quiz', shuffle(ch.choices)) }))));
    body.append(wrap);
    const pins = $$('.pinq', wrap);
    pins.forEach(p => { const go = () => { if (Q.locked) return; const c = p.querySelector('circle:nth-of-type(2)'); if (p.dataset.id === ch.target) { c.setAttribute('fill', '#86efac'); win(); } else { c.setAttribute('fill', '#fecaca'); oops(); } }; p.addEventListener('click', go); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
    setTimeout(() => { const sc = $('.map-scroll', wrap); if (sc.scrollWidth > sc.clientWidth) { const xs = ch.choices.map(id => D.map.pins[id][0]); const cx = (Math.min(...xs) + Math.max(...xs)) / 2 / D.map.w * sc.scrollWidth; sc.scrollLeft = cx - sc.clientWidth / 2; } }, 30);
    return { reveal() { const p = pins.find(q => q.dataset.id === ch.target); if (p) p.querySelector('circle:nth-of-type(2)').setAttribute('fill', '#86efac'); } };
  },
  memory(body, ch) {
    const cards = shuffle(ch.pairs.concat(ch.pairs).map((p, k) => ({ e: p[0], l: p[1], k: k % ch.pairs.length })));
    const grid = h('div', { class: 'memory' }); let open = [], moves = 0, got = 0, busy = false; grid._cards = cards;
    const els = cards.map((c, i) => { const b = h('button', { class: 'card', 'aria-label': 'Hidden card', onclick: () => flip(i) }, h('span', { class: 'back', 'aria-hidden': 'true' }, '❓')); grid.append(b); return b; });
    function face(i, up) { const b = els[i], c = cards[i]; b.innerHTML = ''; if (up) { b.classList.add('up'); b.append(h('span', { 'aria-hidden': 'true' }, c.e), h('span', { class: 'lab' }, c.l)); b.setAttribute('aria-label', c.l); } else { b.classList.remove('up'); b.append(h('span', { class: 'back', 'aria-hidden': 'true' }, '❓')); b.setAttribute('aria-label', 'Hidden card'); } }
    function flip(i) {
      if (busy || Q.locked || open.includes(i) || els[i].classList.contains('got')) return;
      Music.sfx('tap'); face(i, true); open.push(i);
      if (open.length === 2) { moves++; const [a, b] = open; busy = true;
        if (cards[a].k === cards[b].k) { setTimeout(() => { els[a].classList.add('got'); els[b].classList.add('got'); Music.sfx('pop'); open = []; busy = false; if (++got === ch.pairs.length) win(moves <= 9 ? 3 : moves <= 13 ? 2 : 1); }, 350); }
        else setTimeout(() => { face(a, false); face(b, false); open = []; busy = false; }, 900); }
    }
    body.append(h('div', { class: 'obj-where' }, 'Flip two cards at a time to find the matching pairs.'), grid);
    return { reveal() { els.forEach((_, i) => { face(i, true); els[i].classList.add('got'); }); } };
  }
};
function showTargets(box, targets) { targets.forEach(o => o.r.forEach(rc => box.append(h('span', { class: 'target', style: `left:${rc[0]}%;top:${rc[1]}%;width:${rc[2]}%;height:${rc[3]}%` })))); }

/* ---------- crystal, outro, brain break ---------- */
function finishStop(id) {
  const x = stopById(id), sd = st(id), first = !sd.done;
  sd.done = true; save();
  show('crystal'); Music.play('win'); Music.sfx('crystal');
  $('#cr-gem').innerHTML = bigGem(x.crystal.color);
  $('#cr-title').textContent = `The ${x.crystal.name} crystal is awake!`;
  const stars = sd.stars.reduce((a, b) => a + b, 0);
  $('#cr-stars').textContent = '⭐'.repeat(Math.max(1, Math.round(stars / 5)));
  $('#cr-sub').textContent = `${stars} of 15 stars · ${crystals()} of 12 crystals collected`;
  const sp = $('#sparkles'); sp.innerHTML = '';
  if (!S.settings.calm) for (let i = 0; i < 40; i++) sp.append(h('i', { style: `left:${Math.random() * 100}%;top:-10px;background:${pick([x.crystal.color, '#ffd23f', '#fff', '#22d3ee'])};animation-delay:${(Math.random() * 1.2).toFixed(2)}s` }));
  Voice.say('ui_crystal');
  $('#cr-go').onclick = () => {
    Voice.stop();
    playComic({ panels: x.outro, ids: x.outro.map((_, i) => `${id}_o${i}`), scene: id, music: id === 'space' ? 'win' : x.music, title: `${x.flag} ${x.name}`, sub: `💎 ${x.crystal.name} crystal`,
      lastLabel: id === 'space' ? 'My certificate 🏅' : 'Brain break 🧠', done: () => { if (id === 'space') { S.certAt = S.certAt || new Date().toISOString(); save(); openCert(); } else brainBreak(); } });
  };
  if (!first) $('#cr-sub').textContent += ' · Replay complete!';
}
let brT = [];
function brainBreak() {
  show('break'); Music.play('calm');
  const w = $('#br-wrap'); brT.forEach(clearTimeout); brT = [];
  const at = (ms, f) => brT.push(setTimeout(f, ms));
  const steps = [];
  const ball = h('div', { class: 'breath', 'aria-live': 'polite' }, 'Ready…');
  w.innerHTML = ''; w.append(h('h2', { class: 'bigtitle' }, 'Breathe like a balloon'), ball, h('p', { class: 'tagline' }, 'Watch the bubble grow and shrink'));
  Voice.say('ui_break', null, true);
  let t = 3800;
  for (let k = 0; k < 3; k++) {
    at(t, () => { ball.className = 'breath in'; ball.textContent = 'Breathe in…'; Voice.say('ui_in', null, true); }); t += 4200;
    at(t, () => { ball.className = 'breath out'; ball.textContent = '…and out'; Voice.say('ui_out', null, true); }); t += 4200;
  }
  at(t, () => { w.innerHTML = ''; w.append(h('div', { class: 'bigemoji', 'aria-hidden': 'true' }, '🦒'), h('h2', { class: 'bigtitle' }, 'Stretch up tall!'), h('p', { class: 'tagline' }, 'Reach your hands to the sky')); Voice.say('ui_stretch', null, true); }); t += 7000;
  at(t, () => { w.innerHTML = ''; w.append(h('div', { class: 'bigemoji', 'aria-hidden': 'true' }, '🐶'), h('h2', { class: 'bigtitle' }, 'Shake it out!'), h('p', { class: 'tagline' }, 'Wiggle your hands like a wet puppy')); Voice.say('ui_shake', null, true); }); t += 6000;
  at(t, checkIn);
}
function checkIn() {
  brT.forEach(clearTimeout); brT = [];
  const w = $('#br-wrap'); w.innerHTML = '';
  w.append(h('img', { src: IMG.pip, alt: '', class: 'pipbob', style: 'width:130px' }), h('h2', { class: 'bigtitle' }, 'How is your brain feeling?'),
    h('div', { class: 'moods' },
      h('button', { class: 'mood', onclick: () => { Voice.stop(); openMap(); } }, h('span', { class: 'em', 'aria-hidden': 'true' }, '😃'), 'Ready for more!'),
      h('button', { class: 'mood', onclick: () => { Voice.stop(); openMap(); } }, h('span', { class: 'em', 'aria-hidden': 'true' }, '🙂'), 'Pretty good'),
      h('button', { class: 'mood', onclick: restNow }, h('span', { class: 'em', 'aria-hidden': 'true' }, '😴'), 'I need a rest')));
  Voice.say('ui_check', null, true);
}
function restNow() {
  const w = $('#br-wrap'); w.innerHTML = '';
  w.append(h('div', { class: 'bigemoji', 'aria-hidden': 'true' }, '🌙'), h('h2', { class: 'bigtitle' }, 'Great choice!'), h('p', { class: 'tagline' }, 'Your progress is saved. Come back anytime.'),
    h('button', { class: 'btn alt', onclick: () => { Voice.stop(); Music.stop(); renderTitle(); show('title'); } }, '🏠 Back to the start'));
  Voice.say('ui_rest', null, true);
}
$('#br-skip').addEventListener('click', () => { Voice.stop(); checkIn(); });

/* ---------- passport + certificate ---------- */
function openPassport() {
  show('pass'); Music.play('title');
  $('#p-sub').textContent = `${S.name ? S.name + ' · ' : ''}${crystals()} / 12 stamps`;
  const p = $('#p-scroll'); p.innerHTML = '';
  const grid = h('div', { class: 'pp-grid' });
  STOPS.forEach((x, i) => { const sd = st(x.id); grid.append(h('div', { class: 'stamp' + (sd.done ? '' : ' off'), style: `--c:${x.crystal.color};transform:rotate(${(i * 37 % 13) - 6}deg)` }, h('span', { class: 'fl', 'aria-hidden': 'true' }, x.flag), h('span', { class: 'nm' }, x.name), h('span', { class: 'sb2' }, sd.done ? `⭐ ${sd.stars.reduce((a, b) => a + b, 0)}/15` : 'Not yet'))); });
  p.append(h('div', { class: 'sect' }, h('h3', null, '🛂 Passport stamps'), grid,
    h('div', { class: 'chips', style: 'margin-top:12px;justify-content:center' }, h('span', { class: 'chip' }, `💎 ${crystals()} / 12 crystals`), h('span', { class: 'chip' }, `⭐ ${totalStars()} / 180 stars`), h('span', { class: 'chip' }, `🔎 ${foundCount()} / ${OBJ_TOTAL} objects`))));
  const j = h('div', { class: 'sect' }, h('h3', null, '📒 My object journal'), h('p', { class: 'obj-where' }, 'Tap anything you have discovered to hear about it again.'));
  [['attic', "VJ's attic", '🏠', PRO.objects]].concat(STOPS.map(x => [x.id, x.name, x.flag, x.objects])).forEach(([id, nm, fl, objs]) => {
    const found = foundList(id);
    const row = h('div', { class: 'chips' });
    objs.forEach(o => row.append(found.includes(o.id) ? h('button', { class: 'objchip found', onclick: () => openObject(id, o) }, h('span', { class: 'ic', 'aria-hidden': 'true' }, o.icon), o.name) : h('span', { class: 'chip dim' }, '❔ ???')));
    j.append(h('h4', null, `${fl} ${nm} · ${found.length}/${objs.length}`), row);
  });
  p.append(j);
  if (crystals() === 12) p.append(h('div', { style: 'text-align:center;margin:10px 0 20px' }, h('button', { class: 'btn go', onclick: openCert }, '🏅 My certificate')));
}
function openCert() {
  show('cert'); Music.play('win');
  const d = S.certAt ? new Date(S.certAt) : new Date();
  const c = $('#cert'); c.innerHTML = '';
  c.append(h('div', { class: 'tagline', style: 'transform:none' }, '🌍 El the Explorer'), h('h2', null, 'Official World Explorer'),
    h('p', { style: 'font-weight:700;margin:.4em 0' }, 'This certificate is proudly given to'), h('div', { class: 'who' }, S.name || 'Explorer'),
    h('p', { style: 'font-weight:700;line-height:1.5' }, `for visiting 12 amazing places, solving 60 challenges and waking all 12 Crystals of Wonder.`),
    h('div', { class: 'gemrow', html: STOPS.map(x => gemSVG(x.crystal.color, st(x.id).done)).join('') }),
    h('p', { style: 'font-weight:900' }, `⭐ ${totalStars()} stars · 🔎 ${foundCount()} objects discovered · ${d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`),
    h('div', { class: 'sprites' }, h('img', { src: IMG.el_cheer, alt: 'El cheering' }), h('img', { src: IMG.pip, alt: 'Pip the owl', style: 'height:70%' }), h('img', { src: IMG.rascal_grin, alt: 'Rascal the raccoon' })));
  if (crystals() === 12) Voice.say('ui_cert');
}
$('#cert-print').addEventListener('click', () => window.print());
$('#m-pass').addEventListener('click', () => { Voice.stop(); openPassport(); });

/* ---------- global buttons + keys ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'settings') { firstTouch(); openSettings(); }
  else if (a === 'music') { firstTouch(); S.settings.music = !S.settings.music; save(); applySettings(); toast(S.settings.music ? '🎵 Music on' : '🔇 Music off', 1200); }
  else if (a === 'map') { Voice.stop(); brT.forEach(clearTimeout); if (!S.proDone) { renderTitle(); show('title'); } else openMap(); }
  else if (a === 'title') { Voice.stop(); renderTitle(); show('title'); }
  else if (a === 'back') { Voice.stop(); if (backTo === 'title') { renderTitle(); show('title'); } else openMap(); }
});
document.addEventListener('keydown', e => {
  if ($('#modal').classList.contains('on')) { if (e.key === 'Escape' && !sheetLock) { Voice.stop(); closeSheet(); } return; }
  if (screen === 'comic') { if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { if (e.target.tagName !== 'BUTTON' || e.key === 'ArrowRight') { e.preventDefault(); comicNext(); } } else if (e.key === 'ArrowLeft') comicPrev(); }
  else if (screen === 'chal' && Q.key && !$('#fb').classList.contains('on') && (Q.ch.type === 'keypad' || Q.ch.type === 'count')) Q.key(e);
});

/* ---------- start ---------- */
applySettings(); renderTitle(); show('title');
$('#name-pip').src = IMG.pip;
window.addEventListener('load', () => { $('#loading').classList.add('hide'); setTimeout(() => Voice.decode(), 1200); });
setTimeout(() => $('#loading').classList.add('hide'), 2500);
window.EL = { get S() { return S; }, STOPS, Q, C, go: { openMap, startStop, startChallenges, openExplore, finishStop, brainBreak, openPassport, openCert, startPrologue }, Voice, Music, BUILD, save };
