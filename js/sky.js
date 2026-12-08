// 星空の描画（キャンバス）。座標は星座ごとの立体射影（度単位、x は東が左、y は北が上）
const cache = new Map();
let indexPromise, mythPromise;

export function loadIndex() {
  return (indexPromise ??= fetch('data/index.json').then(r => r.json()));
}
export function loadMyths() {
  return (mythPromise ??= fetch('data/myths.json').then(r => r.json()));
}
export function loadConst(id) {
  if (!cache.has(id)) {
    cache.set(id, fetch(`data/c/${id}.json`).then(r => {
      if (!r.ok) throw new Error('not found');
      return r.json();
    }).then(prep));
  }
  return cache.get(id);
}

function prep(d) {
  d.S = d.stars.map((s, i) => ({ i, x: s[0], y: s[1], mag: s[2], bv: s[3], name: s[4], desig: s[5], ext: !!s[6] }));
  d.inS = d.S.filter(s => !s.ext);
  // 天の川の明るさ格子を小さな画像にしておく
  const { w, h, v } = d.mw;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const A = [0, 14, 22, 32, 44, 58];
  for (let k = 0; k < w * h; k++) {
    const a = A[+v[k]];
    img.data[k * 4] = 170; img.data[k * 4 + 1] = 180; img.data[k * 4 + 2] = 210; img.data[k * 4 + 3] = a;
  }
  g.putImageData(img, 0, 0);
  // 2段階に拡大してなめらかにする
  const big = document.createElement('canvas');
  big.width = w * 8; big.height = h * 8;
  const bg = big.getContext('2d');
  bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
  const mid = document.createElement('canvas');
  mid.width = w * 3; mid.height = h * 3;
  const mg = mid.getContext('2d');
  mg.imageSmoothingEnabled = true; mg.imageSmoothingQuality = 'high';
  mg.drawImage(c, 0, 0, mid.width, mid.height);
  bg.drawImage(mid, 0, 0, big.width, big.height);
  // かすかなむらを足して雲のような質感にする
  bg.globalCompositeOperation = 'destination-out';
  let seed = d.id.charCodeAt(0) * 131 + d.id.charCodeAt(1);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 260; k++) {
    const x = rnd() * big.width, y = rnd() * big.height, r = 6 + rnd() * 26;
    const gr = bg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${0.18 + rnd() * 0.3})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = gr;
    bg.fillRect(x - r, y - r, r * 2, r * 2);
  }
  d.mwImg = big;
  return d;
}

// B−V 色指数から星の色
export function bvColor(bv) {
  const t = Math.max(-0.4, Math.min(2.0, bv));
  const stops = [
    [-0.4, [155, 178, 255]], [0.0, [202, 216, 255]], [0.3, [240, 242, 255]], [0.6, [255, 244, 232]],
    [0.9, [255, 226, 190]], [1.3, [255, 205, 150]], [2.0, [255, 175, 110]],
  ];
  for (let k = 1; k < stops.length; k++) {
    if (t <= stops[k][0]) {
      const [a, ca] = stops[k - 1], [b, cb] = stops[k];
      const f = (t - a) / (b - a);
      return ca.map((v, j) => Math.round(v + (cb[j] - v) * f));
    }
  }
  return stops.at(-1)[1];
}

