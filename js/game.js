'use strict';
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let scale = 1;

  // ---------- 存檔 ----------
  const SAVE_KEY = 'sheepdream_v1';
  function loadSave() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (d && Array.isArray(d.stars) && Array.isArray(d.best)) return d;
    } catch (e) { /* ignore */ }
    return { unlocked: 1, stars: [0, 0, 0, 0, 0], best: [0, 0, 0, 0, 0] };
  }
  let save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

  // ---------- 狀態 ----------
  let screen = 'title', screenT = 0, time = 0, G = null;
  const keys = {};
  const pointer = { x: -999, y: -999, down: false, id: null };
  let buttons = [];
  const BARK = { x: 894, y: 534, r: 40 };
  const BARK_CD = 1.1;
  const DOG_R = 150;
  const SKY_STARS = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * 400, r: rand(0.6, 1.9), ph: rand(0, TAU) }));
  const menu = { sheep: [], spawnT: 0, count: 0, pops: [], parts: [] };

  function setScreen(s) { screen = s; screenT = 0; pointer.down = false; }

  const SHEEP_TYPES = {
    white: { timid: 1, calm: 24, flee: 128, pitch: 1 },
    black: { timid: 0.38, calm: 16, flee: 100, pitch: 0.8 },
    golden: { timid: 1.45, calm: 36, flee: 165, pitch: 1.3 },
  };

  function makeSheep(x, y, type) {
    return {
      x, y, z: 0, vx: 0, vy: 0, type, p: SHEEP_TYPES[type], state: 'free', fear: 0, panicT: 0,
      dir: Math.random() < 0.5 ? 1 : -1, phase: rand(0, TAU), moving: false,
      wanderT: rand(0, 2), wanderA: rand(0, TAU), grazing: true, blink: false, blinkT: rand(1, 5),
      baaT: rand(3, 12), scared: false, jt: 0, sx: 0, sy: 0, tx: 0, ty: 0,
      restT: 0, sleep: false, zzT: rand(0.5, 2), gx: x, gy: y, seedR: Math.random(), sparkT: 0,
    };
  }

  // ---------- 羊圈 ----------
  function makePen(p) {
    const T = 10, { x, y, w, h, gate, gw } = p;
    const walls = [];
    let barrier = null, normal = [0, 0], gateC = [0, 0];
    const hs = (h - gw) / 2, ws = (w - gw) / 2;
    if (gate === 'top') { walls.push({ x, y, w: ws, h: T }, { x: x + ws + gw, y, w: ws, h: T }); barrier = { x: x + ws, y, w: gw, h: T }; normal = [0, 1]; gateC = [x + w / 2, y]; }
    else walls.push({ x, y, w, h: T });
    if (gate === 'bottom') { walls.push({ x, y: y + h - T, w: ws, h: T }, { x: x + ws + gw, y: y + h - T, w: ws, h: T }); barrier = { x: x + ws, y: y + h - T, w: gw, h: T }; normal = [0, -1]; gateC = [x + w / 2, y + h]; }
    else walls.push({ x, y: y + h - T, w, h: T });
    if (gate === 'left') { walls.push({ x, y, w: T, h: hs }, { x, y: y + hs + gw, w: T, h: hs }); barrier = { x, y: y + hs, w: T, h: gw }; normal = [1, 0]; gateC = [x, y + h / 2]; }
    else walls.push({ x, y, w: T, h });
    if (gate === 'right') { walls.push({ x: x + w - T, y, w: T, h: hs }, { x: x + w - T, y: y + hs + gw, w: T, h: hs }); barrier = { x: x + w - T, y: y + hs, w: T, h: gw }; normal = [-1, 0]; gateC = [x + w, y + h / 2]; }
    else walls.push({ x: x + w - T, y, w: T, h });
    walls.forEach(wl => { wl.type = 'fence'; wl.pen = true; });
    const inner = { x: x + T + 14, y: y + T + 18, w: w - 2 * T - 28, h: h - 2 * T - 30 };
    return { x, y, w, h, T, gate, gw, walls, barrier, normal, gateC, inner };
  }

  // ---------- 關卡建立 ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function newLevel(i) {
    const def = LEVELS[i];
    const pen = makePen(def.pen);
    const rects = def.rects.map(r => ({ ...r }));
    const circles = def.circles.map(c => ({ ...c, cr: c.type === 'tree' ? c.r * 0.55 : c.r }));
    const L = {
      def, index: i, pen, rects, circles, solids: rects.concat(pen.walls),
      sheep: [], wolves: [], parts: [],
      dog: { x: def.dog[0], y: def.dog[1], vx: 0, vy: 0, dir: 1, phase: 0, moving: false, wag: 0, bark: 0, cd: 0 },
      elapsed: 0, timeLeft: def.time, penned: 0, lost: 0, goldenPenned: 0,
      countText: '', countSub: '', countT: 99, countColor: '#fff',
      tipText: '', tipT: 0, tipStage: 0, tipStageT: 0, moved: 0, barked: false,
      done: false, doneT: 0, win: false, result: null, shake: 0, wolfTipShown: false, lastTick: -1,
      drawables: null,
    };
    const types = [];
    for (let k = 0; k < def.golden; k++) types.push('golden');
    for (let k = 0; k < def.black; k++) types.push('black');
    while (types.length < def.sheep) types.push('white');
    shuffle(types).forEach(t => { const p = findSpawn(L, def.area); L.sheep.push(makeSheep(p.x, p.y, t)); });
    def.wolves.forEach(w => L.wolves.push({ x: -100, y: -100, vx: 0, vy: 0, dir: 1, phase: 0, state: 'hidden', t: w.delay, alpha: 0, speed: def.wolfSpeed || 95, stateT: 0 }));
    if (def.tutorial) { L.tipText = TUTORIAL[0].t; }
    else if (def.tip) { L.tipText = def.tip; L.tipT = 9; }
    L.bg = renderBackground(L);
    L.drawables = buildStaticDrawables(L);
    return L;
  }

  function blockedAt(L, x, y, r) {
    for (const s of L.solids) if (x > s.x - r && x < s.x + s.w + r && y > s.y - r && y < s.y + s.h + r) return true;
    for (const c of L.circles) if (hyp(x - c.x, y - c.y) < c.cr + r) return true;
    const p = L.pen;
    if (x > p.x - r - 20 && x < p.x + p.w + r + 20 && y > p.y - r - 20 && y < p.y + p.h + r + 20) return true;
    return false;
  }

  function findSpawn(L, a) {
    for (let k = 0; k < 400; k++) {
      const x = rand(a.x, a.x + a.w), y = rand(a.y, a.y + a.h);
      if (blockedAt(L, x, y, 18)) continue;
      if (L.sheep.some(s => hyp(s.x - x, s.y - y) < 30)) continue;
      if (hyp(x - L.dog.x, y - L.dog.y) < 130) continue;
      return { x, y };
    }
    return { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  }

  // ---------- 背景預先繪製 ----------
  function renderBackground(L) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * scale)); c.height = Math.max(1, Math.round(H * scale));
    const g = c.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    Art.ground(g, L.def.seed, L.def.palette);
    for (const r of L.rects) if (r.type === 'water') Art.water(g, r);
    for (const b of L.def.bridges) Art.bridge(g, b);
    Art.penFloor(g, L.pen, L.def.seed);
    return c;
  }

  // 可以排序的靜態物件（樹、柵欄……），依照「腳底的 y」排序，達成前後遮擋。
  function buildStaticDrawables(L) {
    const list = [];
    for (const c of L.circles) list.push({ y: c.y, draw: () => Art[c.type](ctx, c.x, c.y, c.r, time) });
    const fences = L.rects.filter(r => r.type === 'fence').concat(L.pen.walls);
    for (const r of fences) {
      if (r.w >= r.h) {
        list.push({ y: r.y + r.h, draw: () => Art.fenceH(ctx, r.x, r.x + r.w, r.y + r.h) });
      } else {
        const px = r.x + r.w / 2;
        const n = Math.max(1, Math.round(r.h / 30));
        const step = r.h / n;
        for (let i = 0; i <= n; i++) {
          const py = r.y + i * step + (i === 0 ? 2 : 0);
          const prev = r.y + (i - 1) * step;
          list.push({ y: py, draw: () => { if (i > 0) Art.railV(ctx, px, prev, py); Art.post(ctx, px, py); } });
        }
      }
    }
    const p = L.pen;
    const gy = p.gate === 'top' ? p.y + p.T : p.gate === 'bottom' ? p.y + p.h : p.y + (p.h + p.gw) / 2;
    list.push({ y: gy + 0.5, draw: () => Art.gate(ctx, p) });
    list.push({ y: p.y + p.T + 1, draw: () => Art.sign(ctx, p.x + 30, p.y + p.T, '數羊處') });
    return list;
  }

  // ---------- 碰撞 ----------
  function circleRect(e, r, rc) {
    const cx = clamp(e.x, rc.x, rc.x + rc.w), cy = clamp(e.y, rc.y, rc.y + rc.h);
    let dx = e.x - cx, dy = e.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    let nx, ny;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      nx = dx / d; ny = dy / d;
      e.x = cx + nx * r; e.y = cy + ny * r;
    } else {
      const l = e.x - rc.x, rt = rc.x + rc.w - e.x, t = e.y - rc.y, b = rc.y + rc.h - e.y;
      const m = Math.min(l, rt, t, b);
      if (m === l) { e.x = rc.x - r; nx = -1; ny = 0; }
      else if (m === rt) { e.x = rc.x + rc.w + r; nx = 1; ny = 0; }
      else if (m === t) { e.y = rc.y - r; nx = 0; ny = -1; }
      else { e.y = rc.y + rc.h + r; nx = 0; ny = 1; }
    }
    const vn = e.vx * nx + e.vy * ny;
    if (vn < 0) { e.vx -= nx * vn; e.vy -= ny * vn; }
  }

  function circleCircle(e, r, x, y, cr) {
    const dx = e.x - x, dy = e.y - y, d = hyp(dx, dy), m = r + cr;
    if (d >= m || d < 1e-6) return;
    const nx = dx / d, ny = dy / d;
    e.x = x + nx * m; e.y = y + ny * m;
    const vn = e.vx * nx + e.vy * ny;
    if (vn < 0) { e.vx -= nx * vn; e.vy -= ny * vn; }
  }

  function collide(L, e, r, isSheep) {
    for (const s of L.solids) circleRect(e, r, s);
    for (const c of L.circles) circleCircle(e, r, c.x, c.y, c.cr);
    if (!isSheep && L.pen.barrier) circleRect(e, r, L.pen.barrier);
    e.x = clamp(e.x, 14, W - 14);
    e.y = clamp(e.y, 66, H - 8);
  }

  // ---------- 粒子 ----------
  function addPart(arr, p) { p.t = 0; p.max = p.life; arr.push(p); if (arr.length > 450) arr.shift(); }

  function puffs(arr, x, y, n, color = '#fff', spd = 60) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(spd * 0.3, spd);
      addPart(arr, { type: 'puff', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 10, life: rand(0.4, 0.8), size: rand(3, 7), color, drag: 3 });
    }
  }
  function sparks(arr, x, y, n, color = '#ffe27a', spd = 120) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(spd * 0.3, spd);
      addPart(arr, { type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.5, 1.0), size: rand(3, 6), color, drag: 2.5 });
    }
  }
  function floatText(arr, str, x, y, color = '#fff', size = 20) {
    addPart(arr, { type: 'text', text: str, x, y, vx: 0, vy: -34, life: 1.2, size, color });
  }
  function smoke(arr, x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(10, 70);
      addPart(arr, { type: 'smoke', x: x + rand(-8, 8), y: y + rand(-14, 4), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: rand(0.5, 1.1), size: rand(5, 11), drag: 2 });
    }
  }

  function updateParts(arr, dt) {
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.t += dt;
      if (p.t >= p.max) {
        if (p.type === 'bubble') { sparks(arr, p.x + Math.sin(p.t * 3) * 8, p.y, 10, '#d9c8ff', 90); }
        arr.splice(i, 1);
        continue;
      }
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.g) p.vy += p.g * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
    }
  }

  function drawParts(arr) {
    for (const p of arr) {
      const k = p.t / p.max;
      ctx.save();
      switch (p.type) {
        case 'puff':
          ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k * 0.6), 0, TAU); ctx.fill();
          break;
        case 'spark': {
          ctx.globalAlpha = 1 - k;
          drawStar(ctx, p.x, p.y, p.size * (1 - k * 0.5), p.color);
          break;
        }
        case 'text': {
          const s = p.t < 0.18 ? easeOutBack(p.t / 0.18) : 1;
          ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
          ctx.translate(p.x, p.y); ctx.scale(s, s);
          text(ctx, p.text, 0, 0, p.size, p.color, 'center', 'bold', 'rgba(30,20,60,0.8)', 4);
          break;
        }
        case 'ring':
          ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = p.color || '#fff'; ctx.lineWidth = 4 * (1 - k) + 1;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 3)), 0, TAU); ctx.stroke();
          break;
        case 'z':
          ctx.globalAlpha = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
          text(ctx, 'z', p.x + Math.sin(p.t * 3) * 4, p.y, 12 + k * 8, '#ffffff', 'center', 'bold', 'rgba(60,40,120,0.6)', 3);
          break;
        case 'smoke':
          ctx.globalAlpha = (1 - k) * 0.6; ctx.fillStyle = '#5b3d8a';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k), 0, TAU); ctx.fill();
          break;
        case 'firefly': {
          const a = Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(p.t * 6 + p.seed));
          ctx.globalAlpha = a;
          const gx = p.x + Math.sin(p.t * 1.5 + p.seed) * 10;
          const gr = ctx.createRadialGradient(gx, p.y, 0, gx, p.y, 9);
          gr.addColorStop(0, 'rgba(255,250,180,1)'); gr.addColorStop(1, 'rgba(255,250,180,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, p.y, 9, 0, TAU); ctx.fill();
          break;
        }
        case 'bubble': {
          const bx = p.x + Math.sin(p.t * 3) * 8;
          ctx.globalAlpha = k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15;
          const gr = ctx.createRadialGradient(bx - 7, p.y - 7, 2, bx, p.y, 24);
          gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(180,160,255,0.18)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bx, p.y, 24, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.globalAlpha *= 0.85;
          Art.sheep(ctx, { x: bx - 1, y: p.y + 12, z: 0, dir: 1, phase: 0, moving: false, type: p.sheepType, sleep: true, scale: 0.7 });
          break;
        }
      }
      ctx.restore();
    }
  }

  // ---------- 教學 ----------
  const TUTORIAL = [
    { t: '用 WASD／方向鍵 移動牧羊犬「阿嗚」（也可以按住滑鼠或手指）', done: L => L.moved > 240 },
    { t: '羊會躲開阿嗚——繞到羊群的「另一邊」，把牠們往右邊的羊圈推', done: L => L.tipStageT > 7 },
    { t: '按 空白鍵（或右下角「汪！」）吠叫，羊會被嚇得跑更遠', done: L => L.barked },
    { t: '讓羊跳過羊圈入口的紅白矮柵欄，每跳過一隻，就數一隻羊', done: L => L.penned >= 1 },
  ];

  function updateTips(L, dt) {
    if (L.def.tutorial && L.tipStage < TUTORIAL.length) {
      L.tipStageT += dt;
      if (TUTORIAL[L.tipStage].done(L)) {
        L.tipStage++; L.tipStageT = 0;
        L.tipText = L.tipStage < TUTORIAL.length ? TUTORIAL[L.tipStage].t : '';
        if (L.tipStage >= TUTORIAL.length) { L.tipText = '很好！繼續數下去吧～'; L.tipT = 3; }
      }
      return;
    }
    if (L.tipT > 0) { L.tipT -= dt; if (L.tipT <= 0) L.tipText = ''; }
  }

  function showTip(L, t, dur = 6) { L.tipText = t; L.tipT = dur; }

  // ---------- 羊 ----------
  function baa(s) { Sound.baa(s.p.pitch * rand(0.92, 1.08)); }

  function startJump(L, s) {
    const p = L.pen, [nx, ny] = p.normal, inn = p.inner;
    s.state = 'jump'; s.jt = 0; s.sx = s.x; s.sy = s.y;
    s.tx = clamp(s.x + nx * (p.T + 40), inn.x, inn.x + inn.w);
    s.ty = clamp(s.y + ny * (p.T + 40), inn.y, inn.y + inn.h);
    if (nx) s.dir = nx;
    Sound.jump();
  }

  function onCounted(L, s) {
    L.penned++;
    L.countT = 0;
    L.countText = `${cn(L.penned)}隻羊……`;
    L.countColor = '#ffffff';
    L.countSub = '';
    Sound.count(L.penned);
    let pts = 100;
    if (s.type === 'golden') { L.goldenPenned++; pts = 500; L.countColor = '#ffe27a'; L.countSub = '金色的羊！'; Sound.golden(); sparks(L.parts, s.x, s.y - s.z - 14, 20, '#ffe27a', 160); }
    else if (s.type === 'black') { L.countSub = '固執的黑羊也進來了！'; }
    floatText(L.parts, `+${pts}`, s.x, s.y - s.z - 34, s.type === 'golden' ? '#ffe27a' : '#ffffff', 18);
    sparks(L.parts, s.x, s.y - s.z - 14, 8, '#fff7c2', 90);
    if (Math.random() < 0.6) baa(s);
  }

  function updateSheep(L, s, dt) {
    s.blinkT -= dt;
    if (s.blinkT < 0) { s.blink = true; if (s.blinkT < -0.13) { s.blink = false; s.blinkT = rand(2, 5); } }
    if (s.type === 'golden') {
      s.sparkT -= dt;
      if (s.sparkT <= 0) { s.sparkT = rand(0.25, 0.6); addPart(L.parts, { type: 'spark', x: s.x + rand(-14, 14), y: s.y - s.z - rand(8, 28), vx: 0, vy: -15, life: 0.7, size: rand(2, 4), color: '#fff2a8' }); }
    }

    if (s.state === 'jump') {
      const prev = s.jt;
      s.jt += dt / 0.6;
      const t = Math.min(1, s.jt);
      s.x = lerp(s.sx, s.tx, t); s.y = lerp(s.sy, s.ty, t);
      s.z = Math.sin(Math.PI * t) * 32;
      s.phase += dt * 10; s.moving = true;
      if (prev < 0.5 && s.jt >= 0.5) onCounted(L, s);
      if (s.jt >= 1) {
        s.state = 'penned'; s.z = 0; s.vx = s.vy = 0; s.restT = 0; s.fear = 0; s.gx = s.x; s.gy = s.y; s.wanderT = rand(0.5, 1.5);
        puffs(L.parts, s.x, s.y, 6, '#fffbe8', 50);
      }
      return;
    }

    if (s.state === 'penned') {
      s.restT += dt;
      const inn = L.pen.inner;
      if (!s.sleep) {
        s.wanderT -= dt;
        if (s.wanderT <= 0) { s.wanderT = rand(1, 3); s.gx = rand(inn.x, inn.x + inn.w); s.gy = rand(inn.y, inn.y + inn.h); }
        const dx = s.gx - s.x, dy = s.gy - s.y, d = hyp(dx, dy);
        if (d > 4) { s.vx = lerp(s.vx, dx / d * 26, dt * 3); s.vy = lerp(s.vy, dy / d * 26, dt * 3); }
        else { s.vx *= 0.8; s.vy *= 0.8; }
        if (s.restT > 4 + s.seedR * 5) s.sleep = true;
      } else {
        s.vx = s.vy = 0;
        s.zzT -= dt;
        if (s.zzT <= 0) { s.zzT = rand(1.4, 2.8); addPart(L.parts, { type: 'z', x: s.x + 12 * s.dir, y: s.y - 24, vx: 6 * s.dir, vy: -16, life: 1.8 }); }
      }
      for (const o of L.sheep) {
        if (o === s || o.state !== 'penned') continue;
        const dx = s.x - o.x, dy = s.y - o.y, d = hyp(dx, dy);
        if (d < 22 && d > 0.01) { const k = (22 - d) / 2 / d; s.x += dx * k; s.y += dy * k; }
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.x = clamp(s.x, inn.x, inn.x + inn.w); s.y = clamp(s.y, inn.y, inn.y + inn.h);
      const sp = hyp(s.vx, s.vy);
      s.moving = sp > 6; s.phase += sp * dt * 0.25;
      if (s.vx > 3) s.dir = 1; else if (s.vx < -3) s.dir = -1;
      return;
    }

    // ----- 自由行動：Boids 群聚 + 逃離 -----
    const P = s.p;
    let ax = 0, ay = 0, dx, dy, d;
    const dog = L.dog;
    dx = s.x - dog.x; dy = s.y - dog.y; d = hyp(dx, dy) || 1;
    if (d < DOG_R) {
      const f = 1 - d / DOG_R, k = f * f * 1150 * P.timid;
      ax += dx / d * k; ay += dy / d * k;
      s.fear = Math.max(s.fear, Math.min(1, f * 1.45 * P.timid));
    }
    for (const w of L.wolves) {
      if (w.state === 'hidden') continue;
      dx = s.x - w.x; dy = s.y - w.y; d = hyp(dx, dy) || 1;
      if (d < 170) {
        const f = 1 - d / 170, k = f * f * 1000;
        ax += dx / d * k; ay += dy / d * k;
        s.fear = Math.max(s.fear, Math.min(1, f * 1.3));
      }
    }
    let n = 0, cx = 0, cy = 0, avx = 0, avy = 0;
    for (const o of L.sheep) {
      if (o === s || o.state !== 'free') continue;
      dx = s.x - o.x; dy = s.y - o.y; d = hyp(dx, dy);
      if (d < 85) {
        n++; cx += o.x; cy += o.y; avx += o.vx; avy += o.vy;
        if (d < 30 && d > 0.01) { const k = (30 - d) / 30 * 520; ax += dx / d * k; ay += dy / d * k; }
      }
    }
    if (n) {
      cx /= n; cy /= n; avx /= n; avy /= n;
      const coh = 0.5 + s.fear * 1.6, al = 0.5 + s.fear * 1.6;
      ax += (cx - s.x) * coh; ay += (cy - s.y) * coh;
      ax += (avx - s.vx) * al; ay += (avy - s.vy) * al;
    }
    s.wanderT -= dt;
    if (s.wanderT <= 0) { s.wanderT = rand(1.5, 4); s.wanderA = rand(0, TAU); s.grazing = Math.random() < (s.type === 'golden' ? 0.2 : 0.5); }
    if (!s.grazing) { ax += Math.cos(s.wanderA) * 45 * (1 - s.fear); ay += Math.sin(s.wanderA) * 45 * (1 - s.fear); }
    for (const r of L.solids) {
      const qx = clamp(s.x, r.x, r.x + r.w), qy = clamp(s.y, r.y, r.y + r.h);
      dx = s.x - qx; dy = s.y - qy; d = hyp(dx, dy);
      if (d < 32 && d > 0.01) { const k = (32 - d) / 32 * 420; ax += dx / d * k; ay += dy / d * k; }
    }
    for (const c of L.circles) {
      dx = s.x - c.x; dy = s.y - c.y; const dd = hyp(dx, dy) || 1; d = dd - c.cr;
      if (d < 26) { const k = (26 - Math.max(d, 0)) / 26 * 380; ax += dx / dd * k; ay += dy / dd * k; }
    }
    const m = 40;
    if (s.x < m) ax += (m - s.x) * 12;
    if (s.x > W - m) ax -= (s.x - (W - m)) * 12;
    if (s.y < 66 + m) ay += (66 + m - s.y) * 12;
    if (s.y > H - m) ay -= (s.y - (H - m)) * 12;
    // 入口附近的漏斗：受驚的羊會被引導穿過矮柵欄
    const g = L.pen.gateC, nrm = L.pen.normal;
    dx = g[0] - s.x; dy = g[1] - s.y; d = hyp(dx, dy) || 1;
    if (d < 95 && s.fear > 0.15 && (-dx * nrm[0] - dy * nrm[1]) < 0) {
      const k = (1 - d / 95) * 280;
      ax += dx / d * k + nrm[0] * k * 0.6; ay += dy / d * k + nrm[1] * k * 0.6;
    }

    s.vx += ax * dt; s.vy += ay * dt;
    const damp = Math.exp(-dt * (s.fear > 0.2 ? 1.5 : 3.2));
    s.vx *= damp; s.vy *= damp;
    if (s.grazing && s.fear < 0.1) { const k = Math.exp(-dt * 4); s.vx *= k; s.vy *= k; }
    const maxS = lerp(P.calm, P.flee, Math.min(1, s.fear)) * (s.panicT > 0 ? 1.25 : 1);
    const sp = hyp(s.vx, s.vy);
    if (sp > maxS) { s.vx *= maxS / sp; s.vy *= maxS / sp; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    collide(L, s, 12, true);
    s.fear = Math.max(0, s.fear - dt * 0.35);
    s.panicT -= dt;
    const sp2 = hyp(s.vx, s.vy);
    s.moving = sp2 > 8; s.phase += sp2 * dt * 0.22;
    if (s.vx > 4) s.dir = 1; else if (s.vx < -4) s.dir = -1;
    s.baaT -= dt;
    if (s.baaT <= 0) { s.baaT = rand(7, 16); if (Math.random() < 0.45) baa(s); }
    if (s.fear > 0.7 && !s.scared) { s.scared = true; if (Math.random() < 0.3) baa(s); }
    if (s.fear < 0.3) s.scared = false;
    const p = L.pen;
    if (s.x > p.x && s.x < p.x + p.w && s.y > p.y && s.y < p.y + p.h) startJump(L, s);
  }

  // ---------- 牧羊犬 ----------
  function updateDog(L, dt, input) {
    const d = L.dog;
    let ix = 0, iy = 0;
    if (input) {
      if (keys.arrowleft || keys.a) ix -= 1;
      if (keys.arrowright || keys.d) ix += 1;
      if (keys.arrowup || keys.w) iy -= 1;
      if (keys.arrowdown || keys.s) iy += 1;
      if (!ix && !iy && pointer.down) {
        const dx = pointer.x - d.x, dy = pointer.y - d.y, dist = hyp(dx, dy);
        if (dist > 10) { const k = Math.min(1, dist / 60); ix = dx / dist * k; iy = dy / dist * k; }
      }
    }
    const il = hyp(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    const MAX = 225, a = Math.min(1, dt * 9);
    d.vx += (ix * MAX - d.vx) * a; d.vy += (iy * MAX - d.vy) * a;
    const ox = d.x, oy = d.y;
    d.x += d.vx * dt; d.y += d.vy * dt;
    collide(L, d, 12, false);
    L.moved += hyp(d.x - ox, d.y - oy);
    const sp = hyp(d.vx, d.vy);
    d.moving = sp > 20; d.phase += sp * dt * 0.09; d.wag += dt * (d.moving ? 14 : 8);
    if (d.vx > 10) d.dir = 1; else if (d.vx < -10) d.dir = -1;
    d.cd = Math.max(0, d.cd - dt); d.bark = Math.max(0, d.bark - dt * 4);
    if (sp > 150 && Math.random() < dt * 10) addPart(L.parts, { type: 'puff', x: d.x - d.dir * 10, y: d.y, vx: -d.vx * 0.1, vy: -10, life: 0.4, size: 3, color: 'rgba(240,230,190,0.8)', drag: 3 });
  }

  function bark() {
    if (screen !== 'play' || !G || G.done) return;
    const L = G, d = L.dog;
    if (d.cd > 0) return;
    d.cd = BARK_CD; d.bark = 1; L.barked = true;
    Sound.bark();
    addPart(L.parts, { type: 'ring', x: d.x, y: d.y - 16, r0: 16, r1: 230, life: 0.5, color: '#fff7c2' });
    floatText(L.parts, '汪！', d.x + d.dir * 18, d.y - 46, '#fff7c2', 20);
    for (const s of L.sheep) {
      if (s.state !== 'free') continue;
      const dx = s.x - d.x, dy = s.y - d.y, dist = hyp(dx, dy) || 1;
      if (dist < 230) {
        const imp = 240 * (1 - dist / 230) + 90;
        s.vx += dx / dist * imp; s.vy += dy / dist * imp;
        s.fear = 1; s.panicT = 1.0;
        if (dist < 110 && Math.random() < 0.5) floatText(L.parts, '!', s.x, s.y - 40, '#ffffff', 18);
      }
    }
    for (const w of L.wolves) {
      if (w.state === 'hidden') continue;
      const dist = hyp(w.x - d.x, w.y - d.y);
      if (dist < 145) banishWolf(L, w, true);
      else if (dist < 250) { w.state = 'flee'; w.stateT = 3; }
    }
  }

  // ---------- 夢魘狼 ----------
  function spawnWolf(L, w) {
    const d = L.dog;
    let best = null;
    for (let k = 0; k < 40; k++) {
      const side = (Math.random() * 4) | 0;
      const x = side === 0 ? 20 : side === 1 ? W - 20 : rand(30, W - 30);
      const y = side === 2 ? 80 : side === 3 ? H - 20 : rand(90, H - 30);
      if (blockedAt(L, x, y, 16)) continue;
      if (hyp(x - d.x, y - d.y) < 330) continue;
      best = { x, y }; break;
    }
    if (!best) { w.t = 2; return; }
    w.x = best.x; w.y = best.y; w.vx = w.vy = 0; w.state = 'hunt'; w.alpha = 0;
    smoke(L.parts, w.x, w.y - 12, 14);
    Sound.howl();
    if (!L.wolfTipShown) { L.wolfTipShown = true; showTip(L, '夢魘狼出現了！跑到牠旁邊按「汪！」把牠嚇散', 7); }
  }

  function banishWolf(L, w, byBark) {
    smoke(L.parts, w.x, w.y - 12, 22);
    if (byBark) { Sound.poof(); floatText(L.parts, '嗚……', w.x, w.y - 40, '#d9c8ff', 18); }
    w.state = 'hidden'; w.t = byBark ? 8 : 9;
  }

  function catchSheep(L, w, s) {
    s.state = 'lost';
    L.lost++;
    addPart(L.parts, { type: 'bubble', x: s.x, y: s.y - 20, vx: 0, vy: -38, life: 2.4, sheepType: s.type });
    Sound.lost();
    L.shake = 0.35;
    L.countT = 0; L.countText = '羊被夢魘叼走了……'; L.countColor = '#d9c8ff'; L.countSub = '';
    banishWolf(L, w, false);
  }

  function updateWolf(L, w, dt) {
    if (w.state === 'hidden') {
      w.t -= dt;
      if (w.t <= 0) spawnWolf(L, w);
      return;
    }
    w.alpha = Math.min(0.94, w.alpha + dt * 1.5);
    const d = L.dog;
    let dx = w.x - d.x, dy = w.y - d.y;
    const dd = hyp(dx, dy) || 1;
    let tx = 0, ty = 0, spd = w.speed;
    if (w.state === 'flee') {
      w.stateT -= dt;
      tx = dx / dd; ty = dy / dd; spd = w.speed * 1.6;
      if (w.stateT <= 0) w.state = 'hunt';
    } else {
      if (dd < 110) { tx += dx / dd * 1.5; ty += dy / dd * 1.5; }
      let best = null, bd = 1e9;
      for (const s of L.sheep) if (s.state === 'free') { const q = hyp(s.x - w.x, s.y - w.y); if (q < bd) { bd = q; best = s; } }
      if (best) {
        if (bd < 20) { catchSheep(L, w, best); return; }
        tx += (best.x - w.x) / bd; ty += (best.y - w.y) / bd;
      }
    }
    for (const r of L.solids) {
      const qx = clamp(w.x, r.x, r.x + r.w), qy = clamp(w.y, r.y, r.y + r.h);
      dx = w.x - qx; dy = w.y - qy; const q = hyp(dx, dy);
      if (q < 30 && q > 0.01) { const k = (30 - q) / 30 * 1.2; tx += dx / q * k; ty += dy / q * k; }
    }
    for (const c of L.circles) {
      dx = w.x - c.x; dy = w.y - c.y; const q = hyp(dx, dy) || 1;
      if (q - c.cr < 24) { const k = (24 - Math.max(0, q - c.cr)) / 24 * 1.2; tx += dx / q * k; ty += dy / q * k; }
    }
    const tl = hyp(tx, ty) || 1;
    w.vx = lerp(w.vx, tx / tl * spd, Math.min(1, dt * 3));
    w.vy = lerp(w.vy, ty / tl * spd, Math.min(1, dt * 3));
    w.x += w.vx * dt; w.y += w.vy * dt;
    collide(L, w, 13, false);
    const sp = hyp(w.vx, w.vy);
    w.phase += sp * dt * 0.1;
    if (w.vx > 5) w.dir = 1; else if (w.vx < -5) w.dir = -1;
    if (Math.random() < dt * 8) addPart(L.parts, { type: 'smoke', x: w.x - w.dir * 22 + rand(-4, 4), y: w.y - 18 + rand(-4, 4), vx: rand(-10, 10), vy: -15, life: 0.7, size: rand(3, 6), drag: 1 });
  }

  // ---------- 關卡流程 ----------
  function updateLevel(L, dt, active) {
    if (active && !L.done) {
      L.elapsed += dt;
      L.timeLeft = Math.max(0, L.def.time - L.elapsed);
      const sec = Math.ceil(L.timeLeft);
      if (sec <= 10 && sec !== L.lastTick && sec > 0) { L.lastTick = sec; Sound.tick(); }
    }
    updateDog(L, dt, active && !L.done && screen === 'play');
    for (const s of L.sheep) if (s.state !== 'lost') updateSheep(L, s, dt);
    for (let i = 0; i < L.sheep.length; i++) {
      const a = L.sheep[i]; if (a.state !== 'free') continue;
      for (let j = i + 1; j < L.sheep.length; j++) {
        const b = L.sheep[j]; if (b.state !== 'free') continue;
        const dx = a.x - b.x, dy = a.y - b.y, d = hyp(dx, dy);
        if (d < 22 && d > 0.01) { const k = (22 - d) / 2 / d; a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k; }
      }
    }
    if (active && !L.done) for (const w of L.wolves) updateWolf(L, w, dt);
    else for (const w of L.wolves) w.alpha = Math.max(0, w.alpha - dt * 1.5);
    updateParts(L.parts, dt);
    updateTips(L, dt);
    L.countT += dt;
    L.shake = Math.max(0, L.shake - dt);
    const prog = L.penned / L.sheep.length;
    if (Math.random() < dt * (0.8 + prog * 5)) addPart(L.parts, { type: 'firefly', x: rand(20, W - 20), y: rand(80, H - 20), vx: rand(-8, 8), vy: rand(-12, -3), life: rand(3, 5), seed: rand(0, 10) });

    if (!active) return;
    if (!L.done) {
      let free = 0, jumping = 0;
      for (const s of L.sheep) { if (s.state === 'free') free++; else if (s.state === 'jump') jumping++; }
      if (free === 0 && jumping === 0) finish(L, L.penned >= L.def.need, 'all');
      else if (L.penned + free + jumping < L.def.need) finish(L, false, 'lost');
      else if (L.timeLeft <= 0 && jumping === 0) finish(L, L.penned >= L.def.need, 'time');
    } else {
      L.doneT += dt;
      if (L.doneT > 1.8 && screen === 'play') setScreen('result');
    }
  }

  function finish(L, win, reason) {
    L.done = true; L.win = win;
    const total = L.sheep.length;
    let score = L.penned * 100 + L.goldenPenned * 400;
    let stars = 0;
    if (win) {
      score += Math.ceil(L.timeLeft) * 10;
      stars = 1 + (L.penned === total ? 1 : 0) + (L.timeLeft >= L.def.time * 0.3 ? 1 : 0);
      const i = L.index;
      const newBest = score > (save.best[i] || 0);
      save.stars[i] = Math.max(save.stars[i] || 0, stars);
      save.best[i] = Math.max(save.best[i] || 0, score);
      save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, i + 2));
      persist();
      L.result = { score, stars, reason, newBest };
      Sound.win();
      const p = L.pen;
      for (let k = 0; k < 4; k++) sparks(L.parts, p.x + p.w / 2 + rand(-60, 60), p.y + p.h / 2 + rand(-40, 40), 12, ['#ffe27a', '#fff', '#ffb3c7', '#c9b6ff'][k], 180);
      L.countT = 0; L.countText = '小咩睡得更沉了～'; L.countColor = '#fff7c2'; L.countSub = '';
    } else {
      L.result = { score, stars: 0, reason, newBest: false };
      Sound.fail();
      L.countT = 0; L.countText = reason === 'time' ? '天亮了……' : '羊不夠了……'; L.countColor = '#ffd0d0'; L.countSub = '';
    }
  }

  function startLevel(i, skipIntro = false) {
    G = newLevel(i);
    setScreen(skipIntro ? 'play' : 'intro');
  }

  // ---------- 主選單動畫 ----------
  const MENU_FENCE_X = 480, MENU_GROUND = 482;
  function updateMenu(dt) {
    menu.spawnT -= dt;
    if (menu.spawnT <= 0) {
      menu.spawnT = rand(1.3, 2.0);
      const type = Math.random() < 0.1 ? 'golden' : Math.random() < 0.15 ? 'black' : 'white';
      menu.sheep.push({ x: -40, y: MENU_GROUND, z: 0, dir: 1, phase: 0, moving: true, type, speed: rand(105, 135), counted: false, blink: false });
    }
    for (let i = menu.sheep.length - 1; i >= 0; i--) {
      const s = menu.sheep[i];
      s.x += s.speed * dt; s.phase += dt * 12;
      const j0 = MENU_FENCE_X - 60, j1 = MENU_FENCE_X + 60;
      s.z = s.x > j0 && s.x < j1 ? Math.sin(Math.PI * (s.x - j0) / (j1 - j0)) * 46 : 0;
      if (!s.counted && s.x >= MENU_FENCE_X) {
        s.counted = true; menu.count++;
        menu.pops.push({ n: menu.count, t: 0, x: MENU_FENCE_X, gold: s.type === 'golden' });
        if (screen === 'title') Sound.count(menu.count);
      }
      if (s.x > W + 40) menu.sheep.splice(i, 1);
    }
    for (let i = menu.pops.length - 1; i >= 0; i--) { menu.pops[i].t += dt; if (menu.pops[i].t > 1.6) menu.pops.splice(i, 1); }
    if (Math.random() < dt * 0.6) addPart(menu.parts, { type: 'z', x: 200 + rand(-20, 20), y: 150, vx: rand(3, 8), vy: -14, life: 2.2 });
    updateParts(menu.parts, dt);
  }

  // ---------- 輸入 ----------
  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function hitButton(p) {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b;
    }
    return null;
  }

  canvas.addEventListener('pointerdown', e => {
    Sound.init();
    const p = toLogical(e);
    pointer.x = p.x; pointer.y = p.y;
    const b = hitButton(p);
    if (b) { Sound.click(); b.onClick(); e.preventDefault(); return; }
    if (screen === 'play') {
      if (hyp(p.x - BARK.x, p.y - BARK.y) < BARK.r + 8) { bark(); e.preventDefault(); return; }
      pointer.down = true; pointer.id = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => { const p = toLogical(e); pointer.x = p.x; pointer.y = p.y; });
  const up = e => { if (pointer.id === e.pointerId) { pointer.down = false; pointer.id = null; } };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    Sound.init();
    const k = e.key.toLowerCase();
    keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === 'm') { Sound.toggle(); return; }
    if (screen === 'play') {
      if ((k === ' ' || k === 'j' || k === 'k') && !e.repeat) bark();
      else if (k === 'p' || k === 'escape') setScreen('pause');
      return;
    }
    if (screen === 'pause' && (k === 'p' || k === 'escape')) { setScreen('play'); return; }
    if ((k === 'enter' || k === ' ') && !e.repeat && screenT > 0.25) {
      const primary = buttons.find(b => b.primary);
      if (primary) { Sound.click(); primary.onClick(); }
    }
    if (k === 'escape' && (screen === 'levels' || screen === 'help')) setScreen('title');
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; pointer.down = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') setScreen('pause'); });

  // ---------- UI 元件 ----------
  function btn(x, y, w, h, label, onClick, style = 'primary', primary = false) {
    buttons.push({ x, y, w, h, onClick, primary });
    const hov = pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
    const lift = hov ? -2 : 0;
    const cols = style === 'primary' ? ['#ffe58a', '#ffc94a', '#5a3b12']
      : style === 'ghost' ? ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.10)', '#ffffff']
        : ['#ffffff', '#e6e0ff', '#3b2f6b'];
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, x, y + 4, w, h, h / 2); ctx.fill();
    const gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]);
    ctx.fillStyle = gr; rr(ctx, x, y + lift, w, h, h / 2); ctx.fill();
    if (hov) { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5; ctx.stroke(); }
    text(ctx, label, x + w / 2, y + h / 2 + lift + 1, Math.min(21, h * 0.44), cols[2]);
    ctx.restore();
  }

  function iconBtn(x, y, r, kind, onClick) {
    buttons.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, onClick });
    const hov = hyp(pointer.x - x, pointer.y - y) < r;
    ctx.save();
    ctx.fillStyle = hov ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    if (kind === 'pause') {
      ctx.fillRect(x - 5, y - 6, 3.5, 12); ctx.fillRect(x + 1.5, y - 6, 3.5, 12);
    } else if (kind === 'sound') {
      ctx.beginPath(); ctx.moveTo(x - 7, y - 3); ctx.lineTo(x - 3, y - 3); ctx.lineTo(x + 2, y - 7); ctx.lineTo(x + 2, y + 7); ctx.lineTo(x - 3, y + 3); ctx.lineTo(x - 7, y + 3); ctx.closePath(); ctx.fill();
      if (Sound.muted) { ctx.beginPath(); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x + 9, y + 4); ctx.moveTo(x + 9, y - 4); ctx.lineTo(x + 4, y + 4); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(x + 3, y, 4, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 3, y, 7.5, -0.9, 0.9); ctx.stroke(); }
    }
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, x, y + 6, w, h, 22); ctx.fill();
    const gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(48,40,104,0.96)'); gr.addColorStop(1, 'rgba(28,22,66,0.96)');
    ctx.fillStyle = gr; rr(ctx, x, y, w, h, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function dim(a = 0.45) { ctx.fillStyle = `rgba(14,10,36,${a})`; ctx.fillRect(0, 0, W, H); }

  // ---------- 畫面：關卡 ----------
  function renderLevel(L, hud) {
    ctx.save();
    if (L.shake > 0) ctx.translate(rand(-1, 1) * L.shake * 10, rand(-1, 1) * L.shake * 10);
    ctx.drawImage(L.bg, 0, 0, W, H);
    for (const r of L.rects) if (r.type === 'water') Art.waterAnim(ctx, r, time);

    // 入口提示
    const p = L.pen, [gx, gy] = p.gateC, [nx, ny] = p.normal;
    if (L.penned + L.lost < L.sheep.length) {
      ctx.save();
      const gl = ctx.createRadialGradient(gx, gy, 4, gx, gy, 70);
      gl.addColorStop(0, `rgba(255,245,170,${0.32 + 0.12 * Math.sin(time * 3)})`);
      gl.addColorStop(1, 'rgba(255,245,170,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(gx, gy, 70, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,250,210,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let k = 0; k < 3; k++) {
        const dd = 34 + k * 18 - ((time * 26) % 18);
        ctx.globalAlpha = Math.max(0, 0.75 - k * 0.22);
        ctx.save();
        ctx.translate(gx - nx * dd, gy - ny * dd);
        ctx.rotate(Math.atan2(ny, nx));
        ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(3, 0); ctx.lineTo(-5, 8); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 牧羊犬影響範圍
    const d = L.dog;
    ctx.save();
    ctx.setLineDash([6, 9]); ctx.lineDashOffset = -time * 12;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(d.x, d.y, DOG_R, DOG_R * 0.92, 0, 0, TAU); ctx.stroke();
    ctx.restore();

    // 依 y 排序繪製
    const list = L.drawables.slice();
    for (const s of L.sheep) if (s.state !== 'lost') list.push({ y: s.y, draw: () => Art.sheep(ctx, s) });
    for (const w of L.wolves) if (w.alpha > 0.01) list.push({ y: w.y, draw: () => Art.wolf(ctx, w, time) });
    list.push({ y: d.y, draw: () => Art.dog(ctx, d) });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();

    drawParts(L.parts);

    // 夜色與夢境暈影
    const night = 0.04 + (L.elapsed / L.def.time) * 0.3;
    ctx.fillStyle = `rgba(28,22,80,${night})`;
    ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(40,20,80,0)'); vg.addColorStop(1, 'rgba(40,20,80,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();

    if (hud) renderHUD(L);
  }

  function renderHUD(L) {
    ctx.save();
    ctx.fillStyle = 'rgba(22,18,52,0.6)'; rr(ctx, 8, 6, W - 16, 46, 14); ctx.fill();
    text(ctx, `第${cnOrd(L.index + 1)}夜．${L.def.name}`, 24, 29, 18, '#ffffff', 'left');
    const n = L.sheep.length, sz = 17, total = n * sz;
    const x0 = 470 - total / 2;
    for (let i = 0; i < n; i++) {
      const st = i < L.penned ? 'in' : i >= n - L.lost ? 'lost' : 'out';
      Art.sheepIcon(ctx, x0 + i * sz + sz / 2, 27, st);
    }
    const nx = x0 + (L.def.need - 1) * sz + sz / 2;
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.moveTo(nx, 37); ctx.lineTo(nx - 4, 44); ctx.lineTo(nx + 4, 44); ctx.closePath(); ctx.fill();
    text(ctx, `目標 ${L.def.need}`, x0 + total + 10, 29, 14, L.penned >= L.def.need ? '#ffe27a' : '#d8d2ff', 'left');

    // 計時：月亮走過夜空
    const bx = 728, bw = 112, ratio = L.timeLeft / L.def.time;
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, bx, 23, bw, 12, 6); ctx.fill();
    const low = L.timeLeft <= 15;
    ctx.fillStyle = low ? (Math.sin(time * 10) > 0 ? '#ff8a7a' : '#ffb3a7') : '#ffe27a';
    rr(ctx, bx, 23, Math.max(12, bw * ratio), 12, 6); ctx.fill();
    Art.moon(ctx, bx - 4, 29, 9, time, false);
    text(ctx, `${Math.ceil(L.timeLeft)}`, 866, 29, 16, low ? '#ffb3a7' : '#ffffff');
    iconBtn(904, 29, 15, 'sound', () => Sound.toggle());
    iconBtn(938, 29, 15, 'pause', () => setScreen('pause'));

    // 數羊大字
    if (L.countT < 2.3) {
      const t = L.countT;
      const s = t < 0.25 ? easeOutBack(t / 0.25) : 1;
      ctx.globalAlpha = t < 1.6 ? 1 : 1 - (t - 1.6) / 0.7;
      ctx.save(); ctx.translate(480, 96); ctx.scale(s, s);
      text(ctx, L.countText, 0, 0, 34, L.countColor, 'center', 'bold', 'rgba(30,20,70,0.85)', 6);
      if (L.countSub) text(ctx, L.countSub, 0, 34, 17, '#fff7c2', 'center', 'bold', 'rgba(30,20,70,0.85)', 4);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // 提示
    if (L.tipText && !L.done) {
      ctx.font = `bold 16px ${FONT}`;
      const tw = ctx.measureText(L.tipText).width;
      const a = L.tipT > 0 && L.tipT < 0.5 ? L.tipT / 0.5 : 1;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(22,18,52,0.72)'; rr(ctx, 450 - tw / 2 - 18, 548, tw + 36, 36, 18); ctx.fill();
      text(ctx, L.tipText, 450, 566, 16, '#fff7c2');
      ctx.globalAlpha = 1;
    }

    // 吠叫按鈕
    const d = L.dog, cdk = d.cd / BARK_CD;
    const hov = hyp(pointer.x - BARK.x, pointer.y - BARK.y) < BARK.r;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(BARK.x, BARK.y + 4, BARK.r, 0, TAU); ctx.fill();
    ctx.fillStyle = cdk > 0 ? 'rgba(255,255,255,0.55)' : (hov ? '#fffbe0' : 'rgba(255,248,220,0.92)');
    ctx.beginPath(); ctx.arc(BARK.x, BARK.y, BARK.r, 0, TAU); ctx.fill();
    if (cdk > 0) {
      ctx.fillStyle = 'rgba(40,30,80,0.45)';
      ctx.beginPath(); ctx.moveTo(BARK.x, BARK.y); ctx.arc(BARK.x, BARK.y, BARK.r, -Math.PI / 2, -Math.PI / 2 + TAU * cdk); ctx.closePath(); ctx.fill();
    }
    text(ctx, '汪！', BARK.x, BARK.y - 3, 22, '#4a2f12');
    text(ctx, '空白鍵', BARK.x, BARK.y + 18, 11, '#7a5a30', 'center', 'normal');
    ctx.restore();
  }

  function renderIntro() {
    const L = G, def = L.def;
    dim(0.5);
    panel(200, 110, 560, 380);
    text(ctx, `第${cnOrd(L.index + 1)}夜`, 480, 158, 22, '#c9b6ff');
    text(ctx, def.name, 480, 198, 40, '#ffffff', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
    wrapText(def.story, 480, 250, 500, 17, '#e6e0ff', 26);
    const notes = [`🐑 讓至少 ${def.need} 隻羊跳進羊圈（共 ${def.sheep} 隻）`, `🌙 限時 ${def.time} 秒，天亮前完成`];
    if (def.black) notes.push(`⚫ 黑羊 ×${def.black}：很固執，只怕吠叫`);
    if (def.golden) notes.push(`✨ 金羊 ×${def.golden}：膽小又快，+500 分`);
    if (def.wolves.length) notes.push(`🐺 夢魘狼 ×${def.wolves.length}：會叼走羊，用吠叫嚇散牠`);
    notes.forEach((s, i) => text(ctx, s, 270, 322 + i * 24, 15, '#fff7c2', 'left', 'normal'));
    btn(380, 430, 200, 46, '開始！', () => setScreen('play'), 'primary', true);
  }

  function wrapText(str, x, y, maxW, size, color, lh) {
    ctx.font = `normal ${size}px ${FONT}`;
    const lines = [];
    let line = '';
    for (const ch of str) {
      if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
      else line += ch;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => text(ctx, l, x, y + i * lh, size, color, 'center', 'normal'));
    return lines.length;
  }

  function renderPause() {
    dim(0.55);
    panel(330, 140, 300, 320);
    text(ctx, '暫停', 480, 188, 32, '#ffffff');
    btn(380, 230, 200, 46, '繼續', () => setScreen('play'), 'primary', true);
    btn(380, 290, 200, 46, '重新開始', () => startLevel(G.index, true), 'light');
    btn(380, 350, 200, 46, '選擇夜晚', () => setScreen('levels'), 'light');
    btn(380, 410, 200, 40, '回到標題', () => setScreen('title'), 'ghost');
  }

  function renderResult() {
    const L = G, R = L.result, def = L.def;
    dim(0.5);
    panel(250, 90, 460, 420);
    const last = L.index === LEVELS.length - 1;
    if (L.win) {
      text(ctx, last ? '小咩睡著了！' : '成功入夢！', 480, 140, 36, '#fff7c2', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
      for (let i = 0; i < 3; i++) {
        const t = clamp((screenT - 0.3 - i * 0.25) / 0.35, 0, 1);
        const on = i < R.stars;
        const s = on ? easeOutBack(t) : 1;
        ctx.save(); ctx.translate(410 + i * 70, 210); ctx.scale(s || 0.001, s || 0.001);
        drawStar(ctx, 0, 0, 28, on && t > 0 ? '#ffd75e' : 'rgba(255,255,255,0.15)', on && t > 0 ? '#fff3b8' : null);
        ctx.restore();
      }
      const reasons = [L.penned === L.sheep.length ? '★ 全部的羊都數到了' : '☆ 把全部的羊都數到', L.timeLeft >= def.time * 0.3 ? '★ 月亮還高高掛著（剩 30% 時間）' : '☆ 留下 30% 以上的時間'];
      reasons.forEach((s, i) => text(ctx, s, 480, 262 + i * 22, 14, s[0] === '★' ? '#ffe27a' : '#a9a2d6', 'center', 'normal'));
    } else {
      text(ctx, R.reason === 'time' ? '天亮了……' : '羊不夠了……', 480, 145, 36, '#ffd0d0', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
      text(ctx, '小咩醒過來了。再試一次吧！', 480, 200, 17, '#e6e0ff', 'center', 'normal');
      text(ctx, `需要 ${def.need} 隻羊才能入夢`, 480, 232, 15, '#a9a2d6', 'center', 'normal');
    }
    text(ctx, `數了 ${L.penned} 隻羊　｜　被叼走 ${L.lost} 隻`, 480, 318, 17, '#ffffff', 'center', 'normal');
    text(ctx, `分數 ${R.score}`, 480, 352, 26, '#ffe27a');
    if (R.newBest) text(ctx, '新紀錄！', 600, 352, 14, '#ffb3c7');
    else if (save.best[L.index]) text(ctx, `最佳 ${save.best[L.index]}`, 480, 380, 13, '#a9a2d6', 'center', 'normal');
    if (L.win) {
      if (last) btn(300, 410, 180, 46, '迎接美夢 ✨', () => setScreen('ending'), 'primary', true);
      else btn(300, 410, 180, 46, '下一夜 ▶', () => startLevel(L.index + 1), 'primary', true);
      btn(490, 410, 170, 46, '再玩一次', () => startLevel(L.index, true), 'light');
    } else {
      btn(300, 410, 180, 46, '再試一次', () => startLevel(L.index, true), 'primary', true);
      btn(490, 410, 170, 46, '選擇夜晚', () => setScreen('levels'), 'light');
    }
    btn(400, 466, 160, 32, '回到標題', () => setScreen('title'), 'ghost');
  }

  // ---------- 畫面：選單 ----------
  function drawNightSky(top = '#151436', mid = '#3a2f6e', bot = '#c98fb0') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(0.62, mid); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const s of SKY_STARS) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.2 + s.ph));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHills() {
    ctx.fillStyle = '#2b4a5c';
    ctx.beginPath(); ctx.moveTo(0, 420);
    ctx.bezierCurveTo(180, 360, 330, 400, 480, 390);
    ctx.bezierCurveTo(650, 378, 800, 340, 960, 395);
    ctx.lineTo(960, 600); ctx.lineTo(0, 600); ctx.fill();
    ctx.fillStyle = '#3d6f57';
    ctx.beginPath(); ctx.moveTo(0, 470);
    ctx.bezierCurveTo(240, 455, 700, 455, 960, 468);
    ctx.lineTo(960, 600); ctx.lineTo(0, 600); ctx.fill();
    ctx.fillStyle = '#4a8063';
    ctx.fillRect(0, 520, W, 80);
  }

  function renderMenuScene() {
    drawNightSky();
    Art.moon(ctx, 790, 120, 48, time);
    // 雲
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 290 + time * 8) % (W + 300)) - 150, cy = 90 + i * 55;
      ctx.beginPath(); ctx.ellipse(cx, cy, 80, 16, 0, 0, TAU); ctx.ellipse(cx + 40, cy - 10, 50, 14, 0, 0, TAU); ctx.fill();
    }
    drawHills();
    Art.fenceH(ctx, MENU_FENCE_X - 36, MENU_FENCE_X + 36, MENU_GROUND + 2);
    for (const s of menu.sheep) Art.sheep(ctx, s);
    for (const p of menu.pops) {
      const k = p.t / 1.6, s = p.t < 0.2 ? easeOutBack(p.t / 0.2) : 1;
      ctx.save();
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.translate(p.x, MENU_GROUND - 90 - k * 40); ctx.scale(s, s);
      text(ctx, String(p.n), 0, 0, 30, p.gold ? '#ffe27a' : '#ffffff', 'center', 'bold', 'rgba(30,20,70,0.8)', 5);
      ctx.restore();
    }
    drawParts(menu.parts);
  }

  function renderTitle() {
    renderMenuScene();
    ctx.save();
    ctx.shadowColor = 'rgba(255,230,160,0.8)'; ctx.shadowBlur = 24;
    text(ctx, '數羊入夢', 480, 150, 78, '#fff7dc', 'center', 'bold', 'rgba(60,40,110,0.9)', 8);
    ctx.restore();
    text(ctx, 'COUNTING SHEEP · 牧羊犬的夢境任務', 480, 212, 16, '#e3d9ff');
    wrapText('小咩睡不著。夢裡的牧羊犬「阿嗚」要把羊一隻一隻趕過柵欄——每數一隻，就離夢鄉更近一步。', 480, 252, 560, 16, '#d8d0f5', 24);
    btn(240, 532, 160, 48, '開始遊戲', () => startLevel(Math.min(save.unlocked, LEVELS.length) - 1), 'primary', true);
    btn(410, 532, 140, 48, '選擇夜晚', () => setScreen('levels'), 'light');
    btn(560, 532, 140, 48, '玩法說明', () => setScreen('help'), 'light');
    const totalStars = save.stars.reduce((a, b) => a + b, 0);
    drawStar(ctx, 30, 30, 11, '#ffd75e');
    text(ctx, `${totalStars} / ${LEVELS.length * 3}`, 48, 31, 16, '#ffffff', 'left');
    iconBtn(928, 32, 17, 'sound', () => Sound.toggle());
  }

  function renderLevels() {
    renderMenuScene();
    dim(0.35);
    text(ctx, '選擇夜晚', 480, 70, 36, '#ffffff', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
    const cw = 160, ch = 230, gap = 18, x0 = (W - (cw * 5 + gap * 4)) / 2, y0 = 120;
    LEVELS.forEach((def, i) => {
      const x = x0 + i * (cw + gap), y = y0;
      const locked = i >= save.unlocked;
      const hov = !locked && pointer.x >= x && pointer.x <= x + cw && pointer.y >= y && pointer.y <= y + ch;
      const lift = hov ? -4 : 0;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, x, y + 6, cw, ch, 18); ctx.fill();
      ctx.fillStyle = locked ? 'rgba(40,34,80,0.9)' : (hov ? 'rgba(90,76,170,0.97)' : 'rgba(62,52,130,0.95)');
      rr(ctx, x, y + lift, cw, ch, 18); ctx.fill();
      ctx.strokeStyle = hov ? '#ffe27a' : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, `第${cnOrd(i + 1)}夜`, x + cw / 2, y + 30 + lift, 16, '#c9b6ff');
      text(ctx, def.name, x + cw / 2, y + 60 + lift, 21, locked ? '#8f87bd' : '#ffffff');
      if (locked) {
        ctx.fillStyle = '#8f87bd';
        rr(ctx, x + cw / 2 - 14, y + 108 + lift, 28, 22, 4); ctx.fill();
        ctx.strokeStyle = '#8f87bd'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x + cw / 2, y + 108 + lift, 9, Math.PI, 0); ctx.stroke();
        text(ctx, '完成前一夜解鎖', x + cw / 2, y + 160 + lift, 13, '#8f87bd', 'center', 'normal');
      } else {
        const t = i === 0 ? 'white' : i === 2 ? 'black' : i === 3 ? 'golden' : 'white';
        Art.sheep(ctx, { x: x + cw / 2 - 2, y: y + 128 + lift, z: 0, dir: 1, phase: time * 2 + i, moving: false, type: t, scale: 1.5, blink: Math.sin(time * 2 + i) > 0.97 });
        for (let k = 0; k < 3; k++) drawStar(ctx, x + cw / 2 - 30 + k * 30, y + 162 + lift, 11, k < save.stars[i] ? '#ffd75e' : 'rgba(255,255,255,0.18)');
        text(ctx, `羊 ${def.sheep}．目標 ${def.need}`, x + cw / 2, y + 190 + lift, 13, '#d8d2ff', 'center', 'normal');
        text(ctx, save.best[i] ? `最佳 ${save.best[i]}` : '尚未通過', x + cw / 2, y + 210 + lift, 12, '#a9a2d6', 'center', 'normal');
        buttons.push({ x, y, w: cw, h: ch, onClick: () => startLevel(i) });
      }
      ctx.restore();
    });
    btn(400, 400, 160, 46, '返回', () => setScreen('title'), 'light', true);
  }

  function renderHelp() {
    renderMenuScene();
    dim(0.4);
    panel(90, 40, 780, 470);
    text(ctx, '玩法說明', 480, 82, 30, '#ffffff');
    const rows = [
      ['移動', 'WASD／方向鍵；或用滑鼠、手指按住畫面，阿嗚會跑過去'],
      ['吠叫', '空白鍵（或右下角「汪！」）：嚇羊跑更遠、把夢魘狼嚇散'],
      ['目標', '羊會躲開阿嗚。繞到羊的後面，把牠們推過羊圈的紅白矮柵欄'],
      ['數羊', '每跳過一隻就數一隻。天亮（時間到）前數到目標數量即可過關'],
      ['星星', '過關 ★／全部數到 ★／剩下 30% 以上時間 ★'],
      ['其他', 'P／Esc 暫停．M 靜音'],
    ];
    rows.forEach(([k, v], i) => {
      const y = 128 + i * 34;
      ctx.fillStyle = 'rgba(255,226,122,0.18)'; rr(ctx, 130, y - 13, 64, 26, 13); ctx.fill();
      text(ctx, k, 162, y, 15, '#ffe27a');
      text(ctx, v, 212, y, 15, '#ece8ff', 'left', 'normal');
    });
    const cy = 420;
    ctx.fillStyle = 'rgba(190,220,170,0.16)'; rr(ctx, 120, 360, 720, 130, 18); ctx.fill();
    const items = [
      ['white', '白羊', '普通的羊'], ['black', '黑羊', '固執，只怕吠叫'], ['golden', '金羊', '膽小又快 +500'],
    ];
    items.forEach(([t, n, d], i) => {
      const x = 180 + i * 165;
      Art.sheep(ctx, { x, y: cy + 10, z: 0, dir: 1, phase: time * 2 + i, moving: false, type: t, scale: 1.4 });
      text(ctx, n, x + 2, cy + 34, 15, '#ffffff');
      text(ctx, d, x + 2, cy + 54, 12, '#c9c2ee', 'center', 'normal');
    });
    Art.dog(ctx, { x: 675, y: cy + 10, dir: 1, phase: 0, moving: false, wag: time * 8, bark: 0 });
    text(ctx, '阿嗚', 678, cy + 34, 15, '#ffffff');
    text(ctx, '你操控的牧羊犬', 678, cy + 54, 12, '#c9c2ee', 'center', 'normal');
    Art.wolf(ctx, { x: 790, y: cy + 10, dir: -1, phase: time * 6, alpha: 0.95 }, time);
    text(ctx, '夢魘狼', 790, cy + 34, 15, '#d9c8ff');
    text(ctx, '會叼走羊', 790, cy + 54, 12, '#c9c2ee', 'center', 'normal');
    btn(400, 524, 160, 44, '知道了', () => setScreen('title'), 'primary', true);
  }

  function renderEnding() {
    drawNightSky('#0d0c26', '#2a2160', '#6c4f8f');
    Art.moon(ctx, 480, 150, 70, time);
    drawHills();
    const row = 9;
    for (let i = 0; i < row; i++) {
      const x = 130 + i * 88, y = 500 + (i % 2) * 22;
      const type = i === 4 ? 'golden' : (i === 2 || i === 7) ? 'black' : 'white';
      Art.sheep(ctx, { x, y, z: 0, dir: i % 2 ? -1 : 1, phase: 0, moving: false, type, sleep: true, scale: 1.2 });
      if (Math.random() < 0.012) addPart(menu.parts, { type: 'z', x: x + 12, y: y - 30, vx: 6, vy: -16, life: 2 });
    }
    Art.dog(ctx, { x: 870, y: 560, dir: -1, phase: 0, moving: false, wag: time * 3, bark: 0 });
    drawParts(menu.parts);
    const a = clamp(screenT / 1.5, 0, 1);
    ctx.globalAlpha = a;
    ctx.save(); ctx.shadowColor = 'rgba(255,230,160,0.8)'; ctx.shadowBlur = 20;
    text(ctx, 'Zzz……晚安，小咩。', 480, 275, 40, '#fff7dc', 'center', 'bold', 'rgba(40,30,90,0.9)', 6);
    ctx.restore();
    const totalStars = save.stars.reduce((x, y) => x + y, 0), totalBest = save.best.reduce((x, y) => x + y, 0);
    text(ctx, `阿嗚把每一隻羊都數完了。你收集了 ★ ${totalStars} / ${LEVELS.length * 3}，總分 ${totalBest}`, 480, 325, 17, '#e6e0ff', 'center', 'normal');
    text(ctx, '感謝遊玩《數羊入夢》', 480, 358, 15, '#c9b6ff', 'center', 'normal');
    ctx.globalAlpha = 1;
    if (screenT > 1.2) btn(390, 395, 180, 44, '回到標題', () => setScreen('title'), 'primary', true);
  }

  // ---------- 主迴圈 ----------
  function update(dt) {
    screenT += dt;
    updateMenu(dt);
    if (screen === 'play') updateLevel(G, dt, true);
    else if (screen === 'result' || screen === 'intro') updateLevel(G, dt, false);
  }

  function render() {
    buttons = [];
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    switch (screen) {
      case 'title': renderTitle(); break;
      case 'levels': renderLevels(); break;
      case 'help': renderHelp(); break;
      case 'intro': renderLevel(G, false); renderIntro(); break;
      case 'play': renderLevel(G, true); break;
      case 'pause': renderLevel(G, false); renderPause(); break;
      case 'result': renderLevel(G, true); renderResult(); break;
      case 'ending': renderEnding(); break;
    }
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    canvas.width = Math.max(1, Math.floor(W * s * dpr));
    canvas.height = Math.max(1, Math.floor(H * s * dpr));
    scale = canvas.width / W;
    if (G) G.bg = renderBackground(G);
  }
  window.addEventListener('resize', resize);
  resize();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 測試用：在主控台輸入 SheepDebug.state() 檢視狀態
  window.SheepDebug = {
    state: () => ({ screen, level: G && G.index, penned: G && G.penned, lost: G && G.lost, timeLeft: G && G.timeLeft, free: G && G.sheep.filter(s => s.state === 'free').length }),
    start: i => startLevel(i, true),
    herdAll: () => { if (G) for (const s of G.sheep) if (s.state === 'free') { s.x = G.pen.gateC[0] + G.pen.normal[0] * 3; s.y = G.pen.gateC[1] + G.pen.normal[1] * 3; } },
    go: s => setScreen(s),
    reset: () => { save = { unlocked: 1, stars: [0, 0, 0, 0, 0], best: [0, 0, 0, 0, 0] }; persist(); },
    key: (k, down) => { keys[k] = down; },
    bark: () => bark(),
    step: sec => { for (let i = 0; i < sec * 60; i++) { time += 1 / 60; update(1 / 60); } render(); },
    dog: () => G && { x: Math.round(G.dog.x), y: Math.round(G.dog.y) },
    sheep: () => G && G.sheep.map(s => [Math.round(s.x), Math.round(s.y), s.state[0]]),
  };
})();
