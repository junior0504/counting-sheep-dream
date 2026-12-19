'use strict';
// 所有畫面都用 Canvas 2D 程序繪製，沒有使用任何圖片素材。
const W = 960, H = 600, TAU = Math.PI * 2;
const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC","Heiti TC",system-ui,sans-serif';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const hyp = Math.hypot;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dot(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }

function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function text(c, str, x, y, size, color, align = 'center', weight = 'bold', stroke = null, sw = 4) {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  if (stroke) { c.lineJoin = 'round'; c.strokeStyle = stroke; c.lineWidth = sw; c.strokeText(str, x, y); }
  c.fillStyle = color;
  c.fillText(str, x, y);
}

function drawStar(c, x, y, r, fill, stroke) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
  c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); }
}

// 中文數字：一、兩、三……
function cnOrd(n) { return n === 2 ? "二" : cn(n); }

function cn(n) {
  const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n === 2) return '兩';
  if (n < 10) return d[n];
  if (n === 10) return '十';
  if (n < 20) return '十' + d[n - 10];
  if (n < 100) { const t = Math.floor(n / 10), u = n % 10; return d[t] + '十' + (u ? d[u] : ''); }
  return String(n);
}

const SHEEP_COL = {
  white: { wool: '#fbf8f1', outline: '#cfc5b6', hi: '#ffffff', head: '#4a4052', leg: '#3a3240' },
  black: { wool: '#4d4759', outline: '#2a2633', hi: '#6c657a', head: '#1f1b26', leg: '#18141e' },
  golden: { wool: '#ffd75a', outline: '#d6a12e', hi: '#fff3b8', head: '#8a5a2b', leg: '#5c3a1c' },
  sleepy: { wool: '#f4f0ff', outline: '#c8c0e0', hi: '#ffffff', head: '#4a4052', leg: '#3a3240' },
  ram: { wool: '#efe4cc', outline: '#c4b08a', hi: '#fff8e8', head: '#6b5444', leg: '#4a3a30' },
};

const SHEEP_PUFFS = [[-9, -13, 8], [0, -17, 9], [9, -13, 8], [-12, -7, 7], [11, -7, 7], [-4, -6, 8], [5, -6, 8], [0, -11, 10]];

const Art = {};