const sprites = new Map();
function sprite(bv) {
  const key = Math.round(Math.max(-0.4, Math.min(2, bv)) * 10);
  if (sprites.has(key)) return sprites.get(key);
  const [r, g, b] = bvColor(key / 10);
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.07, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.13, `rgba(${r},${g},${b},0.85)`);
  gr.addColorStop(0.22, `rgba(${r},${g},${b},0.32)`);
  gr.addColorStop(0.4, `rgba(${r},${g},${b},0.09)`);
  gr.addColorStop(0.7, `rgba(${r},${g},${b},0.02)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, S, S);
  sprites.set(key, c);
  return c;
}

// 等級から見かけの半径（CSS px、星の芯の大きさ）
export function starRadius(mag, zoom = 1) {
  const r = 0.8 + 0.5 * Math.pow(Math.max(0, 6.6 - mag), 1.2);
  return r * Math.pow(Math.max(1, zoom), 0.28);
}

export class View {
  constructor(d, w, h, pad = { t: 24, r: 24, b: 24, l: 24 }) {
    this.d = d; this.resize(w, h, pad);
  }
  resize(w, h, pad = this.pad) {
    this.w = w; this.h = h; this.pad = pad;
    const [x0, y0, x1, y1] = this.d.bbox;
    const aw = w - pad.l - pad.r, ah = h - pad.t - pad.b;
    this.fit = Math.min(aw / (x1 - x0), ah / (y1 - y0));
    this.reset();
  }
  reset() {
    const [x0, y0, x1, y1] = this.d.bbox, p = this.pad;
    this.s = this.fit;
    this.tx = p.l + (this.w - p.l - p.r) / 2 - ((x0 + x1) / 2) * this.s;
    this.ty = p.t + (this.h - p.t - p.b) / 2 + ((y0 + y1) / 2) * this.s;
  }
  get zoom() { return this.s / this.fit; }
  X(x) { return x * this.s + this.tx; }
  Y(y) { return -y * this.s + this.ty; }
  inv(px, py) { return [(px - this.tx) / this.s, -(py - this.ty) / this.s]; }
  zoomAt(px, py, f) {
    const ns = Math.max(this.fit * 0.9, Math.min(this.fit * 10, this.s * f));
    const k = ns / this.s;
    this.tx = px - (px - this.tx) * k; this.ty = py - (py - this.ty) * k; this.s = ns;
    this.clamp();
  }
  pan(dx, dy) { this.tx += dx; this.ty += dy; this.clamp(); }
  clamp() {
    // 空域が画面の外へ逃げないようにする
    const [x0, y0, x1, y1] = this.d.bbox;
    const m = 60;
    const L = this.X(x0), R = this.X(x1), T = this.Y(y1), B = this.Y(y0);
    if (R < m) this.tx += m - R;
    if (L > this.w - m) this.tx -= L - (this.w - m);
    if (B < m) this.ty += m - B;
    if (T > this.h - m) this.ty -= T - (this.h - m);
  }
}

function boundaryPath(ctx, d, v) {
  ctx.beginPath();
  for (const ring of d.bounds) {
    ring.forEach(([x, y], k) => (k ? ctx.lineTo(v.X(x), v.Y(y)) : ctx.moveTo(v.X(x), v.Y(y))));
    ctx.closePath();
  }
}

// opts: lines, lineColor, lines2, line2Color, selected, candidate, labels, showExt, fade, dash
export function render(ctx, d, v, o = {}) {
  const W = v.w, H = v.h;
  ctx.save();
  // 夜空の地色
  const g = ctx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
  g.addColorStop(0, '#0a1430');
  g.addColorStop(0.55, '#060c1e');
  g.addColorStop(1, '#02040b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 天の川
  const [mx0, my0, mx1, my1] = d.mw.box;
  ctx.globalAlpha = o.mwAlpha ?? 1;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(d.mwImg, v.X(mx0), v.Y(my1), (mx1 - mx0) * v.s, (my1 - my0) * v.s);
  ctx.globalAlpha = 1;
  // 空域の外を暗くする
  ctx.beginPath();
  ctx.rect(-10, -10, W + 20, H + 20);
  for (const ring of d.bounds) {
    ring.forEach(([x, y], k) => (k ? ctx.lineTo(v.X(x), v.Y(y)) : ctx.moveTo(v.X(x), v.Y(y))));
    ctx.closePath();
  }
  ctx.fillStyle = 'rgba(1,2,7,0.62)';
  ctx.fill('evenodd');
  // 境界線
  boundaryPath(ctx, d, v);
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(214,170,110,0.55)';
  ctx.stroke();
  ctx.setLineDash([]);

  const zoom = v.zoom;
  const k0 = o.starScale ?? 1;
  const rad = mag => starRadius(mag, zoom) * k0;
  const gap = s => rad(s.mag) + 4;
  const drawLines = (lines, color, width, glow) => {
    if (!lines?.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
    ctx.beginPath();
    for (const [a, b] of lines) {
      const A = d.S[a], B = d.S[b];
      let x1 = v.X(A.x), y1 = v.Y(A.y), x2 = v.X(B.x), y2 = v.Y(B.y);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ga = gap(A), gb = gap(B);
      if (len <= ga + gb + 2) continue;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      ctx.moveTo(x1 + ux * ga, y1 + uy * ga);
      ctx.lineTo(x2 - ux * gb, y2 - uy * gb);
    }
    ctx.stroke();
    ctx.restore();
  };
  drawLines(o.lines2, o.line2Color, o.line2Width ?? 2, 6);
  drawLines(o.lines, o.lineColor ?? 'rgba(130,185,255,0.92)', o.lineWidth ?? 2.2, 7);

  // ラバーバンド（なぞって線を引く途中）
  if (o.band) {
    const [ax, ay, bx, by] = o.band;
    ctx.save();
    ctx.strokeStyle = 'rgba(160,205,255,0.6)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();
  }

  // 星
  ctx.globalCompositeOperation = 'lighter';
  const list = o.showExt ? d.S : d.inS;
  for (let k = list.length - 1; k >= 0; k--) {
    const s = list[k];
    const x = v.X(s.x), y = v.Y(s.y);
    if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
    const r = rad(s.mag);
    const R = r * (s.mag < 1.5 ? 5.6 : 4.4);
    ctx.globalAlpha = s.ext ? 0.45 : Math.min(1, 0.55 + (6.2 - s.mag) * 0.14);
    ctx.drawImage(sprite(s.bv), x - R, y - R, R * 2, R * 2);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // 選択中・指の下の星
  const ring = (i, color, rad0, w = 1.6) => {
    const s = d.S[i];
    ctx.beginPath();
    ctx.arc(v.X(s.x), v.Y(s.y), Math.max(rad0, rad(s.mag) + 7), 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  };
  if (o.selected != null) {
    ring(o.selected, 'rgba(255,214,120,0.95)', 11, 2);
  }
  if (o.candidate != null && o.candidate !== o.selected) ring(o.candidate, 'rgba(170,215,255,0.95)', 13, 1.8);

  // 星の名前
  if (o.labels) {
    ctx.font = '11px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(170,190,220,0.72)';
    const lim = 2.2 + Math.log2(Math.max(1, v.zoom)) * 1.2;
    const boxes = [];
    for (const s of d.inS) {
      if (!s.name || s.mag > lim) continue;
      if (/^[A-Za-z]/.test(s.name) && s.mag > 1.6) continue;
      const x = v.X(s.x) + rad(s.mag) + 5, y = v.Y(s.y) - 1;
      const w = ctx.measureText(s.name).width;
      const b = [x - 2, y - 8, x + w + 2, y + 8];
      if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      boxes.push(b);
      ctx.fillText(s.name, x, y);
    }
  }
  ctx.restore();
}

export function lineKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
