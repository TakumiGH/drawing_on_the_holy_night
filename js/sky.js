// 星空の描画（キャンバス）。座標は星座ごとの立体射影（度単位、x は東が左、y は北が上）
const cache = new Map();
const mwKeep = [];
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

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function rotBox(d, th) {
  const c = Math.cos(th), s = Math.sin(th);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of d.pts) {
    const a = x * c - y * s, b = x * s + y * c;
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
  }
  return [x0, y0, x1, y1];
}

function prep(d) {
  d.S = d.stars.map((s, i) => ({ i, x: s[0], y: s[1], mag: s[2], bv: s[3], name: s[4], desig: s[5], ext: !!s[6] }));
  d.inS = d.S.filter(s => !s.ext);
  // 縦長の画面に大きく収まるよう、細長い星座は回して表示する（回さなくても十分なら北が上のまま）
  d.pts = d.bounds.flat();
  const fitAt = th => { const [x0, y0, x1, y1] = rotBox(d, th); return Math.min(0.62 / (x1 - x0), 1 / (y1 - y0)); };
  const f0 = fitAt(0);
  let best = 0, bf = f0;
  for (let a = -90; a <= 90; a += 5) {
    const th = a * Math.PI / 180, f = fitAt(th);
    if (f > bf * 1.02 || (Math.abs(f - bf) < bf * 0.02 && Math.abs(th) < Math.abs(best))) { bf = f; best = th; }
  }
  d.rot = bf > f0 * 1.25 ? best : 0;
  return d;
}