// ---------- 羊 ----------
// o: {x,y,z,dir,phase,moving,type,blink,sleep,scale,fear}
Art.sheep = function (c, o) {
  const sc = o.scale || 1, z = o.z || 0;
  const col = SHEEP_COL[o.type] || SHEEP_COL.white;
  const sleep = o.sleep || o.doze;
  c.save();
  c.translate(o.x + (o.shakeX || 0), o.y);
  if (o.type === 'golden') {
    const gl = c.createRadialGradient(0, -14 - z, 4, 0, -14 - z, 34 * sc);
    gl.addColorStop(0, 'rgba(255,230,120,0.55)');
    gl.addColorStop(1, 'rgba(255,230,120,0)');
    c.fillStyle = gl;
    c.beginPath(); dot(c, 0, -14 - z, 34 * sc); c.fill();
  }
  const sh = Math.max(0.35, 1 - z / 60);
  c.fillStyle = `rgba(30,45,20,${0.26 * sh})`;
  c.beginPath(); c.ellipse(0, 0, 15 * sc * sh, 5 * sc * sh, 0, 0, TAU); c.fill();

  c.translate(0, -z);
  c.scale(o.dir * sc, sc);
  const mv = o.moving, ph = o.phase || 0;
  const bob = sleep ? 5 : (mv ? -Math.abs(Math.sin(ph)) * 2 : Math.sin(ph * 0.3) * 0.4);

  if (!sleep) {
    c.strokeStyle = col.leg; c.lineWidth = 3; c.lineCap = 'round';
    const legs = [-8, -3, 4, 9];
    for (let i = 0; i < 4; i++) {
      const lx = legs[i];
      const sw = mv ? Math.sin(ph + (i % 2 ? Math.PI : 0)) * 3 : 0;
      const air = z > 2 ? -3 : 0;
      c.beginPath(); c.moveTo(lx, -6 + bob); c.lineTo(lx + sw + (z > 2 ? (i < 2 ? -2 : 2) : 0), -1 + air); c.stroke();
    }
  }
  c.translate(0, bob);

  c.fillStyle = col.outline;
  for (const p of SHEEP_PUFFS) { c.beginPath(); dot(c, p[0], p[1], p[2] + 1.6); c.fill(); }
  c.fillStyle = col.wool;
  for (const p of SHEEP_PUFFS) { c.beginPath(); dot(c, p[0], p[1], p[2]); c.fill(); }
  c.fillStyle = col.hi;
  c.beginPath(); dot(c, -6, -18, 3.5); dot(c, 2, -21, 3.2); c.fill();
  c.beginPath(); dot(c, -11, -11, 2.5); c.fill();

  // 頭
  c.save();
  c.translate(14, -13 + (sleep ? 3 : 0));
  c.rotate(sleep ? 0.4 : (mv ? Math.sin(ph) * 0.07 : Math.sin(ph * 0.3) * 0.05));
  c.fillStyle = col.head;
  c.beginPath(); c.ellipse(0, 0, 6, 7.5, 0.25, 0, TAU); c.fill();
  if (o.type !== 'ram') { c.beginPath(); c.ellipse(-4.5, -4.5, 4.6, 2.2, -0.55, 0, TAU); c.fill(); }
  c.fillStyle = col.wool;
  c.beginPath(); dot(c, -1, -7, 3.6); dot(c, 2.2, -7.5, 3); c.fill();
  if (o.type === 'ram') {
    // 捲捲的角
    c.lineCap = 'round';
    c.strokeStyle = '#8a6238'; c.lineWidth = 3.4;
    c.beginPath(); c.arc(-3, -2.5, 4.6, Math.PI * 1.1, Math.PI * 2.75); c.stroke();
    c.strokeStyle = '#c99a66'; c.lineWidth = 1.3;
    c.beginPath(); c.arc(-3, -2.5, 4.6, Math.PI * 1.1, Math.PI * 2.75); c.stroke();
  }
  if (o.type === 'sleepy') {
    // 睡帽
    c.fillStyle = '#5b7bd6';
    c.beginPath(); c.moveTo(-6, -5); c.lineTo(5, -9); c.quadraticCurveTo(-1, -19, -14, -12); c.closePath(); c.fill();
    c.fillStyle = '#ffe27a'; c.beginPath(); dot(c, -2, -11, 1); dot(c, 1.5, -12.5, 0.9); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); dot(c, -14, -12, 2.8); c.fill();
    c.fillStyle = '#e8e4ff'; c.fillRect(-6.5, -6.5, 12, 2.5);
  }
  if (sleep || o.blink) {
    c.strokeStyle = '#fff'; c.lineWidth = 1.3;
    c.beginPath(); c.arc(2.2, -1.4, 1.9, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  } else {
    c.fillStyle = '#fff';
    c.beginPath(); dot(c, 2.2, -1.3, 2.3); c.fill();
    c.fillStyle = o.angry ? '#d0302a' : '#111';
    const f = o.fear > 0.55 ? 0.7 : 0;
    c.beginPath(); dot(c, 2.8 + f, -1.3, 1.25 - f * 0.4); c.fill();
    if (o.type === 'sleepy') { c.fillStyle = col.head; c.beginPath(); c.arc(2.2, -1.3, 2.6, Math.PI, TAU); c.fill(); }
    if (o.angry) { c.strokeStyle = '#1a1410'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-0.5, -4.8); c.lineTo(4.5, -3.2); c.stroke(); }
  }
  c.fillStyle = 'rgba(255,150,170,0.75)';
  c.beginPath(); dot(c, 3.4, 3, 1.5); c.fill();
  c.restore();
  c.restore();
};

Art.sheepIcon = function (c, x, y, state) {
  c.save();
  c.translate(x, y);
  if (state === 'lost') c.globalAlpha = 0.35;
  const wool = state === 'in' ? '#fbf8f1' : state === 'lost' ? '#9d8cc9' : 'rgba(255,255,255,0.22)';
  c.fillStyle = wool;
  c.beginPath(); dot(c, -3, 0, 5); dot(c, 2, -2, 5); dot(c, 2, 2, 4.5); c.fill();
  c.fillStyle = state === 'in' ? '#4a4052' : 'rgba(255,255,255,0.35)';
  c.beginPath(); c.ellipse(7, -1, 3, 3.8, 0.2, 0, TAU); c.fill();
  if (state === 'lost') {
    c.globalAlpha = 0.9; c.strokeStyle = '#d7b8ff'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-5, -5); c.lineTo(5, 5); c.moveTo(5, -5); c.lineTo(-5, 5); c.stroke();
  }
  c.restore();
};

