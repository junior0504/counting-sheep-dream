'use strict';
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let scale = 1;

  // ---------- 存檔 ----------
  const SAVE_KEY = 'sheepdream_v2';
  function blankSave() {
    return { unlocked: 1, stars: LEVELS.map(() => 0), best: LEVELS.map(() => 0), endless: { score: 0, count: 0, wave: 0 } };
  }
  function loadSave() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (d && Array.isArray(d.stars)) {
        const b = blankSave();
        return {
          unlocked: d.unlocked || 1,
          stars: b.stars.map((v, i) => d.stars[i] || 0),
          best: b.best.map((v, i) => (d.best && d.best[i]) || 0),
          endless: Object.assign(b.endless, d.endless || {}),
        };
      }
    } catch (e) { /* ignore */ }
    return blankSave();
  }
  let save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  const endlessUnlocked = () => save.unlocked >= 3;

  // ---------- 常數與狀態 ----------
  let screen = 'title', screenT = 0, time = 0, G = null;
  const keys = {};
  const pointer = { x: -999, y: -999, down: false, id: null };
  let buttons = [];
  const BARK = { x: 894, y: 534, r: 40 };
  const DASH = { x: 812, y: 558, r: 26 };
  const BARK_CD = 1.1, DASH_CD = 1.4, COMBO_WIN = 3.2;
  const DOG_R = 150;
  const GATES = ['bottom', 'right', 'top', 'left'];
  const GATE_NAME = { bottom: '下面', right: '右邊', top: '上面', left: '左邊' };
  const SKY_STARS = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * 400, r: rand(0.6, 1.9), ph: rand(0, TAU) }));
  const menu = { sheep: [], spawnT: 0, count: 0, pops: [], parts: [] };

  function setScreen(s) { screen = s; screenT = 0; pointer.down = false; }

  const SHEEP_TYPES = {
    white: { timid: 1, calm: 24, flee: 128, pitch: 1, pts: 100, time: 4 },
    black: { timid: 0.38, calm: 16, flee: 100, pitch: 0.8, pts: 150, time: 5 },
    golden: { timid: 1.45, calm: 36, flee: 165, pitch: 1.3, pts: 500, time: 8 },
    sleepy: { timid: 0.9, calm: 18, flee: 115, pitch: 0.9, pts: 150, time: 5 },
    ram: { timid: 0.7, calm: 20, flee: 122, pitch: 0.62, pts: 250, time: 6, scale: 1.15 },
  };
  const SHEEP_NAME = { white: '白羊', black: '黑羊', golden: '金羊', sleepy: '瞌睡羊', ram: '公羊' };

  const ITEM_INFO = {
    bone: { name: '骨頭', tip: '骨頭出現了！撿起來可以加速 6 秒', got: '加速！' },
    moon: { name: '月亮糖', tip: '月亮糖出現了！撿起來，夜晚多 12 秒', got: '+12 秒' },
    note: { name: '搖籃曲', tip: '搖籃曲音符！撿起來，附近的羊會乖乖跟著你走', got: '羊兒跟我來～♪' },
    star: { name: '星星', tip: '', got: '+50' },
  };

  function makeSheep(x, y, type) {
    const P = SHEEP_TYPES[type];
    return {
      x, y, z: 0, vx: 0, vy: 0, type, p: P, scale: P.scale || 1, state: 'free', fear: 0, panicT: 0,
      dir: Math.random() < 0.5 ? 1 : -1, phase: rand(0, TAU), moving: false,
      wanderT: rand(0, 2), wanderA: rand(0, TAU), grazing: true, blink: false, blinkT: rand(1, 5),
      baaT: rand(3, 12), scared: false, jt: 0, sx: 0, sy: 0, tx: 0, ty: 0,
      restT: 0, sleep: false, zzT: rand(0.5, 2), gx: x, gy: y, seedR: Math.random(), sparkT: 0,
      doze: false, awakeT: 0, dozeAfter: rand(2.5, 5),
      rage: null, rageT: 0, ramCd: rand(1, 3), cx: 0, cy: 0, shakeX: 0, angry: false,
    };
  }

  function makeWolf(delay, speed) {
    return { x: -100, y: -100, vx: 0, vy: 0, dir: 1, phase: 0, state: 'hidden', t: delay, alpha: 0, speed, stateT: 0 };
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

  function setGate(L, side) {
    L.pen = makePen({ ...L.def.pen, gate: side });
    L.solids = L.rects.concat(L.pen.walls);
    L.drawables = buildStaticDrawables(L);
    puffs(L.parts, L.pen.gateC[0], L.pen.gateC[1] - 10, 14, '#fff7c2', 90);
  }

  // ---------- 關卡建立 ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const pick = a => a[(Math.random() * a.length) | 0];

  function newLevel(i) {
    const def = i < 0 ? ENDLESS : LEVELS[i];
    const pen = makePen(def.pen);
    const rects = def.rects.map(r => ({ ...r }));
    const circles = def.circles.map(c => ({ ...c, cr: c.type === 'tree' ? c.r * 0.55 : c.r }));
    const L = {
      def, index: i, endless: !!def.endless, pen, rects, circles, solids: rects.concat(pen.walls),
      sheep: [], wolves: [], parts: [], items: [],
      dog: { x: def.dog[0], y: def.dog[1], vx: 0, vy: 0, dir: 1, phase: 0, moving: false, wag: 0, bark: 0, cd: 0, dizzy: 0, boostT: 0, dashT: 0, dashCd: 0, dashX: 1, dashY: 0 },
      elapsed: 0, bonusTime: 0, timeLeft: def.time, penned: 0, lost: 0, goldenPenned: 0,
      score: 0, combo: 0, comboT: 0, maxCombo: 0,
      countText: '', countSub: '', countT: 99, countColor: '#fff', banner: null,
      tipText: '', tipT: 0, tipStage: 0, tipStageT: 0, moved: 0, barked: false, dashed: false, seenItems: {},
      itemT: 6, eventT: rand(20, 28), windT: 0, windK: 0, windX: 0, windY: 0, windDur: 7, starLeft: 0, starTimer: 0, lullabyT: 0,
      wave: 0, waveDelay: 1.2, spawnQueue: [], gateIdx: 0,
      done: false, doneT: 0, win: false, result: null, shake: 0, wolfTipShown: false, lastTick: -1, drawables: null,
    };
    const types = [];
    for (const [t, n] of Object.entries(def.mix || {})) for (let k = 0; k < n; k++) types.push(t);
    while (types.length < def.sheep) types.push('white');
    shuffle(types).forEach(t => { const p = findSpawn(L, def.area); L.sheep.push(makeSheep(p.x, p.y, t)); });
    def.wolves.forEach(w => L.wolves.push(makeWolf(w.delay, def.wolfSpeed || 95)));
    if (def.tutorial) L.tipText = TUTORIAL[0].t;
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

  function findSpawn(L, a, dogDist = 130) {
    for (let k = 0; k < 400; k++) {
      const x = rand(a.x, a.x + a.w), y = rand(a.y, a.y + a.h);
      if (blockedAt(L, x, y, 18)) continue;
      if (L.sheep.some(s => (s.state === 'free' || s.state === 'drop') && hyp(s.x - x, s.y - y) < 30)) continue;
      if (hyp(x - L.dog.x, y - L.dog.y) < dogDist) continue;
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

  // 可以排序的靜態物件（樹、柵欄……），依照「腳底的 y」排序，做出前後遮擋。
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
    const signX = p.gate === 'top' ? p.x + 22 : p.x + 30;
    list.push({ y: p.y + p.T + 1, draw: () => Art.sign(ctx, signX, p.y + p.T, '數羊處') });
    return list;
  }

  // ---------- 碰撞 ----------
  function circleRect(e, r, rc) {
    const cx = clamp(e.x, rc.x, rc.x + rc.w), cy = clamp(e.y, rc.y, rc.y + rc.h);
    const dx = e.x - cx, dy = e.y - cy;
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
  function addPart(arr, p) { p.t = 0; p.max = p.life; arr.push(p); if (arr.length > 500) arr.shift(); }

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
        if (p.type === 'bubble') sparks(arr, p.x + Math.sin(p.t * 3) * 8, p.y, 10, p.dream ? '#ffe9a8' : '#d9c8ff', 90);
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
        case 'spark':
          ctx.globalAlpha = 1 - k;
          drawStar(ctx, p.x, p.y, p.size * (1 - k * 0.5), p.color);
          break;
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
        case 'note':
          ctx.globalAlpha = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
          text(ctx, p.text || '♪', p.x + Math.sin(p.t * 4) * 6, p.y, 16, '#e7dcff', 'center', 'bold', 'rgba(90,50,160,0.8)', 3);
          break;
        case 'smoke':
          ctx.globalAlpha = (1 - k) * 0.6; ctx.fillStyle = '#5b3d8a';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k), 0, TAU); ctx.fill();
          break;
        case 'firefly': {
          ctx.globalAlpha = Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(p.t * 6 + p.seed));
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
          gr.addColorStop(0, 'rgba(255,255,255,0.55)');
          gr.addColorStop(1, p.dream ? 'rgba(255,220,150,0.22)' : 'rgba(180,160,255,0.18)');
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

  // ---------- 提示與橫幅 ----------
  const TUTORIAL = [
    { t: '用 WASD／方向鍵 移動牧羊犬「阿嗚」（也可以按住滑鼠或手指）', done: L => L.moved > 240 },
    { t: '羊會躲開阿嗚——繞到羊群的「另一邊」，把牠們往右邊的羊圈推', done: L => L.tipStageT > 7 },
    { t: '按 空白鍵（或右下角「汪！」）吠叫，羊會被嚇得跑更遠', done: L => L.barked },
    { t: '按 Shift（或「衝」按鈕）短衝刺，快速繞到羊群後面', done: L => L.dashed },
    { t: '讓羊跳過羊圈入口的紅白矮柵欄，每跳過一隻，就數一隻羊', done: L => L.penned >= 1 },
  ];

  function updateTips(L, dt) {
    if (L.def.tutorial && L.tipStage < TUTORIAL.length) {
      L.tipStageT += dt;
      if (TUTORIAL[L.tipStage].done(L)) {
        L.tipStage++; L.tipStageT = 0;
        if (L.tipStage < TUTORIAL.length) L.tipText = TUTORIAL[L.tipStage].t;
        else showTip(L, '很好！讓羊一隻接一隻跳進去，會有「連數」加分喔～', 5);
      }
      return;
    }
    if (L.tipT > 0) { L.tipT -= dt; if (L.tipT <= 0) L.tipText = ''; }
  }

  function showTip(L, t, dur = 6) { L.tipText = t; L.tipT = dur; }
  function banner(L, t, sub = '') { L.banner = { text: t, sub, t: 0 }; }

  // ---------- 羊 ----------
  function baa(s) { Sound.baa(s.p.pitch * rand(0.92, 1.08)); }

  function startJump(L, s) {
    const p = L.pen, [nx, ny] = p.normal, inn = p.inner;
    s.state = 'jump'; s.jt = 0; s.sx = s.x; s.sy = s.y; s.rage = null; s.angry = false; s.shakeX = 0; s.doze = false;
    s.tx = clamp(s.x + nx * (p.T + 40), inn.x, inn.x + inn.w);
    s.ty = clamp(s.y + ny * (p.T + 40), inn.y, inn.y + inn.h);
    if (nx) s.dir = nx;
    Sound.jump();
  }

  function onCounted(L, s) {
    L.penned++;
    L.combo = L.comboT > 0 ? L.combo + 1 : 1;
    L.comboT = COMBO_WIN;
    L.maxCombo = Math.max(L.maxCombo, L.combo);
    const mult = Math.min(2.5, 1 + 0.25 * (L.combo - 1));
    const pts = Math.round(s.p.pts * mult);
    L.score += pts;
    // 無盡模式：越後面的波數，每隻羊加的時間越少，夜晚終究會結束
    const addT = L.endless ? Math.round(s.p.time * Math.max(0.4, 1 - 0.07 * (L.wave - 1)) * 10) / 10 : 0;
    if (L.endless) L.bonusTime += addT;
    L.countT = 0;
    L.countText = `${cn(L.penned)}隻羊……`;
    L.countColor = '#ffffff';
    L.countSub = '';
    if (s.type === 'golden') { L.goldenPenned++; L.countColor = '#ffe27a'; L.countSub = '金色的羊！'; Sound.golden(); sparks(L.parts, s.x, s.y - s.z - 14, 20, '#ffe27a', 160); }
    else if (s.type !== 'white') L.countSub = `${SHEEP_NAME[s.type]}也進來了！`;
    if (L.combo >= 2) L.countSub = `連數 ×${L.combo}！` + (L.countSub ? '　' + L.countSub : '');
    Sound.count(L.penned);
    Sound.combo(L.combo);
    floatText(L.parts, `+${pts}${L.endless ? `  +${addT}秒` : ''}`, s.x, s.y - s.z - 34, s.type === 'golden' || L.combo >= 3 ? '#ffe27a' : '#ffffff', 18);
    sparks(L.parts, s.x, s.y - s.z - 14, 8 + L.combo * 2, '#fff7c2', 90 + L.combo * 10);
    if (Math.random() < 0.6) baa(s);
  }

  function wakeSheep(L, s, scared) {
    if (!s.doze) return;
    s.doze = false; s.awakeT = 0; s.dozeAfter = rand(3.5, 7);
    floatText(L.parts, '!?', s.x, s.y - 40, '#ffffff', 16);
    if (scared) { s.fear = Math.max(s.fear, 0.8); s.panicT = 0.6; }
  }

  // 公羊：靠太近會先低頭蓄力，再朝阿嗚衝過去。回傳 true 表示這一幀由公羊邏輯處理。
  function updateRam(L, s, dt) {
    const d = L.dog;
    const dx = d.x - s.x, dy = d.y - s.y, dist = hyp(dx, dy) || 1;
    s.ramCd -= dt;
    if (!s.rage) {
      if (s.ramCd <= 0 && dist < 78 && d.dizzy <= 0 && L.lullabyT <= 0 && !L.done) {
        s.rage = 'wind'; s.rageT = 0.6; s.angry = true;
        Sound.ram();
        floatText(L.parts, '💢', s.x, s.y - 46, '#ff7a6a', 20);
      } else return false;
    }
    if (s.rage === 'wind') {
      s.rageT -= dt;
      const k = Math.exp(-dt * 10); s.vx *= k; s.vy *= k;
      s.dir = dx > 0 ? 1 : -1;
      s.shakeX = rand(-1.6, 1.6);
      if (Math.random() < dt * 14) addPart(L.parts, { type: 'puff', x: s.x - s.dir * 14, y: s.y - 2, vx: -s.dir * 30, vy: -10, life: 0.4, size: 3, color: 'rgba(240,230,190,0.9)', drag: 3 });
      if (s.rageT <= 0) { s.rage = 'charge'; s.rageT = 0.5; s.cx = dx / dist; s.cy = dy / dist; s.shakeX = 0; }
    } else if (s.rage === 'charge') {
      s.rageT -= dt;
      s.vx = s.cx * 300; s.vy = s.cy * 300;
      if (Math.random() < dt * 20) addPart(L.parts, { type: 'puff', x: s.x, y: s.y, vx: -s.vx * 0.1, vy: -8, life: 0.35, size: 4, color: 'rgba(240,230,190,0.9)', drag: 3 });
      if (dist < 28 && d.dizzy <= 0) {
        d.dizzy = 1.3; d.dashT = 0;
        d.vx = s.cx * 380; d.vy = s.cy * 380;
        Sound.dizzy();
        L.shake = 0.25;
        sparks(L.parts, d.x, d.y - 24, 10, '#ffe27a', 120);
        floatText(L.parts, '暈～', d.x, d.y - 50, '#ffe27a', 20);
        s.rageT = 0; s.vx *= -0.3; s.vy *= -0.3;
      }
      if (s.rageT <= 0) { s.rage = null; s.angry = false; s.ramCd = rand(3.5, 5); }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    collide(L, s, 13, true);
    s.moving = hyp(s.vx, s.vy) > 8; s.phase += hyp(s.vx, s.vy) * dt * 0.22;
    checkPen(L, s);
    return true;
  }

  function checkPen(L, s) {
    const p = L.pen;
    if (s.state === 'free' && s.x > p.x && s.x < p.x + p.w && s.y > p.y && s.y < p.y + p.h) startJump(L, s);
  }

  function updateSheep(L, s, dt) {
    s.blinkT -= dt;
    if (s.blinkT < 0) { s.blink = true; if (s.blinkT < -0.13) { s.blink = false; s.blinkT = rand(2, 5); } }
    if (s.type === 'golden') {
      s.sparkT -= dt;
      if (s.sparkT <= 0) { s.sparkT = rand(0.25, 0.6); addPart(L.parts, { type: 'spark', x: s.x + rand(-14, 14), y: s.y - s.z - rand(8, 28), vx: 0, vy: -15, life: 0.7, size: rand(2, 4), color: '#fff2a8' }); }
    }

    if (s.state === 'drop') {
      s.z -= dt * 300;
      s.phase += dt * 2;
      if (s.z <= 0) {
        s.z = 0; s.state = 'free';
        puffs(L.parts, s.x, s.y, 8, '#ffffff', 60);
        if (Math.random() < 0.5) baa(s);
      }
      return;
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
      if (L.endless && s.restT > 5.5) {
        // 無盡模式：睡著的羊化成夢泡泡飄走，讓出空間
        s.state = 'gone';
        addPart(L.parts, { type: 'bubble', x: s.x, y: s.y - 20, vx: 0, vy: -42, life: 2, sheepType: s.type, dream: true });
        return;
      }
      if (!s.sleep) {
        s.wanderT -= dt;
        if (s.wanderT <= 0) { s.wanderT = rand(1, 3); s.gx = rand(inn.x, inn.x + inn.w); s.gy = rand(inn.y, inn.y + inn.h); }
        const dx = s.gx - s.x, dy = s.gy - s.y, d = hyp(dx, dy);
        if (d > 4) { s.vx = lerp(s.vx, dx / d * 26, dt * 3); s.vy = lerp(s.vy, dy / d * 26, dt * 3); }
        else { s.vx *= 0.8; s.vy *= 0.8; }
        if (s.restT > (L.endless ? 2 : 4) + s.seedR * 4) s.sleep = true;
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

    // ----- 自由行動 -----
    const P = s.p, dog = L.dog;
    let dx = s.x - dog.x, dy = s.y - dog.y, d = hyp(dx, dy) || 1;

    // 瞌睡羊：冷靜一陣子就會睡著，睡著時完全不動
    if (s.type === 'sleepy') {
      if (s.doze) {
        if (d < 30) wakeSheep(L, s, true);
        else if (L.lullabyT > 0 && d < 280) wakeSheep(L, s, false);
        for (const w of L.wolves) if (w.state !== 'hidden' && hyp(w.x - s.x, w.y - s.y) < 75) wakeSheep(L, s, true);
      }
      if (s.doze) {
        const k = Math.exp(-dt * 8); s.vx *= k; s.vy *= k;
        if (L.windK > 0) { s.vx += L.windX * L.windK * 40 * dt; s.vy += L.windY * L.windK * 40 * dt; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        collide(L, s, 12, true);
        s.moving = false;
        s.zzT -= dt;
        if (s.zzT <= 0) { s.zzT = rand(1.2, 2.2); addPart(L.parts, { type: 'z', x: s.x + 12 * s.dir, y: s.y - 24, vx: 6 * s.dir, vy: -16, life: 1.8 }); }
        checkPen(L, s);
        return;
      }
      if (s.fear < 0.12 && L.lullabyT <= 0) {
        s.awakeT += dt;
        if (s.awakeT > s.dozeAfter) { s.doze = true; s.zzT = 0.2; s.vx *= 0.3; s.vy *= 0.3; }
      } else s.awakeT = 0;
    }

    if (s.type === 'ram' && updateRam(L, s, dt)) return;

    let ax = 0, ay = 0;
    const R = DOG_R * (dog.dashT > 0 ? 1.25 : 1);
    if (L.lullabyT > 0 && d < 280) {
      // 搖籃曲：羊跟著阿嗚走
      if (d > 55) { ax -= dx / d * 380; ay -= dy / d * 380; }
      else { ax += dx / d * 220; ay += dy / d * 220; }
      s.fear = Math.max(s.fear, 0.45);
      if (Math.random() < dt * 0.8) addPart(L.parts, { type: 'note', text: '♥', x: s.x, y: s.y - 34, vx: 0, vy: -18, life: 1.2 });
    } else if (d < R) {
      const f = 1 - d / R, k = f * f * 1150 * P.timid;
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
        if (d < 30 && d > 0.01) { const k = (30 - d) / 30 * 520; ax += dx / d * k; ay += dy / d * k; }
        if (o.doze || o.rage) continue;
        n++; cx += o.x; cy += o.y; avx += o.vx; avy += o.vy;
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
    if (L.windK > 0) {
      ax += L.windX * L.windK * 95; ay += L.windY * L.windK * 95;
      s.fear = Math.max(s.fear, 0.35 * L.windK);
    }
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
    checkPen(L, s);
  }

  // ---------- 牧羊犬 ----------
  function readInput(L) {
    let ix = 0, iy = 0;
    if (keys.arrowleft || keys.a) ix -= 1;
    if (keys.arrowright || keys.d) ix += 1;
    if (keys.arrowup || keys.w) iy -= 1;
    if (keys.arrowdown || keys.s) iy += 1;
    if (!ix && !iy && pointer.down) {
      const dx = pointer.x - L.dog.x, dy = pointer.y - L.dog.y, dist = hyp(dx, dy);
      if (dist > 10) { const k = Math.min(1, dist / 60); ix = dx / dist * k; iy = dy / dist * k; }
    }
    const il = hyp(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    return [ix, iy];
  }

  function updateDog(L, dt, input) {
    const d = L.dog;
    d.dizzy = Math.max(0, d.dizzy - dt);
    d.boostT = Math.max(0, d.boostT - dt);
    d.dashT = Math.max(0, d.dashT - dt);
    d.dashCd = Math.max(0, d.dashCd - dt);
    let [ix, iy] = input && d.dizzy <= 0 ? readInput(L) : [0, 0];
    if (d.dashT > 0) {
      d.vx = d.dashX * 540; d.vy = d.dashY * 540;
      if (Math.random() < dt * 40) addPart(L.parts, { type: 'puff', x: d.x - d.dashX * 12, y: d.y - 4, vx: 0, vy: -6, life: 0.35, size: 4, color: 'rgba(255,250,220,0.85)', drag: 3 });
    } else {
      const MAX = d.boostT > 0 ? 330 : 225;
      const a = Math.min(1, dt * (d.dizzy > 0 ? 3 : 9));
      d.vx += (ix * MAX - d.vx) * a; d.vy += (iy * MAX - d.vy) * a;
    }
    const ox = d.x, oy = d.y;
    d.x += d.vx * dt; d.y += d.vy * dt;
    collide(L, d, 12, false);
    L.moved += hyp(d.x - ox, d.y - oy);
    const sp = hyp(d.vx, d.vy);
    d.moving = sp > 20; d.phase += sp * dt * 0.09; d.wag += dt * (d.moving ? 14 : 8);
    if (d.vx > 10) d.dir = 1; else if (d.vx < -10) d.dir = -1;
    d.cd = Math.max(0, d.cd - dt); d.bark = Math.max(0, d.bark - dt * 4);
    if ((sp > 150 || d.boostT > 0) && d.moving && Math.random() < dt * 10) addPart(L.parts, { type: 'puff', x: d.x - d.dir * 10, y: d.y, vx: -d.vx * 0.1, vy: -10, life: 0.4, size: 3, color: d.boostT > 0 ? 'rgba(255,240,150,0.9)' : 'rgba(240,230,190,0.8)', drag: 3 });
    if (L.lullabyT > 0 && Math.random() < dt * 5) addPart(L.parts, { type: 'note', x: d.x + rand(-20, 20), y: d.y - 34, vx: rand(-8, 8), vy: -24, life: 1.3 });
  }

  function canAct() { return screen === 'play' && G && !G.done; }

  function bark() {
    if (!canAct()) return;
    const L = G, d = L.dog;
    if (d.cd > 0 || d.dizzy > 0) return;
    d.cd = BARK_CD; d.bark = 1; L.barked = true;
    Sound.bark();
    addPart(L.parts, { type: 'ring', x: d.x, y: d.y - 16, r0: 16, r1: 230, life: 0.5, color: '#fff7c2' });
    floatText(L.parts, '汪！', d.x + d.dir * 18, d.y - 46, '#fff7c2', 20);
    for (const s of L.sheep) {
      if (s.state !== 'free') continue;
      const dx = s.x - d.x, dy = s.y - d.y, dist = hyp(dx, dy) || 1;
      if (dist < 230) {
        if (s.doze) wakeSheep(L, s, true);
        if (s.rage) { s.rage = null; s.angry = false; s.shakeX = 0; s.ramCd = 2.5; }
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

  function dash() {
    if (!canAct()) return;
    const L = G, d = L.dog;
    if (d.dashCd > 0 || d.dizzy > 0) return;
    let [ix, iy] = readInput(L);
    if (!ix && !iy) { const v = hyp(d.vx, d.vy); if (v > 20) { ix = d.vx / v; iy = d.vy / v; } else { ix = d.dir; iy = 0; } }
    const l = hyp(ix, iy) || 1;
    d.dashX = ix / l; d.dashY = iy / l;
    d.dashT = 0.2; d.dashCd = DASH_CD; L.dashed = true;
    Sound.dash();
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
    if (byBark) { Sound.poof(); floatText(L.parts, '嗚……', w.x, w.y - 40, '#d9c8ff', 18); L.score += 30; }
    w.state = 'hidden'; w.t = byBark ? 8 : 9;
  }

  function catchSheep(L, w, s) {
    s.state = 'lost'; s.doze = false; s.rage = null;
    L.lost++;
    if (L.endless) { L.bonusTime -= 5; floatText(L.parts, '−5 秒', s.x, s.y - 40, '#d9c8ff', 18); }
    addPart(L.parts, { type: 'bubble', x: s.x, y: s.y - 20, vx: 0, vy: -38, life: 2.4, sheepType: s.type });
    Sound.lost();
    L.shake = 0.35;
    L.combo = 0; L.comboT = 0;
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
    if (L.lullabyT > 0 && w.state !== 'flee') { w.state = 'flee'; w.stateT = Math.min(4, L.lullabyT); }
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
    if (L.windK > 0) { tx += L.windX * L.windK * 0.5; ty += L.windY * L.windK * 0.5; }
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

  // ---------- 夢境道具 ----------
  function spawnItem(L, type) {
    const d = L.dog;
    let pos = null;
    for (let k = 0; k < 60; k++) {
      const x = rand(60, W - 60), y = rand(100, H - 40);
      if (blockedAt(L, x, y, 16)) continue;
      if (hyp(x - d.x, y - d.y) < (type === 'star' ? 40 : 110)) continue;
      if (hyp(x - BARK.x, y - BARK.y) < 70) continue;
      pos = { x, y }; break;
    }
    if (!pos) return;
    L.items.push({ type, x: pos.x, y: pos.y, z: type === 'star' ? 280 : 0, t: 0, life: type === 'star' ? 8 : 13 });
    if (type !== 'star' && !L.seenItems[type] && !L.def.tutorial) { L.seenItems[type] = true; showTip(L, ITEM_INFO[type].tip, 5); }
    if (type !== 'star') puffs(L.parts, pos.x, pos.y - 12, 8, '#fff7c2', 50);
  }

  function applyItem(L, it) {
    const d = L.dog;
    Sound.pickup();
    floatText(L.parts, ITEM_INFO[it.type].got, it.x, it.y - 40, it.type === 'note' ? '#e7dcff' : '#fff7c2', 18);
    sparks(L.parts, it.x, it.y - 16, 12, it.type === 'note' ? '#d9c8ff' : '#ffe27a', 120);
    if (it.type === 'bone') d.boostT = 6;
    else if (it.type === 'moon') L.bonusTime += 12;
    else if (it.type === 'note') { L.lullabyT = 6.5; for (const w of L.wolves) if (w.state !== 'hidden') { w.state = 'flee'; w.stateT = 4; } }
    else if (it.type === 'star') { L.score += 50; L.bonusTime += 2; }
  }

  function updateItems(L, dt) {
    if (L.def.items.length) {
      L.itemT -= dt;
      if (L.itemT <= 0) {
        L.itemT = rand(L.def.itemEvery * 0.8, L.def.itemEvery * 1.2);
        if (L.items.filter(i => i.type !== 'star').length < 3) spawnItem(L, pick(L.def.items));
      }
    }
    const d = L.dog;
    for (let i = L.items.length - 1; i >= 0; i--) {
      const it = L.items[i];
      if (it.z > 0) {
        it.z = Math.max(0, it.z - dt * 380);
        if (it.z === 0) { sparks(L.parts, it.x, it.y - 10, 6, '#fff7c2', 60); Sound.star(); }
        continue;
      }
      it.t += dt;
      if (it.t > it.life) { L.items.splice(i, 1); puffs(L.parts, it.x, it.y - 14, 5, 'rgba(255,255,255,0.7)', 30); continue; }
      if (hyp(it.x - d.x, it.y - d.y) < 28) { applyItem(L, it); L.items.splice(i, 1); }
    }
  }

  // ---------- 夢境事件 ----------
  function updateEvents(L, dt) {
    const ev = L.def.events;
    if (ev.length) {
      L.eventT -= dt;
      if (L.eventT <= 0) {
        L.eventT = rand(30, 40);
        const e = pick(ev);
        if (e === 'wind') {
          const a = ((Math.random() * 8) | 0) * Math.PI / 4;
          L.windX = Math.cos(a); L.windY = Math.sin(a); L.windT = L.windDur = 7;
          banner(L, '起風了！', '羊被吹得到處跑～小心別讓牠們跑散');
          Sound.wind();
        } else {
          L.starLeft = 9; L.starTimer = 0.6;
          banner(L, '流星雨！', '快去撿星星：+50 分、+2 秒');
        }
      }
    }
    if (L.windT > 0) {
      L.windT = Math.max(0, L.windT - dt);
      L.windK = Math.min(1, (L.windDur - L.windT) / 1, L.windT / 1);
    } else L.windK = 0;
    if (L.starLeft > 0) {
      L.starTimer -= dt;
      if (L.starTimer <= 0) { L.starTimer = 0.45; L.starLeft--; spawnItem(L, 'star'); }
    }
  }

  // ---------- 無盡模式 ----------
  function nextWave(L) {
    L.wave++;
    const w = L.wave, n = Math.min(12, 3 + w);
    for (let k = 0; k < n; k++) {
      const r = Math.random();
      let t = 'white';
      if (w >= 5 && r < 0.12) t = 'ram';
      else if (w >= 3 && r < 0.27) t = 'sleepy';
      else if (w >= 2 && r < 0.45) t = 'black';
      L.spawnQueue.push({ t: k * 0.3, type: t });
    }
    if (w >= 4 && w % 2 === 0) L.spawnQueue.push({ t: n * 0.3, type: 'golden' });
    if (w > 1 && w % 3 === 1) {
      L.gateIdx = (L.gateIdx + 1) % GATES.length;
      setGate(L, GATES[L.gateIdx]);
      banner(L, `第 ${w} 波：入口換到${GATE_NAME[GATES[L.gateIdx]]}了！`, '看清楚紅白柵欄在哪裡');
      Sound.gate();
    } else banner(L, `第 ${w} 波`, `${L.spawnQueue.length} 隻羊從夢裡掉下來了！`);
    const want = w >= 9 ? 3 : w >= 6 ? 2 : w >= 3 ? 1 : 0;
    while (L.wolves.length < want) L.wolves.push(makeWolf(3, (L.def.wolfSpeed || 92) + w * 1.5));
    Sound.drop();
  }

  function updateEndless(L, dt) {
    for (let i = L.spawnQueue.length - 1; i >= 0; i--) {
      const q = L.spawnQueue[i];
      q.t -= dt;
      if (q.t <= 0) {
        L.spawnQueue.splice(i, 1);
        const p = findSpawn(L, L.def.area, 110);
        const s = makeSheep(p.x, p.y, q.type);
        s.state = 'drop'; s.z = rand(250, 320);
        L.sheep.push(s);
      }
    }
    let active = 0;
    for (const s of L.sheep) if (s.state === 'free' || s.state === 'drop' || s.state === 'jump') active++;
    if (active + L.spawnQueue.length <= 2) {
      L.waveDelay -= dt;
      if (L.waveDelay <= 0) { nextWave(L); L.waveDelay = 2.5; }
    }
    if (L.sheep.length > 80) L.sheep = L.sheep.filter(s => s.state !== 'gone' && s.state !== 'lost');
  }

  // ---------- 關卡流程 ----------
  function updateLevel(L, dt, active) {
    const running = active && !L.done;
    if (running) {
      L.elapsed += dt;
      const sec = Math.ceil(L.timeLeft);
      if (sec <= 10 && sec !== L.lastTick && sec > 0) { L.lastTick = sec; Sound.tick(); }
    }
    L.timeLeft = Math.max(0, L.def.time + L.bonusTime - L.elapsed);
    updateDog(L, dt, running && screen === 'play');
    if (running) {
      updateItems(L, dt);
      updateEvents(L, dt);
      if (L.endless) updateEndless(L, dt);
    } else L.windK = Math.max(0, L.windK - dt);
    L.lullabyT = Math.max(0, L.lullabyT - dt);
    if (L.comboT > 0) { L.comboT = Math.max(0, L.comboT - dt); if (L.comboT === 0) L.combo = 0; }
    for (const s of L.sheep) if (s.state !== 'lost' && s.state !== 'gone') updateSheep(L, s, dt);
    for (let i = 0; i < L.sheep.length; i++) {
      const a = L.sheep[i]; if (a.state !== 'free') continue;
      for (let j = i + 1; j < L.sheep.length; j++) {
        const b = L.sheep[j]; if (b.state !== 'free') continue;
        const dx = a.x - b.x, dy = a.y - b.y, d = hyp(dx, dy);
        if (d < 22 && d > 0.01) { const k = (22 - d) / 2 / d; a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k; }
      }
    }
    if (running) for (const w of L.wolves) updateWolf(L, w, dt);
    else for (const w of L.wolves) w.alpha = Math.max(0, w.alpha - dt * 1.5);
    updateParts(L.parts, dt);
    updateTips(L, dt);
    L.countT += dt;
    if (L.banner) { L.banner.t += dt; if (L.banner.t > 2.8) L.banner = null; }
    L.shake = Math.max(0, L.shake - dt);
    const prog = L.endless ? Math.min(1, L.wave / 8) : L.penned / Math.max(1, L.sheep.length);
    if (Math.random() < dt * (0.8 + prog * 5)) addPart(L.parts, { type: 'firefly', x: rand(20, W - 20), y: rand(80, H - 20), vx: rand(-8, 8), vy: rand(-12, -3), life: rand(3, 5), seed: rand(0, 10) });

    if (!active) return;
    if (!L.done) {
      if (L.endless) {
        if (L.timeLeft <= 0) finish(L, true, 'endless');
        return;
      }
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
    L.items = [];
    if (L.endless) {
      const e = save.endless, newBest = L.score > e.score;
      e.score = Math.max(e.score, L.score); e.count = Math.max(e.count, L.penned); e.wave = Math.max(e.wave, L.wave);
      persist();
      L.result = { score: L.score, stars: 0, reason, newBest };
      Sound.win();
      L.countT = 0; L.countText = '天亮了～'; L.countColor = '#fff7c2'; L.countSub = '';
      return;
    }
    const total = L.sheep.length;
    let stars = 0;
    if (win) {
      L.score += Math.ceil(L.timeLeft) * 10;
      stars = 1 + (L.penned === total ? 1 : 0) + (L.timeLeft >= L.def.time * 0.3 ? 1 : 0);
      const i = L.index;
      const newBest = L.score > (save.best[i] || 0);
      save.stars[i] = Math.max(save.stars[i] || 0, stars);
      save.best[i] = Math.max(save.best[i] || 0, L.score);
      save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, i + 2));
      persist();
      L.result = { score: L.score, stars, reason, newBest };
      Sound.win();
      const p = L.pen;
      for (let k = 0; k < 4; k++) sparks(L.parts, p.x + p.w / 2 + rand(-60, 60), p.y + p.h / 2 + rand(-40, 40), 12, ['#ffe27a', '#fff', '#ffb3c7', '#c9b6ff'][k], 180);
      L.countT = 0; L.countText = '小咩睡得更沉了～'; L.countColor = '#fff7c2'; L.countSub = '';
    } else {
      L.result = { score: L.score, stars: 0, reason, newBest: false };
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
      const r = Math.random();
      const type = r < 0.08 ? 'golden' : r < 0.2 ? 'black' : r < 0.3 ? 'sleepy' : r < 0.38 ? 'ram' : 'white';
      menu.sheep.push({ x: -40, y: MENU_GROUND, z: 0, dir: 1, phase: 0, moving: true, type, scale: SHEEP_TYPES[type].scale || 1, speed: rand(105, 135), counted: false, blink: false });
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
      if (hyp(p.x - DASH.x, p.y - DASH.y) < DASH.r + 6) { dash(); e.preventDefault(); return; }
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
      if ((k === ' ' || k === 'j') && !e.repeat) bark();
      else if ((k === 'shift' || k === 'k') && !e.repeat) dash();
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

  function pill(x, y, label, color, ratio) {
    ctx.font = `bold 14px ${FONT}`;
    const w = ctx.measureText(label).width + 22;
    ctx.fillStyle = 'rgba(22,18,52,0.66)'; rr(ctx, x, y, w, 26, 13); ctx.fill();
    if (ratio != null) { ctx.fillStyle = color; ctx.globalAlpha = 0.35; rr(ctx, x, y, Math.max(14, w * ratio), 26, 13); ctx.fill(); ctx.globalAlpha = 1; }
    text(ctx, label, x + 11, y + 13.5, 14, color, 'left');
    return w;
  }

  function dim(a = 0.45) { ctx.fillStyle = `rgba(14,10,36,${a})`; ctx.fillRect(0, 0, W, H); }

  function levelLabel(L) { return L.endless ? '無盡夢境' : `第${cnOrd(L.index + 1)}夜`; }

  // ---------- 畫面：關卡 ----------
  function renderLevel(L, hud) {
    ctx.save();
    if (L.shake > 0) ctx.translate(rand(-1, 1) * L.shake * 10, rand(-1, 1) * L.shake * 10);
    ctx.drawImage(L.bg, 0, 0, W, H);
    for (const r of L.rects) if (r.type === 'water') Art.waterAnim(ctx, r, time);

    // 入口提示
    const p = L.pen, [gx, gy] = p.gateC, [nx, ny] = p.normal;
    if (L.endless || L.penned + L.lost < L.sheep.length) {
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
    ctx.strokeStyle = L.lullabyT > 0 ? 'rgba(220,200,255,0.45)' : 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
    const rad = L.lullabyT > 0 ? 280 : DOG_R;
    ctx.beginPath(); ctx.ellipse(d.x, d.y, rad, rad * 0.92, 0, 0, TAU); ctx.stroke();
    ctx.restore();

    // 依 y 排序繪製
    const list = L.drawables.slice();
    for (const it of L.items) list.push({ y: it.y, draw: () => Art.item(ctx, it, time) });
    for (const s of L.sheep) {
      if (s.state === 'lost' || s.state === 'gone') continue;
      list.push({ y: s.y, draw: () => { if (s.state === 'drop') Art.chute(ctx, s.x, s.y - s.z - 46 * s.scale); Art.sheep(ctx, s); } });
    }
    for (const w of L.wolves) if (w.alpha > 0.01) list.push({ y: w.y, draw: () => Art.wolf(ctx, w, time) });
    list.push({ y: d.y, draw: () => Art.dog(ctx, d) });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();

    drawParts(L.parts);

    // 大風
    if (L.windK > 0.01) {
      ctx.save();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.globalAlpha = L.windK * 0.45;
      for (let k = 0; k < 40; k++) {
        const off = (time * 460 + k * 97) % 1200;
        let x = (k * 173.3) % W + L.windX * off, y = (k * 97.7) % H + L.windY * off;
        x = ((x % (W + 100)) + (W + 100)) % (W + 100) - 50;
        y = ((y % (H + 100)) + (H + 100)) % (H + 100) - 50;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - L.windX * 36, y - L.windY * 36); ctx.stroke();
      }
      ctx.restore();
    }

    // 夜色與夢境暈影
    const night = 0.04 + clamp(L.elapsed / (L.def.time + L.bonusTime), 0, 1) * 0.3;
    ctx.fillStyle = `rgba(28,22,80,${night})`;
    ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(40,20,80,0)'); vg.addColorStop(1, L.lullabyT > 0 ? 'rgba(110,60,170,0.45)' : 'rgba(40,20,80,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();

    if (hud) renderHUD(L);
  }

  function roundBtn(b, label, sub, cdk, size) {
    const hov = hyp(pointer.x - b.x, pointer.y - b.y) < b.r;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(b.x, b.y + 4, b.r, 0, TAU); ctx.fill();
    ctx.fillStyle = cdk > 0 ? 'rgba(255,255,255,0.55)' : (hov ? '#fffbe0' : 'rgba(255,248,220,0.92)');
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    if (cdk > 0) {
      ctx.fillStyle = 'rgba(40,30,80,0.45)';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + TAU * cdk); ctx.closePath(); ctx.fill();
    }
    text(ctx, label, b.x, b.y - b.r * 0.08, size, '#4a2f12');
    text(ctx, sub, b.x, b.y + b.r * 0.45, 10, '#7a5a30', 'center', 'normal');
  }

  function renderHUD(L) {
    ctx.save();
    ctx.fillStyle = 'rgba(22,18,52,0.6)'; rr(ctx, 8, 6, W - 16, 46, 14); ctx.fill();
    text(ctx, L.endless ? '無盡夢境' : `第${cnOrd(L.index + 1)}夜．${L.def.name}`, 24, 22, 16, '#ffffff', 'left');
    text(ctx, `分數 ${L.score}`, 24, 41, 12, '#ffe27a', 'left');

    if (L.endless) {
      text(ctx, `已數 ${L.penned} 隻羊`, 430, 29, 20, '#ffffff');
      text(ctx, `第 ${L.wave} 波`, 560, 29, 15, '#d8d2ff');
    } else {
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
    }

    // 計時：月亮走過夜空
    const bx = 728, bw = 112, ratio = clamp(L.timeLeft / (L.endless ? 60 : L.def.time), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, bx, 23, bw, 12, 6); ctx.fill();
    const low = L.timeLeft <= 15;
    ctx.fillStyle = low ? (Math.sin(time * 10) > 0 ? '#ff8a7a' : '#ffb3a7') : '#ffe27a';
    rr(ctx, bx, 23, Math.max(12, bw * ratio), 12, 6); ctx.fill();
    Art.moon(ctx, bx - 4, 29, 9, time, false);
    text(ctx, `${Math.ceil(L.timeLeft)}`, 866, 29, 16, low ? '#ffb3a7' : '#ffffff');
    iconBtn(904, 29, 15, 'sound', () => Sound.toggle());
    iconBtn(938, 29, 15, 'pause', () => setScreen('pause'));

    // 狀態標籤：連數、加速、搖籃曲、大風
    let py = 60;
    if (L.combo >= 2 && L.comboT > 0) { pill(14, py, `連數 ×${L.combo}`, '#ffe27a', L.comboT / COMBO_WIN); py += 31; }
    if (L.dog.boostT > 0) { pill(14, py, `🦴 加速 ${Math.ceil(L.dog.boostT)}`, '#ffffff', L.dog.boostT / 6); py += 31; }
    if (L.lullabyT > 0) { pill(14, py, `♪ 搖籃曲 ${Math.ceil(L.lullabyT)}`, '#e1d2ff', L.lullabyT / 6.5); py += 31; }
    if (L.windK > 0.05) { pill(14, py, '🌬 大風', '#d6f0ff', L.windT / L.windDur); py += 31; }
    if (L.dog.dizzy > 0) { pill(14, py, '💫 頭暈中', '#ffd0c0', L.dog.dizzy / 1.3); py += 31; }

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

    // 事件橫幅
    if (L.banner) {
      const b = L.banner, t = b.t;
      const a = t < 0.3 ? t / 0.3 : t > 2.3 ? (2.8 - t) / 0.5 : 1;
      const s = t < 0.3 ? easeOutBack(t / 0.3) : 1;
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.translate(480, 186); ctx.scale(s, s);
      ctx.font = `bold 26px ${FONT}`;
      let w = ctx.measureText(b.text).width;
      ctx.font = `normal 15px ${FONT}`;
      w = Math.max(w, ctx.measureText(b.sub).width);
      const h = b.sub ? 70 : 46;
      ctx.fillStyle = 'rgba(60,40,120,0.85)'; rr(ctx, -w / 2 - 28, -h / 2, w + 56, h, 22); ctx.fill();
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, b.text, 0, b.sub ? -11 : 0, 26, '#fff7c2');
      if (b.sub) text(ctx, b.sub, 0, 18, 15, '#e6e0ff', 'center', 'normal');
      ctx.restore();
    }

    // 提示
    if (L.tipText && !L.done) {
      ctx.font = `bold 16px ${FONT}`;
      const tw = ctx.measureText(L.tipText).width;
      const a = L.tipT > 0 && L.tipT < 0.5 ? L.tipT / 0.5 : 1;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(22,18,52,0.72)'; rr(ctx, 420 - tw / 2 - 18, 548, tw + 36, 36, 18); ctx.fill();
      text(ctx, L.tipText, 420, 566, 16, '#fff7c2');
      ctx.globalAlpha = 1;
    }

    // 吠叫、衝刺按鈕
    roundBtn(BARK, '汪！', '空白鍵', L.dog.cd / BARK_CD, 22);
    roundBtn(DASH, '衝', 'Shift', L.dog.dashCd / DASH_CD, 17);
    ctx.restore();
  }

  function introNotes(def) {
    const notes = [];
    if (def.endless) {
      notes.push('🐑 羊會一波一波從雲上掉下來，時間到就結算');
      notes.push('⏳ 每數一隻羊加時間；被狼叼走 −5 秒');
      notes.push('🔄 每三波，羊圈入口會換邊');
      notes.push('🐺 第 3 波開始有夢魘狼，越後面越多');
      notes.push('🎁 道具與夢境事件都會出現');
      return notes;
    }
    notes.push(`🐑 讓至少 ${def.need} 隻羊跳進羊圈（共 ${def.sheep} 隻）．限時 ${def.time} 秒`);
    const m = def.mix || {};
    if (m.black) notes.push(`⚫ 黑羊 ×${m.black}：很固執，只怕吠叫`);
    if (m.sleepy) notes.push(`💤 瞌睡羊 ×${m.sleepy}：會睡著不動，碰一下或吠叫叫醒`);
    if (m.golden) notes.push(`✨ 金羊 ×${m.golden}：膽小又快，500 分`);
    if (m.ram) notes.push(`💢 公羊 ×${m.ram}：靠太近會衝撞阿嗚，生氣時快吠叫`);
    if (def.wolves.length) notes.push(`🐺 夢魘狼 ×${def.wolves.length}：會叼走羊，用吠叫嚇散`);
    if (def.items.length) notes.push(`🎁 道具：${def.items.map(t => ITEM_INFO[t].name).join('、')}`);
    if (def.events.length) notes.push(`🌠 夢境事件：${def.events.map(e => (e === 'wind' ? '大風' : '流星雨')).join('、')}`);
    return notes;
  }

  function renderIntro() {
    const L = G, def = L.def;
    dim(0.5);
    panel(190, 70, 580, 460);
    text(ctx, levelLabel(L) === def.name ? '特別模式' : levelLabel(L), 480, 112, 20, '#c9b6ff');
    text(ctx, def.name, 480, 150, 38, '#ffffff', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
    const lines = wrapText(def.story, 480, 196, 500, 16, '#e6e0ff', 24);
    let y = 196 + lines * 24 + 14;
    if (def.fresh) {
      const label = `NEW　${def.fresh}`;
      ctx.font = `bold 15px ${FONT}`;
      const w = ctx.measureText(label).width + 30;
      ctx.fillStyle = 'rgba(255,226,122,0.18)'; rr(ctx, 480 - w / 2, y - 14, w, 28, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,226,122,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, label, 480, y, 15, '#ffe27a');
      y += 36;
    }
    const notes = introNotes(def), lh = notes.length > 6 ? 21 : 24;
    notes.forEach((s, i) => text(ctx, s, 250, y + i * lh, notes.length > 6 ? 14 : 15, '#fff7c2', 'left', 'normal'));
    btn(380, 474, 200, 44, '開始！', () => setScreen('play'), 'primary', true);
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
    panel(250, 80, 460, 440);
    if (L.endless) {
      text(ctx, '天亮了～', 480, 130, 36, '#fff7c2', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
      text(ctx, `這一夜，阿嗚數了 ${L.penned} 隻羊`, 480, 186, 20, '#ffffff');
      text(ctx, `撐到第 ${L.wave} 波．最高連數 ×${L.maxCombo}．被叼走 ${L.lost} 隻`, 480, 222, 15, '#d8d2ff', 'center', 'normal');
      text(ctx, `分數 ${R.score}`, 480, 278, 30, '#ffe27a');
      if (R.newBest) text(ctx, '新紀錄！', 480, 314, 16, '#ffb3c7');
      text(ctx, `最佳紀錄：${save.endless.score} 分．${save.endless.count} 隻．第 ${save.endless.wave} 波`, 480, 346, 14, '#a9a2d6', 'center', 'normal');
      btn(300, 400, 180, 46, '再來一夜', () => startLevel(-1, true), 'primary', true);
      btn(490, 400, 170, 46, '選擇夜晚', () => setScreen('levels'), 'light');
      btn(400, 460, 160, 34, '回到標題', () => setScreen('title'), 'ghost');
      return;
    }
    const last = L.index === LEVELS.length - 1;
    if (L.win) {
      text(ctx, last ? '小咩睡著了！' : '成功入夢！', 480, 130, 36, '#fff7c2', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
      for (let i = 0; i < 3; i++) {
        const t = clamp((screenT - 0.3 - i * 0.25) / 0.35, 0, 1);
        const on = i < R.stars;
        const s = on ? easeOutBack(t) : 1;
        ctx.save(); ctx.translate(410 + i * 70, 196); ctx.scale(s || 0.001, s || 0.001);
        drawStar(ctx, 0, 0, 28, on && t > 0 ? '#ffd75e' : 'rgba(255,255,255,0.15)', on && t > 0 ? '#fff3b8' : null);
        ctx.restore();
      }
      const reasons = [L.penned === L.sheep.length ? '★ 全部的羊都數到了' : '☆ 把全部的羊都數到', L.timeLeft >= def.time * 0.3 ? '★ 月亮還高高掛著（剩 30% 時間）' : '☆ 留下 30% 以上的時間'];
      reasons.forEach((s, i) => text(ctx, s, 480, 248 + i * 22, 14, s[0] === '★' ? '#ffe27a' : '#a9a2d6', 'center', 'normal'));
    } else {
      text(ctx, R.reason === 'time' ? '天亮了……' : '羊不夠了……', 480, 135, 36, '#ffd0d0', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
      text(ctx, '小咩醒過來了。再試一次吧！', 480, 190, 17, '#e6e0ff', 'center', 'normal');
      text(ctx, `需要 ${def.need} 隻羊才能入夢`, 480, 222, 15, '#a9a2d6', 'center', 'normal');
    }
    text(ctx, `數了 ${L.penned} 隻羊　｜　最高連數 ×${L.maxCombo}　｜　被叼走 ${L.lost} 隻`, 480, 310, 16, '#ffffff', 'center', 'normal');
    text(ctx, `分數 ${R.score}`, 480, 346, 26, '#ffe27a');
    if (R.newBest) text(ctx, '新紀錄！', 600, 346, 14, '#ffb3c7');
    else if (save.best[L.index]) text(ctx, `最佳 ${save.best[L.index]}`, 480, 374, 13, '#a9a2d6', 'center', 'normal');
    if (L.win) {
      if (last) btn(300, 410, 180, 46, '迎接美夢 ✨', () => setScreen('ending'), 'primary', true);
      else btn(300, 410, 180, 46, '下一夜 ▶', () => startLevel(L.index + 1), 'primary', true);
      btn(490, 410, 170, 46, '再玩一次', () => startLevel(L.index, true), 'light');
    } else {
      btn(300, 410, 180, 46, '再試一次', () => startLevel(L.index, true), 'primary', true);
      btn(490, 410, 170, 46, '選擇夜晚', () => setScreen('levels'), 'light');
    }
    btn(400, 466, 160, 34, '回到標題', () => setScreen('title'), 'ghost');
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
    btn(170, 532, 150, 48, '開始遊戲', () => startLevel(Math.min(save.unlocked, LEVELS.length) - 1), 'primary', true);
    btn(330, 532, 140, 48, '選擇夜晚', () => setScreen('levels'), 'light');
    btn(480, 532, 150, 48, endlessUnlocked() ? '無盡夢境' : '🔒 無盡夢境', () => { if (endlessUnlocked()) startLevel(-1); else setScreen('levels'); }, 'light');
    btn(640, 532, 140, 48, '玩法說明', () => setScreen('help'), 'light');
    const totalStars = save.stars.reduce((a, b) => a + b, 0);
    drawStar(ctx, 30, 30, 11, '#ffd75e');
    text(ctx, `${totalStars} / ${LEVELS.length * 3}`, 48, 31, 16, '#ffffff', 'left');
    if (save.endless.score) text(ctx, `無盡最佳 ${save.endless.score}`, 24, 56, 13, '#d8d2ff', 'left', 'normal');
    iconBtn(928, 32, 17, 'sound', () => Sound.toggle());
  }

  const CARD_SHEEP = ['white', 'white', 'sleepy', 'golden', 'ram', 'black'];
  function renderLevels() {
    renderMenuScene();
    dim(0.38);
    text(ctx, '選擇夜晚', 480, 64, 34, '#ffffff', 'center', 'bold', 'rgba(0,0,0,0.3)', 4);
    const n = LEVELS.length, cw = 140, ch = 220, gap = 12, x0 = (W - (cw * n + gap * (n - 1))) / 2, y0 = 104;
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
      text(ctx, `第${cnOrd(i + 1)}夜`, x + cw / 2, y + 28 + lift, 15, '#c9b6ff');
      text(ctx, def.name, x + cw / 2, y + 56 + lift, 20, locked ? '#8f87bd' : '#ffffff');
      if (locked) {
        ctx.fillStyle = '#8f87bd';
        rr(ctx, x + cw / 2 - 14, y + 104 + lift, 28, 22, 4); ctx.fill();
        ctx.strokeStyle = '#8f87bd'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x + cw / 2, y + 104 + lift, 9, Math.PI, 0); ctx.stroke();
        text(ctx, '完成前一夜解鎖', x + cw / 2, y + 156 + lift, 12, '#8f87bd', 'center', 'normal');
      } else {
        const t = CARD_SHEEP[i];
        Art.sheep(ctx, { x: x + cw / 2 - 2, y: y + 124 + lift, z: 0, dir: 1, phase: time * 2 + i, moving: false, type: t, scale: 1.45 * (SHEEP_TYPES[t].scale || 1), blink: Math.sin(time * 2 + i) > 0.97 });
        for (let k = 0; k < 3; k++) drawStar(ctx, x + cw / 2 - 28 + k * 28, y + 156 + lift, 10, k < save.stars[i] ? '#ffd75e' : 'rgba(255,255,255,0.18)');
        text(ctx, `羊 ${def.sheep}．目標 ${def.need}`, x + cw / 2, y + 182 + lift, 12, '#d8d2ff', 'center', 'normal');
        text(ctx, save.best[i] ? `最佳 ${save.best[i]}` : '尚未通過', x + cw / 2, y + 202 + lift, 12, '#a9a2d6', 'center', 'normal');
        buttons.push({ x, y, w: cw, h: ch, onClick: () => startLevel(i) });
      }
      ctx.restore();
    });
    // 無盡夢境
    const ex = 250, ey = 346, ew = 460, eh = 76;
    const unlocked = endlessUnlocked();
    const hov = unlocked && pointer.x >= ex && pointer.x <= ex + ew && pointer.y >= ey && pointer.y <= ey + eh;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, ex, ey + 6, ew, eh, 20); ctx.fill();
    const gr = ctx.createLinearGradient(ex, 0, ex + ew, 0);
    gr.addColorStop(0, unlocked ? (hov ? '#7a55c9' : '#5d43a8') : 'rgba(40,34,80,0.9)');
    gr.addColorStop(1, unlocked ? (hov ? '#c06aa8' : '#9a4f8f') : 'rgba(40,34,80,0.9)');
    ctx.fillStyle = gr; rr(ctx, ex, ey, ew, eh, 20); ctx.fill();
    ctx.strokeStyle = hov ? '#ffe27a' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    Art.chute(ctx, ex + 52, ey + 18);
    Art.sheep(ctx, { x: ex + 52, y: ey + 66, z: 0, dir: 1, phase: time * 3, moving: false, type: 'white', scale: 1 });
    text(ctx, '無盡夢境', ex + 100, ey + 26, 22, unlocked ? '#ffffff' : '#8f87bd', 'left');
    text(ctx, unlocked ? (save.endless.score ? `最佳 ${save.endless.score} 分．${save.endless.count} 隻．第 ${save.endless.wave} 波` : '羊會一直掉下來——你能數到幾隻？')
      : '🔒 通過第二夜解鎖', ex + 100, ey + 54, 14, unlocked ? '#f3e8ff' : '#8f87bd', 'left', 'normal');
    if (unlocked) { text(ctx, '▶', ex + ew - 30, ey + eh / 2, 22, '#ffe27a'); buttons.push({ x: ex, y: ey, w: ew, h: eh, onClick: () => startLevel(-1) }); }
    ctx.restore();
    btn(400, 456, 160, 46, '返回', () => setScreen('title'), 'light', true);
  }

  function renderHelp() {
    renderMenuScene();
    dim(0.4);
    panel(70, 24, 820, 502);
    text(ctx, '玩法說明', 480, 60, 28, '#ffffff');
    const rows = [
      ['移動', 'WASD／方向鍵；或用滑鼠、手指按住畫面，阿嗚會跑過去'],
      ['吠叫', '空白鍵（或「汪！」）：嚇羊跑更遠、叫醒瞌睡羊、安撫公羊、嚇散夢魘狼'],
      ['衝刺', 'Shift（或「衝」）：短距離衝刺，快速繞到羊群後面'],
      ['目標', '羊會躲開阿嗚。繞到後面，把羊推過羊圈的紅白矮柵欄，時間到前數到目標'],
      ['連數', '羊一隻接一隻跳進去（3 秒內）會累積連數，分數最高 ×2.5'],
      ['道具', '🦴 骨頭加速．🌙 月亮糖 +12 秒．♪ 搖籃曲讓羊跟著你走．⭐ 流星 +50'],
      ['星星', '過關 ★／全部數到 ★／剩下 30% 以上時間 ★．P 暫停．M 靜音'],
    ];
    rows.forEach(([k, v], i) => {
      const y = 100 + i * 32;
      ctx.fillStyle = 'rgba(255,226,122,0.18)'; rr(ctx, 104, y - 13, 60, 26, 13); ctx.fill();
      text(ctx, k, 134, y, 14, '#ffe27a');
      text(ctx, v, 180, y, 14, '#ece8ff', 'left', 'normal');
    });
    const cy = 400;
    ctx.fillStyle = 'rgba(190,220,170,0.16)'; rr(ctx, 100, 332, 760, 130, 18); ctx.fill();
    const items = [
      ['white', '白羊', '普通的羊'], ['black', '黑羊', '只怕吠叫'], ['golden', '金羊', '又快又膽小'],
      ['sleepy', '瞌睡羊', '會睡著不動'], ['ram', '公羊', '會衝撞阿嗚'],
    ];
    items.forEach(([t, n, d], i) => {
      const x = 160 + i * 106;
      Art.sheep(ctx, { x, y: cy + 10, z: 0, dir: 1, phase: time * 2 + i, moving: false, type: t, scale: 1.35 * (SHEEP_TYPES[t].scale || 1), angry: t === 'ram' && Math.sin(time * 2) > 0.6 });
      text(ctx, n, x + 2, cy + 34, 14, '#ffffff');
      text(ctx, d, x + 2, cy + 52, 11, '#c9c2ee', 'center', 'normal');
    });
    Art.dog(ctx, { x: 700, y: cy + 10, dir: 1, phase: 0, moving: false, wag: time * 8, bark: 0 });
    text(ctx, '阿嗚', 703, cy + 34, 14, '#ffffff');
    text(ctx, '你操控的牧羊犬', 703, cy + 52, 11, '#c9c2ee', 'center', 'normal');
    Art.wolf(ctx, { x: 800, y: cy + 10, dir: -1, phase: time * 6, alpha: 0.95 }, time);
    text(ctx, '夢魘狼', 800, cy + 34, 14, '#d9c8ff');
    text(ctx, '會叼走羊', 800, cy + 52, 11, '#c9c2ee', 'center', 'normal');
    btn(400, 540, 160, 44, '知道了', () => setScreen('title'), 'primary', true);
  }

  function renderEnding() {
    drawNightSky('#0d0c26', '#2a2160', '#6c4f8f');
    Art.moon(ctx, 480, 150, 70, time);
    drawHills();
    const types = ['white', 'sleepy', 'black', 'white', 'golden', 'ram', 'white', 'black', 'white'];
    types.forEach((type, i) => {
      const x = 130 + i * 88, y = 500 + (i % 2) * 22;
      Art.sheep(ctx, { x, y, z: 0, dir: i % 2 ? -1 : 1, phase: 0, moving: false, type, sleep: true, scale: 1.2 * (SHEEP_TYPES[type].scale || 1) });
      if (Math.random() < 0.012) addPart(menu.parts, { type: 'z', x: x + 12, y: y - 30, vx: 6, vy: -16, life: 2 });
    });
    Art.dog(ctx, { x: 870, y: 560, dir: -1, phase: 0, moving: false, wag: time * 3, bark: 0 });
    drawParts(menu.parts);
    const a = clamp(screenT / 1.5, 0, 1);
    ctx.globalAlpha = a;
    ctx.save(); ctx.shadowColor = 'rgba(255,230,160,0.8)'; ctx.shadowBlur = 20;
    text(ctx, 'Zzz……晚安，小咩。', 480, 275, 40, '#fff7dc', 'center', 'bold', 'rgba(40,30,90,0.9)', 6);
    ctx.restore();
    const totalStars = save.stars.reduce((x, y) => x + y, 0), totalBest = save.best.reduce((x, y) => x + y, 0);
    text(ctx, `阿嗚把每一隻羊都數完了。你收集了 ★ ${totalStars} / ${LEVELS.length * 3}，總分 ${totalBest}`, 480, 325, 17, '#e6e0ff', 'center', 'normal');
    text(ctx, '還睡不著？去「無盡夢境」挑戰看看能數到幾隻羊！', 480, 358, 15, '#c9b6ff', 'center', 'normal');
    ctx.globalAlpha = 1;
    if (screenT > 1.2) {
      btn(290, 395, 180, 44, '無盡夢境', () => startLevel(-1), 'primary', true);
      btn(490, 395, 180, 44, '回到標題', () => setScreen('title'), 'light');
    }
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
    state: () => ({ screen, level: G && G.index, penned: G && G.penned, lost: G && G.lost, timeLeft: G && Math.round(G.timeLeft), free: G && G.sheep.filter(s => s.state === 'free').length, score: G && G.score, combo: G && G.maxCombo, wave: G && G.wave }),
    start: i => startLevel(i, true),
    herdAll: () => { if (G) for (const s of G.sheep) if (s.state === 'free') { s.x = G.pen.gateC[0] + G.pen.normal[0] * 3; s.y = G.pen.gateC[1] + G.pen.normal[1] * 3; } },
    go: s => setScreen(s),
    reset: () => { save = blankSave(); persist(); },
    unlockAll: () => { save.unlocked = LEVELS.length; persist(); },
    key: (k, down) => { keys[k] = down; },
    bark: () => bark(),
    dash: () => dash(),
    spawnItem: t => G && spawnItem(G, t),
    event: () => { if (G) G.eventT = 0; },
    step: sec => { for (let i = 0; i < sec * 60; i++) { time += 1 / 60; update(1 / 60); } render(); },
    dog: () => G && { x: Math.round(G.dog.x), y: Math.round(G.dog.y), dizzy: G.dog.dizzy },
    sheep: () => G && G.sheep.map(s => [Math.round(s.x), Math.round(s.y), s.state[0], s.type[0], s.doze ? 'z' : s.rage || '']),
    L: () => G,
  };
})();
