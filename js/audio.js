'use strict';
// 所有聲音都用 Web Audio API 即時合成，不使用任何音檔。
const Sound = (() => {
  let ac = null, master = null, sfx = null, music = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('sheepdream_muted') === '1'; } catch (e) { /* ignore */ }

  let musicTimer = null, loopStart = 0, evIdx = 0, EVENTS = null;
  let lastBaa = 0;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = 0.8; sfx.connect(master);
    music = ac.createGain(); music.gain.value = 0.16; music.connect(master);
    startMusic();
  }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, glideTo = null) {
    if (!ac) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    env(g, t, 0.01, vol, dur);
    o.connect(g); g.connect(sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  }

  // 「咩～」：鋸齒波 + 顫音 LFO + 兩個共振峰濾波器
  function baa(pitch = 1) {
    if (!ac) return;
    const now = ac.currentTime;
    if (now - lastBaa < 0.22) return;
    lastBaa = now;
    const t = now;
    const dur = 0.5 + Math.random() * 0.25;
    const base = (290 + Math.random() * 90) * pitch;
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * 1.12, t);
    o.frequency.linearRampToValueAtTime(base, t + 0.08);
    o.frequency.linearRampToValueAtTime(base * 0.9, t + dur);
    const lfo = ac.createOscillator(); lfo.frequency.value = 7 + Math.random() * 3;
    const lfoG = ac.createGain(); lfoG.gain.value = base * 0.07;
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 850 * pitch; f1.Q.value = 3;
    const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2300 * pitch; f2.Q.value = 5;
    const g2 = ac.createGain(); g2.gain.value = 0.45;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.04);
    g.gain.setValueAtTime(0.45, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f1); o.connect(f2); f2.connect(g2);
    f1.connect(g); g2.connect(g); g.connect(sfx);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  // 「汪汪！」
  function bark() {
    if (!ac) return;
    [0, 0.14].forEach((dt, i) => {
      const t = ac.currentTime + dt;
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(560 - i * 70, t);
      o.frequency.exponentialRampToValueAtTime(170, t + 0.11);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700;
      const g = ac.createGain(); env(g, t, 0.005, 0.55, 0.1);
      o.connect(f); f.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.16);
      const n = noise();
      const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1300; nf.Q.value = 1;
      const ng = ac.createGain(); env(ng, t, 0.003, 0.25, 0.07);
      n.connect(nf); nf.connect(ng); ng.connect(sfx); n.start(t); n.stop(t + 0.12);
    });
  }

  // 數羊音階：五聲音階一路往上
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
  function count(n) {
    if (!ac) return;
    const f = SCALE[(n - 1) % SCALE.length];
    tone(f, 0.6, 'triangle', 0.35);
    tone(f * 2, 0.35, 'sine', 0.12, 0.03);
    tone(f * 1.5, 0.4, 'sine', 0.08, 0.08);
  }

  function jump() { tone(320, 0.22, 'sine', 0.18, 0, 760); }
  function golden() { [0, 0.07, 0.14, 0.21].forEach((d, i) => tone(1046.5 * Math.pow(1.26, i), 0.3, 'sine', 0.14, d)); }

  function howl() {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(540, t + 0.45);
    o.frequency.exponentialRampToValueAtTime(380, t + 1.4);
    const lfo = ac.createOscillator(); lfo.frequency.value = 5;
    const lg = ac.createGain(); lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency);
    const o2 = ac.createOscillator(); o2.type = 'triangle';
    o2.frequency.setValueAtTime(262, t); o2.frequency.exponentialRampToValueAtTime(545, t + 0.45); o2.frequency.exponentialRampToValueAtTime(383, t + 1.4);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(sfx);
    o.start(t); o2.start(t); lfo.start(t);
    o.stop(t + 1.6); o2.stop(t + 1.6); lfo.stop(t + 1.6);
  }

  function lost() { [660, 520, 390].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2, i * 0.14)); }

  function poof() {
    if (!ac) return;
    const t = ac.currentTime;
    const n = noise();
    const f = ac.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const g = ac.createGain(); env(g, t, 0.01, 0.35, 0.4);
    n.connect(f); f.connect(g); g.connect(sfx); n.start(t); n.stop(t + 0.5);
  }

  function win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.4, 'triangle', 0.25, i * 0.12));
    [523.25, 659.25, 783.99].forEach(f => tone(f * 2, 1.2, 'sine', 0.1, 0.55));
  }
  function fail() { [392, 329.63, 261.63].forEach((f, i) => tone(f, 0.55, 'triangle', 0.22, i * 0.3)); }
  function click() { tone(880, 0.06, 'square', 0.06); }
  function tick() { tone(1400, 0.04, 'square', 0.04); }

  // ---------- 原創音樂盒搖籃曲（3/4 拍，程式排程）----------
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const MEL = [[64, 1], [67, 1], [72, 1], [71, 2], [67, 1], [69, 1], [67, 1], [64, 1], [67, 3],
               [65, 1], [69, 1], [74, 1], [72, 2], [69, 1], [67, 1], [64, 1], [62, 1], [60, 3]];
  const CHORDS = [[48, 55, 64], [43, 50, 59], [45, 52, 60], [48, 55, 64], [41, 48, 57], [41, 48, 57], [43, 50, 59], [48, 55, 64]];
  const BEAT = 60 / 78;
  const LOOP_BEATS = 24;

  function buildEvents() {
    const ev = [];
    let b = 0;
    MEL.forEach(([m, l]) => { ev.push({ b, m, l, kind: 'mel' }); b += l; });
    CHORDS.forEach((ch, i) => ch.forEach((m, j) => ev.push({ b: i * 3 + j, m, l: 1, kind: 'arp' })));
    ev.sort((a, c) => a.b - c.b);
    return ev;
  }

  function startMusic() {
    if (!ac || musicTimer) return;
    EVENTS = buildEvents();
    loopStart = ac.currentTime + 0.3;
    evIdx = 0;
    musicTimer = setInterval(schedule, 60);
  }

  function schedule() {
    const ahead = ac.currentTime + 0.35;
    for (let guard = 0; guard < 200; guard++) {
      const e = EVENTS[evIdx];
      const t = loopStart + e.b * BEAT;
      if (t > ahead) break;
      if (t > ac.currentTime - 0.05) playNote(e, t);
      evIdx++;
      if (evIdx >= EVENTS.length) { evIdx = 0; loopStart += LOOP_BEATS * BEAT; }
    }
  }

  function playNote(e, t) {
    const f = mtof(e.m + (e.kind === 'mel' ? 12 : 0));
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = e.kind === 'mel' ? 'triangle' : 'sine';
    o.frequency.value = f;
    const peak = e.kind === 'mel' ? 0.33 : 0.17;
    const dec = e.kind === 'mel' ? Math.max(0.9, e.l * BEAT * 1.3) : 1.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g); g.connect(music); o.start(t); o.stop(t + dec + 0.05);
    if (e.kind === 'mel') {
      const o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = 'sine'; o2.frequency.value = f * 2;
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.07, t + 0.005);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o2.connect(g2); g2.connect(music); o2.start(t); o2.stop(t + 0.55);
    }
  }

  // ---------- 新增的音效 ----------
  function pickup() { [880, 1108.7, 1318.5, 1760].forEach((f, i) => tone(f, 0.18, 'sine', 0.16, i * 0.05)); }
  function star() { tone(1760 + Math.random() * 400, 0.25, 'sine', 0.06); }
  function combo(n) {
    if (n < 2) return;
    const f = SCALE[Math.min(SCALE.length - 1, n + 2)];
    tone(f, 0.5, 'sine', 0.12, 0.06);
    tone(f * 1.25, 0.5, 'sine', 0.09, 0.1);
  }
  function gate() { tone(660, 0.18, 'square', 0.08); tone(990, 0.25, 'square', 0.08, 0.16); }
  function swoosh(f0, f1, dur, vol) {
    if (!ac) return;
    const t = ac.currentTime;
    const n = noise();
    n.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(sfx); n.start(t); n.stop(t + dur + 0.05);
  }
  function dash() { swoosh(600, 2600, 0.22, 0.25); }
  function wind() { swoosh(300, 900, 2.4, 0.22); }
  function drop() { tone(1300, 0.45, 'sine', 0.05, 0, 520); }
  function ram() {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(85, t + 0.35);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = ac.createGain(); env(g, t, 0.02, 0.4, 0.35);
    o.connect(f); f.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.42);
  }
  function dizzy() {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.6);
    const lfo = ac.createOscillator(); lfo.frequency.value = 14;
    const lg = ac.createGain(); lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
    const g = ac.createGain(); env(g, t, 0.01, 0.22, 0.6);
    o.connect(g); g.connect(sfx); o.start(t); lfo.start(t); o.stop(t + 0.65); lfo.stop(t + 0.65);
  }

  function toggle() {
    muted = !muted;
    try { localStorage.setItem('sheepdream_muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ac.currentTime, 0.05);
  }

  return {
    init, baa, bark, count, jump, golden, howl, lost, poof, win, fail, click, tick, toggle,
    pickup, star, combo, gate, dash, wind, drop, ram, dizzy,
    get muted() { return muted; },
  };
})();