// ---------- 牧羊犬「阿嗚」 ----------
Art.dog = function (c, o) {
  c.save();
  c.translate(o.x, o.y);
  if (o.boostT > 0) {
    const gl = c.createRadialGradient(0, -14, 4, 0, -14, 32);
    gl.addColorStop(0, 'rgba(255,240,150,0.5)'); gl.addColorStop(1, 'rgba(255,240,150,0)');
    c.fillStyle = gl; c.beginPath(); dot(c, 0, -14, 32); c.fill();
  }
  c.fillStyle = 'rgba(30,45,20,0.28)';
  c.beginPath(); c.ellipse(0, 0, 17, 5, 0, 0, TAU); c.fill();
  c.scale(o.dir, 1);
  const ph = o.phase || 0, mv = o.moving;
  const bob = mv ? -Math.abs(Math.sin(ph)) * 2.2 : 0;
  const dark = '#2a2630';
  c.lineCap = 'round';
  const legs = [-10, -5, 6, 11];
  for (let i = 0; i < 4; i++) {
    const sw = mv ? Math.sin(ph + (i % 2 ? Math.PI : 0)) * 4 : 0;
    c.strokeStyle = dark; c.lineWidth = 3.6;
    c.beginPath(); c.moveTo(legs[i], -9 + bob); c.lineTo(legs[i] + sw, -2); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); dot(c, legs[i] + sw, -1.5, 2); c.fill();
  }
  c.translate(0, bob);
  // 尾巴
  const wag = Math.sin(o.wag || 0) * 6;
  c.strokeStyle = dark; c.lineWidth = 5;
  c.beginPath(); c.moveTo(-13, -15); c.quadraticCurveTo(-23, -17, -25 + wag * 0.3, -27 + wag); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); dot(c, -25 + wag * 0.3, -27 + wag, 3); c.fill();
  // 身體
  c.fillStyle = dark;
  c.beginPath(); c.ellipse(0, -14, 15.5, 8.5, 0, 0, TAU); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(5, -9.5, 9, 4, 0, 0, TAU); c.fill();
  // 項圈
  c.strokeStyle = '#e0453a'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(9, -22); c.lineTo(12, -12); c.stroke();
  c.fillStyle = '#ffd24a'; c.beginPath(); dot(c, 12.5, -11, 2); c.fill();
  // 頭
  c.save();
  c.translate(15, -22);
  c.rotate(-(o.bark || 0) * 0.3);
  c.fillStyle = dark;
  c.beginPath(); dot(c, 0, 0, 8.5); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(3, 1, 3, 6.5, 0.2, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(8.5, 3.2, 6, 4, 0, 0, TAU); c.fill();
  c.fillStyle = '#111';
  c.beginPath(); dot(c, 13.5, 2, 2.1); c.fill();
  if (o.bark > 0) {
    c.fillStyle = '#7a2230';
    c.beginPath(); c.ellipse(9.5, 6.5, 3.5, 2.6 * o.bark + 0.5, 0, 0, TAU); c.fill();
  }
  c.fillStyle = dark;
  c.beginPath(); c.ellipse(-4, -6.5, 3.6, 6.5, -0.7 + Math.sin((o.wag || 0) * 0.5) * 0.1, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); dot(c, 3, -2.5, 2); c.fill();
  c.fillStyle = '#111'; c.beginPath(); dot(c, 3.6, -2.5, 1.2); c.fill();
  c.restore();
  if (o.dizzy > 0) {
    const tt = performance.now() / 1000;
    for (let k = 0; k < 3; k++) {
      const a = tt * 7 + k * TAU / 3;
      drawStar(c, 15 + Math.cos(a) * 11, -38 + Math.sin(a) * 3.5, 3.6, '#ffe27a');
    }
  }
  if (o.dashT > 0) {
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-20 - k * 4, -22 + k * 7); c.lineTo(-40 - k * 6, -22 + k * 7); c.stroke(); }
  }
  c.restore();
};