// 天の川の明るさ格子を、なめらかで端の目立たない画像にする
function milkyWay(d) {
  const { w, h, v } = d.mw;
  const c = canvas(w, h), g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const A = [0, 24, 40, 58, 78, 102];
  for (let k = 0; k < w * h; k++) {
    const a = A[+v[k]];
    img.data[k * 4] = 170; img.data[k * 4 + 1] = 182; img.data[k * 4 + 2] = 212; img.data[k * 4 + 3] = a;
  }
  g.putImageData(img, 0, 0);
  let cur = c;
  for (const f of [2, 2, 2]) { // 少しずつ拡大して補間
    const n = canvas(cur.width * f, cur.height * f), ng = n.getContext('2d');
    ng.imageSmoothingEnabled = true; ng.imageSmoothingQuality = 'high';
    ng.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  // ぼかし（ずらして重ねる）
  const big = canvas(cur.width, cur.height), bg = big.getContext('2d');
  const rad = 10;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    bg.globalAlpha = 1 / 7;
    bg.drawImage(cur, Math.cos(a) * rad, Math.sin(a) * rad);
  }
  bg.globalAlpha = 0.35;
  bg.drawImage(cur, 0, 0);
  bg.globalAlpha = 1;
  // むら（暗い筋や雲のような濃淡）
  bg.globalCompositeOperation = 'destination-out';
  let seed = d.id.charCodeAt(0) * 131 + d.id.charCodeAt(1) * 7 + (d.id.charCodeAt(2) || 1);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 1400; k++) {
    const big1 = k < 300;
    const x = rnd() * big.width, y = rnd() * big.height, r = big1 ? 10 + rnd() * 34 : 2 + rnd() * 9;
    const gr = bg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${big1 ? 0.15 + rnd() * 0.35 : 0.1 + rnd() * 0.35})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = gr;
    bg.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 明るいむら（星雲状の濃いところ）
  bg.globalCompositeOperation = 'source-atop';
  for (let k = 0; k < 160; k++) {
    const x = rnd() * big.width, y = rnd() * big.height, r = 4 + rnd() * 16;
    const gr = bg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(215,220,235,${0.08 + rnd() * 0.14})`);
    gr.addColorStop(1, 'rgba(215,220,235,0)');
    bg.fillStyle = gr;
    bg.fillRect(x - r, y - r, r * 2, r * 2);
  }
  bg.globalCompositeOperation = 'destination-out';
  // 画像の四辺をなだらかに消す
  const W = big.width, H = big.height, fx = W * 0.14, fy = H * 0.14;
  const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const gr = bg.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = gr; bg.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, fx, 0, 0, 0, fx, H);
  edge(W, 0, W - fx, 0, W - fx, 0, fx, H);
  edge(0, 0, 0, fy, 0, 0, W, fy);
  edge(0, H, 0, H - fy, 0, H - fy, W, fy);
  bg.globalCompositeOperation = 'source-over';
  return big;
}

// 夜空の細かな粒子（背景の質感）
let grain;
function grainPattern(ctx) {
  if (!grain) {
    const c = canvas(160, 160), g = c.getContext('2d');
    const img = g.createImageData(160, 160);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 160 * 160; k++) {
      const n = rnd();
      img.data[k * 4] = 150; img.data[k * 4 + 1] = 165; img.data[k * 4 + 2] = 210;
      img.data[k * 4 + 3] = n > 0.99 ? 14 : n * 5;
    }
    g.putImageData(img, 0, 0);
    grain = c;
  }
  return ctx.createPattern(grain, 'repeat');
}

// B−V 色指数から星の色
export function bvColor(bv) {
  const t = Math.max(-0.4, Math.min(2.0, bv));
  const stops = [
    [-0.4, [155, 178, 255]], [0.0, [200, 214, 255]], [0.3, [238, 241, 255]], [0.6, [255, 244, 230]],
    [0.9, [255, 224, 186]], [1.3, [255, 202, 145]], [2.0, [255, 170, 100]],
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
function sprite(bv, bright) {
  const key = Math.round(Math.max(-0.4, Math.min(2, bv)) * 10) + (bright ? 'b' : '');
  if (sprites.has(key)) return sprites.get(key);
  const [r, g, b] = bvColor(Math.round(Math.max(-0.4, Math.min(2, bv)) * 10) / 10);
  const S = 128, c = canvas(S, S), x = c.getContext('2d');
  const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  // 鋭い芯 → 色のついた細いにじみ → ごく淡い光（明るい星だけ広め）
  const core = bright ? 0.12 : 0.2;
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(core * 0.6, `rgba(${Math.round((255 + r) / 2)},${Math.round((255 + g) / 2)},${Math.round((255 + b) / 2)},1)`);
  gr.addColorStop(core, `rgba(${r},${g},${b},0.75)`);
  gr.addColorStop(core * 1.35, `rgba(${r},${g},${b},0.16)`);
  gr.addColorStop(core * 2.2, `rgba(${r},${g},${b},${bright ? 0.07 : 0.025})`);
  gr.addColorStop(bright ? 0.6 : 0.7, `rgba(${r},${g},${b},${bright ? 0.022 : 0})`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, S, S);
  sprites.set(key, c);
  return c;
}

// 等級から見かけの半径（CSS px、星の芯の大きさ）
export function starRadius(mag, zoom = 1) {
  const r = 0.6 + 0.19 * Math.pow(Math.max(0, 6.6 - mag), 1.55);
  return r * Math.pow(Math.max(1, zoom), 0.3);
}
function starAlpha(mag) {
  return Math.max(0.24, Math.min(1, 0.24 + (6.2 - mag) * 0.25));
}

export function drawStar(ctx, x, y, mag, bv, alpha = 1) {
  const r = starRadius(mag), bright = mag < 2.6, R = r / (bright ? 0.12 : 0.2);
  ctx.globalAlpha = starAlpha(mag) * alpha;
  ctx.drawImage(sprite(bv, bright), x - R, y - R, R * 2, R * 2);
  ctx.globalAlpha = 1;
}

export class View {
  constructor(d, w, h, pad = { t: 24, r: 24, b: 24, l: 24 }, rot = d.rot) {
    this.d = d; this.rot = rot; this.c = Math.cos(rot); this.sn = Math.sin(rot);
    this.box = rot ? rotBox(d, rot) : d.bbox;
    this.resize(w, h, pad);
  }
  // 回転後の平面座標
  px(x, y) { return this.rot ? [x * this.c - y * this.sn, x * this.sn + y * this.c] : [x, y]; }
  resize(w, h, pad = this.pad) {
    this.w = w; this.h = h; this.pad = pad;
    const [x0, y0, x1, y1] = this.box;
    const aw = w - pad.l - pad.r, ah = h - pad.t - pad.b;
    this.fit = Math.min(aw / (x1 - x0), ah / (y1 - y0));
    Object.assign(this, this.home());
  }
  home() {
    const [x0, y0, x1, y1] = this.box, p = this.pad, s = this.fit;
    return {
      s,
      tx: p.l + (this.w - p.l - p.r) / 2 - ((x0 + x1) / 2) * s,
      ty: p.t + (this.h - p.t - p.b) / 2 + ((y0 + y1) / 2) * s,
    };
  }
  reset() { Object.assign(this, this.home()); }
  get zoom() { return this.s / this.fit; }
  // 星の座標 → 画面
  sx(o) { const [x] = this.px(o.x, o.y); return x * this.s + this.tx; }
  sy(o) { const [, y] = this.px(o.x, o.y); return -y * this.s + this.ty; }
  P(x, y) { const [a, b] = this.px(x, y); return [a * this.s + this.tx, -b * this.s + this.ty]; }
  zoomAt(px, py, f) {
    const ns = Math.max(this.fit * 0.9, Math.min(this.fit * 12, this.s * f));
    const k = ns / this.s;
    this.tx = px - (px - this.tx) * k; this.ty = py - (py - this.ty) * k; this.s = ns;
    this.clamp();
  }
  pan(dx, dy) { this.tx += dx; this.ty += dy; return this.clamp(); }
  clamp() {
    // 空域が画面の外へ逃げないようにする。止めたら true
    const [x0, y0, x1, y1] = this.box;
    const m = 70;
    const L = x0 * this.s + this.tx, R = x1 * this.s + this.tx, T = -y1 * this.s + this.ty, B = -y0 * this.s + this.ty;
    let hit = false;
    if (R < m) { this.tx += m - R; hit = true; }
    if (L > this.w - m) { this.tx -= L - (this.w - m); hit = true; }
    if (B < m) { this.ty += m - B; hit = true; }
    if (T > this.h - m) { this.ty -= T - (this.h - m); hit = true; }
    return hit;
  }
}

function ringsPath(ctx, d, v) {
  for (const ring of d.bounds) {
    ring.forEach(([x, y], k) => { const [a, b] = v.P(x, y); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
    ctx.closePath();
  }
}

// opts: lines, lineColor, lines2, line2Color, selected, candidate, hiLine, labels, showExt, starScale, band, bg
export function render(ctx, d, v, o = {}) {
  const W = v.w, H = v.h;
  ctx.save();
  if (o.bg !== false) {
    // 夜空の地色（わずかな明るさのむら）
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#04060d');
    g.addColorStop(0.6, '#05070f');
    g.addColorStop(1, '#020309');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createRadialGradient(W * 0.3, H * 0.25, 0, W * 0.3, H * 0.25, Math.max(W, H) * 0.9);
    g2.addColorStop(0, 'rgba(34,46,74,0.22)');
    g2.addColorStop(1, 'rgba(34,46,74,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }
  // 天の川（画像は直近の数星座ぶんだけ持つ）
  if (!d.mwImg) {
    d.mwImg = milkyWay(d);
    mwKeep.push(d);
    while (mwKeep.length > 8) mwKeep.shift().mwImg = null;
  }
  const [mx0, my0, mx1, my1] = d.mw.box;
  ctx.save();
  ctx.translate(v.tx, v.ty);
  if (v.rot) ctx.rotate(-v.rot);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(d.mwImg, mx0 * v.s, -my1 * v.s, (mx1 - mx0) * v.s, (my1 - my0) * v.s);
  ctx.restore();
  // 粒子
  if (o.bg !== false) {
    ctx.fillStyle = grainPattern(ctx);
    ctx.fillRect(0, 0, W, H);
  }
  // 空域の外を暗くする
  ctx.beginPath();
  ctx.rect(-10, -10, W + 20, H + 20);
  ringsPath(ctx, d, v);
  ctx.fillStyle = 'rgba(1,2,6,0.58)';
  ctx.fill('evenodd');
  // 境界線
  ctx.beginPath();
  ringsPath(ctx, d, v);
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(214,170,110,0.55)';
  ctx.stroke();
  ctx.setLineDash([]);

  const zoom = v.zoom;
  const k0 = o.starScale ?? 1;
  const rad = mag => starRadius(mag, zoom) * k0;
  const gap = s => rad(s.mag) + 4;
  const seg = (A, B) => {
    const x1 = v.sx(A), y1 = v.sy(A), x2 = v.sx(B), y2 = v.sy(B);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ga = gap(A), gb = gap(B);
    if (len <= ga + gb + 2) return null;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    return [x1 + ux * ga, y1 + uy * ga, x2 - ux * gb, y2 - uy * gb];
  };
  const drawLines = (lines, color, width, glow) => {
    if (!lines?.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
    ctx.beginPath();
    for (const [a, b] of lines) {
      const q = seg(d.S[a], d.S[b]);
      if (!q) continue;
      ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]);
    }
    ctx.stroke();
    ctx.restore();
  };
  drawLines(o.lines2, o.line2Color, o.line2Width ?? 2, 6);
  drawLines(o.lines, o.lineColor ?? 'rgba(130,185,255,0.92)', o.lineWidth ?? 2.2, 7);
  if (o.hiLine) drawLines([o.hiLine], 'rgba(255,120,120,0.95)', 3.2, 10);

  if (o.band) {
    const [ax, ay, bx, by] = o.band;
    ctx.save();
    ctx.strokeStyle = 'rgba(160,205,255,0.7)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();
  }

  // 星
  ctx.globalCompositeOperation = 'lighter';
  const list = o.showExt ? d.S : d.inS;
  for (let k = list.length - 1; k >= 0; k--) {
    const s = list[k];
    const x = v.sx(s), y = v.sy(s);
    if (x < -60 || y < -60 || x > W + 60 || y > H + 60) continue;
    const r = rad(s.mag);
    const bright = s.mag < 2.6;
    const core = bright ? 0.12 : 0.2;
    const R = r / core;
    ctx.globalAlpha = s.ext ? 0.4 : starAlpha(s.mag);
    ctx.drawImage(sprite(s.bv, bright), x - R, y - R, R * 2, R * 2);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  const ring = (i, color, rad0, w = 1.6) => {
    const s = d.S[i];
    ctx.beginPath();
    ctx.arc(v.sx(s), v.sy(s), Math.max(rad0, rad(s.mag) + 7), 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  };
  if (o.selected != null) ring(o.selected, 'rgba(255,214,120,0.95)', 11, 2);
  if (o.candidate != null && o.candidate !== o.selected) ring(o.candidate, 'rgba(170,215,255,0.95)', 12, 1.8);

  // 星の名前（ほかの星や名前に重ならないものだけ）
  if (o.labels) {
    ctx.font = '11px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(170,190,220,0.75)';
    const lim = 2.2 + Math.log2(Math.max(1, v.zoom)) * 1.3;
    const pts = d.inS.map(s => [v.sx(s), v.sy(s), s.i, s.mag]);
    const boxes = (o.avoid || []).slice();
    const named = d.inS.filter(s => s.name);
    const top3 = new Set(named.filter(s => /[^\x00-\x7f]/.test(s.name)).slice(0, 3).map(s => s.i)); // inS は明るい順
    for (const s of named) {
      const pri = s.mag < 1.5 || (top3.has(s.i) && s.mag < 3.5);
      if (!pri && (s.mag > lim || (/^[A-Za-z]/.test(s.name) && s.mag > 1.6))) continue;
      const w = ctx.measureText(s.name).width;
      const sx = v.sx(s), sy = v.sy(s), off = rad(s.mag) + 5;
      const spots = [[sx + off, sy - 1], [sx - off - w, sy - 1], [sx - w / 2, sy - off - 7], [sx - w / 2, sy + off + 7],
        [sx + off + 2, sy - off - 6], [sx - off - w - 2, sy - off - 6], [sx + off + 2, sy + off + 6], [sx - off - w - 2, sy + off + 6]];
      // 重要な星は、暗い星（5等より暗い）とは重なってもよい
      for (const strict of pri ? [true, false, null] : [true]) {
        let done = false;
        for (const [bx, by] of spots) {
          const b = [bx - 2, by - 7, bx + w + 2, by + 7];
          if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue;
          if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
          if (strict !== null && pts.some(([x, y, i, m]) => i !== s.i && (strict || m < 5) && x > b[0] - 2 && x < b[2] + 2 && y > b[1] - 2 && y < b[3] + 2)) continue;
          boxes.push(b); ctx.fillText(s.name, bx, by); done = true; break;
        }
        if (done) break;
      }
    }
  }
  ctx.restore();
}

// 指の上に出す拡大鏡
export function renderLoupe(ctx, d, v, fx, fy, o, cx, cy, R = 58, mag = 2.6) {
  const lv = Object.create(View.prototype);
  Object.assign(lv, v);
  lv.s = v.s * mag;
  lv.fit = v.fit;
  lv.tx = cx - (fx - v.tx) * mag;
  lv.ty = cy - (fy - v.ty) * mag;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = '#060a17'; ctx.fill();
  ctx.clip();
  render(ctx, d, lv, { ...o, labels: false, band: null });
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(190,215,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R + 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
}

export function lineKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