// ---------- 夢境道具 ----------
const ITEM_GLOW = { bone: '255,255,255', moon: '255,230,140', note: '200,160,255', star: '255,226,122' };
Art.item = function (c, it, t) {
  const z = it.z || 0, bob = z > 0 ? 0 : Math.sin(t * 3 + it.x * 0.1) * 3;
  const left = it.life - it.t;
  c.save();
  c.translate(it.x, it.y);
  if (z <= 0 && left < 3 && Math.sin(t * 18) > 0.2) c.globalAlpha = 0.35;
  c.fillStyle = 'rgba(30,45,20,0.25)';
  c.beginPath(); c.ellipse(0, 0, 10, 3.5, 0, 0, TAU); c.fill();
  c.translate(0, -16 - z + bob);
  const gl = c.createRadialGradient(0, 0, 2, 0, 0, 24);
  gl.addColorStop(0, `rgba(${ITEM_GLOW[it.type]},0.75)`); gl.addColorStop(1, `rgba(${ITEM_GLOW[it.type]},0)`);
  c.fillStyle = gl; c.beginPath(); dot(c, 0, 0, 24); c.fill();
  if (it.type === 'bone') {
    c.rotate(-0.5);
    c.fillStyle = '#c9b9a0';
    c.beginPath(); dot(c, -8, -3, 4); dot(c, -8, 3, 4); dot(c, 8, -3, 4); dot(c, 8, 3, 4); c.fill();
    rr(c, -9, -3.5, 18, 7, 3); c.fill();
    c.fillStyle = '#fffaf0';
    c.beginPath(); dot(c, -8, -3, 3); dot(c, -8, 3, 3); dot(c, 8, -3, 3); dot(c, 8, 3, 3); c.fill();
    rr(c, -8, -2.5, 16, 5, 2); c.fill();
  } else if (it.type === 'moon') {
    Art.moon(c, 0, 0, 10, t, true);
  } else if (it.type === 'note') {
    c.fillStyle = '#7d5bd6'; c.beginPath(); dot(c, 0, 0, 12); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
    text(c, '♪', 0, 1, 16, '#ffffff');
  } else if (it.type === 'star') {
    if (z > 0) {
      c.strokeStyle = 'rgba(255,250,210,0.7)'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(22, -48); c.stroke();
    }
    c.rotate(Math.sin(t * 2 + it.x) * 0.3);
    drawStar(c, 0, 0, 10, '#ffe27a', '#fff3b8');
  }
  c.restore();
};

// 羊從夢裡的雲朵降落
Art.chute = function (c, x, top) {
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(x - 13, top + 5); c.lineTo(x - 5, top + 26); c.moveTo(x + 13, top + 5); c.lineTo(x + 5, top + 26); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.beginPath(); dot(c, x - 11, top, 9); dot(c, x + 11, top, 9); dot(c, x, top - 6, 11); c.fill();
  c.fillStyle = 'rgba(200,190,255,0.6)';
  c.beginPath(); c.ellipse(x, top + 6, 18, 3, 0, 0, TAU); c.fill();
};

// ---------- 夢魘狼 ----------
Art.wolf = function (c, o, t) {
  if (o.alpha <= 0.01) return;
  c.save();
  c.translate(o.x, o.y);
  c.globalAlpha = o.alpha;
  c.fillStyle = 'rgba(40,0,70,0.35)';
  c.beginPath(); c.ellipse(0, 0, 19, 6, 0, 0, TAU); c.fill();
  c.scale(o.dir, 1);
  const ph = o.phase || 0;
  const bob = -Math.abs(Math.sin(ph)) * 2;
  c.strokeStyle = '#1a1028'; c.lineWidth = 3; c.lineCap = 'round';
  const legs = [-11, -6, 7, 12];
  for (let i = 0; i < 4; i++) {
    const sw = Math.sin(ph + (i % 2 ? Math.PI : 0)) * 4;
    c.beginPath(); c.moveTo(legs[i], -9 + bob); c.lineTo(legs[i] + sw, -1); c.stroke();
  }
  c.translate(0, bob);
  // 煙霧尾巴
  for (let i = 0; i < 5; i++) {
    const k = i / 5;
    c.fillStyle = `rgba(70,40,110,${0.7 - k * 0.5})`;
    c.beginPath();
    dot(c, -16 - i * 6, -18 - i * 2 + Math.sin(t * 6 + i) * 2.5, 6 - i * 0.8);
    c.fill();
  }
  const g = c.createLinearGradient(0, -24, 0, -5);
  g.addColorStop(0, '#4a3270'); g.addColorStop(1, '#1e1430');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, -15, 18, 9, 0, 0, TAU); c.fill();
  c.fillStyle = '#3a2758';
  for (let i = 0; i < 4; i++) {
    c.beginPath(); c.moveTo(-10 + i * 6, -22); c.lineTo(-7 + i * 6, -28 - (i % 2) * 2); c.lineTo(-4 + i * 6, -22); c.fill();
  }
  c.save();
  c.translate(17, -22);
  c.fillStyle = '#2d1d45';
  c.beginPath(); c.moveTo(-5, -5); c.lineTo(-2, -15); c.lineTo(2, -5); c.fill();
  c.beginPath(); c.moveTo(1, -5); c.lineTo(5, -14); c.lineTo(8, -4); c.fill();
  c.beginPath(); c.ellipse(0, 0, 8.5, 7, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(3, -4); c.lineTo(17, 2); c.lineTo(3, 5); c.fill();
  c.shadowColor = '#ffcc33'; c.shadowBlur = 10;
  c.fillStyle = '#ffe066';
  c.beginPath(); c.ellipse(4, -2, 2.4, 1.4, 0.2, 0, TAU); c.fill();
  c.shadowBlur = 0;
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(8, 3); c.lineTo(9.5, 6); c.lineTo(11, 3); c.fill();
  c.restore();
  c.restore();
};

// ---------- 場景物件 ----------
Art.tree = function (c, x, y, r, t) {
  c.fillStyle = 'rgba(30,45,20,0.25)';
  c.beginPath(); c.ellipse(x + 4, y, r * 1.2, r * 0.4, 0, 0, TAU); c.fill();
  c.fillStyle = '#7a4e2c';
  rr(c, x - 4.5, y - r * 1.0, 9, r * 1.0 + 1, 3); c.fill();
  const sway = Math.sin(t * 1.2 + x) * 1.5;
  const cy = y - r * 1.65;
  c.fillStyle = '#2f7a3a';
  c.beginPath();
  dot(c, x + sway, cy, r * 1.15);
  dot(c, x - r * 0.7 + sway, cy + r * 0.45, r * 0.8);
  dot(c, x + r * 0.7 + sway, cy + r * 0.4, r * 0.85);
  c.fill();
  c.fillStyle = '#44a04c';
  c.beginPath();
  dot(c, x - r * 0.25 + sway, cy - r * 0.25, r * 0.75);
  dot(c, x + r * 0.5 + sway, cy + r * 0.1, r * 0.5);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.beginPath(); dot(c, x - r * 0.45 + sway, cy - r * 0.5, r * 0.32); c.fill();
};

Art.rock = function (c, x, y, r) {
  c.fillStyle = 'rgba(30,45,20,0.25)';
  c.beginPath(); c.ellipse(x + 2, y + r * 0.35, r * 1.15, r * 0.45, 0, 0, TAU); c.fill();
  c.fillStyle = '#6f6c7a';
  c.beginPath();
  c.moveTo(x - r, y + r * 0.3);
  c.quadraticCurveTo(x - r * 1.05, y - r * 0.6, x - r * 0.3, y - r * 0.95);
  c.quadraticCurveTo(x + r * 0.5, y - r * 1.15, x + r * 0.95, y - r * 0.3);
  c.quadraticCurveTo(x + r * 1.1, y + r * 0.3, x + r * 0.6, y + r * 0.45);
  c.lineTo(x - r * 0.6, y + r * 0.5);
  c.closePath(); c.fill();
  c.fillStyle = '#a3a1ae';
  c.beginPath(); c.ellipse(x - r * 0.15, y - r * 0.45, r * 0.6, r * 0.35, -0.2, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.6, r * 0.22, r * 0.12, -0.3, 0, TAU); c.fill();
};

Art.bush = function (c, x, y, r) {
  c.fillStyle = 'rgba(30,45,20,0.25)';
  c.beginPath(); c.ellipse(x, y + 2, r * 1.2, r * 0.4, 0, 0, TAU); c.fill();
  c.fillStyle = '#3d8a3a';
  c.beginPath();
  dot(c, x - r * 0.55, y - r * 0.4, r * 0.7);
  dot(c, x + r * 0.55, y - r * 0.4, r * 0.7);
  dot(c, x, y - r * 0.85, r * 0.8);
  c.fill();
  c.fillStyle = '#58ad4f';
  c.beginPath(); dot(c, x - r * 0.2, y - r * 1.05, r * 0.45); c.fill();
  c.fillStyle = '#e8434f';
  [[-0.5, -0.5], [0.4, -0.7], [0.1, -0.2], [-0.1, -1.1]].forEach(([dx, dy]) => {
    c.beginPath(); dot(c, x + dx * r, y + dy * r, 2); c.fill();
  });
};

Art.post = function (c, px, gy, h = 27) {
  c.fillStyle = 'rgba(30,45,20,0.25)';
  c.beginPath(); c.ellipse(px + 1, gy, 6, 2.5, 0, 0, TAU); c.fill();
  c.fillStyle = '#6e4526';
  rr(c, px - 4, gy - h, 8, h + 1, 2); c.fill();
  c.fillStyle = '#c99358';
  c.fillRect(px - 2.5, gy - h + 1.5, 5, h - 3);
  c.fillStyle = '#e6b67d';
  c.fillRect(px - 2.5, gy - h + 1.5, 5, 3);
};

Art.fenceH = function (c, x0, x1, gy) {
  const n = Math.max(1, Math.round((x1 - x0) / 32));
  const step = (x1 - x0) / n;
  c.fillStyle = '#6e4526';
  c.fillRect(x0, gy - 21, x1 - x0, 6);
  c.fillRect(x0, gy - 12, x1 - x0, 6);
  c.fillStyle = '#bf8a52';
  c.fillRect(x0, gy - 20, x1 - x0, 4);
  c.fillRect(x0, gy - 11, x1 - x0, 4);
  for (let i = 0; i <= n; i++) Art.post(c, x0 + i * step, gy);
};

Art.railV = function (c, px, y0, y1) {
  c.fillStyle = '#6e4526';
  c.fillRect(px - 3.5, y0 - 21, 7, y1 - y0 + 12);
  c.fillStyle = '#bf8a52';
  c.fillRect(px - 2, y0 - 20, 4, y1 - y0 + 10);
};

Art.gate = function (c, pen) {
  const { x, y, w, h, gate, gw, T } = pen;
  if (gate === 'top' || gate === 'bottom') {
    const gy = gate === 'top' ? y + T : y + h;
    const x0 = x + (w - gw) / 2, x1 = x0 + gw;
    c.fillStyle = '#6e4526'; c.fillRect(x0, gy - 15, gw, 8);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#e8574a' : '#fff6e0';
      c.fillRect(x0 + i * gw / 6, gy - 14, gw / 6, 6);
    }
    Art.post(c, x0, gy, 18); Art.post(c, x1, gy, 18);
  } else {
    const gx = gate === 'left' ? x + T / 2 : x + w - T / 2;
    const y0 = y + (h - gw) / 2, y1 = y0 + gw;
    c.fillStyle = '#6e4526'; c.fillRect(gx - 4, y0 - 15, 8, y1 - y0 + 8);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#e8574a' : '#fff6e0';
      c.fillRect(gx - 2.5, y0 - 14 + i * (gw + 6) / 6, 5, (gw + 6) / 6);
    }
    Art.post(c, gx, y0, 18); Art.post(c, gx, y1, 18);
  }
};

Art.sign = function (c, x, gy, label) {
  Art.post(c, x, gy, 34);
  c.save();
  c.translate(x, gy - 40);
  c.rotate(-0.04);
  c.fillStyle = '#6e4526'; rr(c, -30, -12, 60, 24, 5); c.fill();
  c.fillStyle = '#f0d19a'; rr(c, -28, -10, 56, 20, 4); c.fill();
  text(c, label, 0, 1, 13, '#5a3b1a');
  c.restore();
};

Art.ground = function (g, seed, pal) {
  const R = rng(seed);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, pal[0]); grd.addColorStop(1, pal[1]);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 45; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(255,255,210,0.07)' : 'rgba(20,70,20,0.07)';
    g.beginPath(); g.ellipse(R() * W, R() * H, 40 + R() * 90, 20 + R() * 50, R() * 3, 0, TAU); g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 750; i++) {
    const x = R() * W, y = R() * H, s = 3 + R() * 4;
    g.strokeStyle = R() < 0.5 ? pal[2] : pal[3];
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x - s * 0.6, y - s); g.lineTo(x, y); g.lineTo(x + s * 0.6, y - s);
    g.moveTo(x, y); g.lineTo(x + s * 0.2, y - s * 1.25);
    g.stroke();
  }
  const fc = ['#ffffff', '#ffe066', '#ffb3c7', '#c9b6ff'];
  for (let i = 0; i < 75; i++) {
    const x = R() * W, y = R() * H;
    g.fillStyle = fc[(R() * fc.length) | 0];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU;
      g.beginPath(); dot(g, x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 1.8); g.fill();
    }
    g.fillStyle = '#f6c945';
    g.beginPath(); dot(g, x, y, 1.5); g.fill();
  }
};

Art.water = function (g, r) {
  g.fillStyle = '#d8c58e';
  rr(g, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 20); g.fill();
  const gr = g.createLinearGradient(0, r.y, 0, r.y + r.h);
  gr.addColorStop(0, '#62bde8'); gr.addColorStop(1, '#3a86c4');
  g.fillStyle = gr;
  rr(g, r.x, r.y, r.w, r.h, 16); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2;
  rr(g, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 13); g.stroke();
};

Art.waterAnim = function (c, r, t) {
  c.save();
  rr(c, r.x, r.y, r.w, r.h, 16); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.lineCap = 'round';
  const n = Math.max(3, Math.round(r.w * r.h / 2500));
  for (let k = 0; k < n; k++) {
    const x = r.x + ((k * 53.7 + t * 14) % r.w);
    const y = r.y + ((k * 37.3 + k * k * 3.1) % r.h);
    const a = 0.5 + 0.5 * Math.sin(t * 2 + k);
    c.globalAlpha = a;
    c.beginPath(); c.moveTo(x - 6, y); c.quadraticCurveTo(x, y - 3, x + 6, y); c.stroke();
  }
  c.restore();
};

Art.bridge = function (g, b) {
  g.fillStyle = 'rgba(30,40,20,0.25)';
  g.fillRect(b.x + 3, b.y + 4, b.w, b.h);
  g.fillStyle = '#b98a52';
  g.fillRect(b.x, b.y, b.w, b.h);
  g.strokeStyle = '#7d5531'; g.lineWidth = 2;
  for (let x = b.x + 9; x < b.x + b.w; x += 10) { g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke(); }
  g.fillStyle = '#6e4526';
  g.fillRect(b.x, b.y - 2, b.w, 5); g.fillRect(b.x, b.y + b.h - 3, b.w, 5);
};

Art.penFloor = function (g, pen, seed) {
  const R = rng(seed + 99);
  g.fillStyle = '#c9b46c';
  rr(g, pen.x - 2, pen.y - 2, pen.w + 4, pen.h + 4, 10); g.fill();
  g.fillStyle = '#ead89b';
  rr(g, pen.x + 2, pen.y + 2, pen.w - 4, pen.h - 4, 8); g.fill();
  g.strokeStyle = 'rgba(170,130,50,0.5)'; g.lineWidth = 1.3; g.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const x = pen.x + 8 + R() * (pen.w - 16), y = pen.y + 8 + R() * (pen.h - 16);
    const a = R() * Math.PI, l = 4 + R() * 6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
};

Art.moon = function (c, x, y, r, t, sleepy = true) {
  const gl = c.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
  gl.addColorStop(0, 'rgba(255,240,190,0.45)');
  gl.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = gl;
  c.beginPath(); dot(c, x, y, r * 2.6); c.fill();
  c.fillStyle = '#fff4c9';
  c.beginPath(); dot(c, x, y, r); c.fill();
  c.fillStyle = 'rgba(220,200,140,0.35)';
  c.beginPath(); dot(c, x - r * 0.4, y - r * 0.35, r * 0.16); dot(c, x + r * 0.45, y + r * 0.4, r * 0.11); dot(c, x + r * 0.2, y - r * 0.55, r * 0.08); c.fill();
  if (sleepy) {
    c.strokeStyle = '#8a6a3a'; c.lineWidth = Math.max(2, r * 0.06); c.lineCap = 'round';
    c.beginPath(); c.arc(x - r * 0.33, y - r * 0.02, r * 0.14, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    c.beginPath(); c.arc(x + r * 0.33, y - r * 0.02, r * 0.14, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    c.beginPath(); c.arc(x, y + r * 0.28, r * 0.12, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.fillStyle = 'rgba(255,150,150,0.45)';
    c.beginPath(); dot(c, x - r * 0.55, y + r * 0.22, r * 0.1); dot(c, x + r * 0.55, y + r * 0.22, r * 0.1); c.fill();
  }
};
