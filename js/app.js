import { loadIndex, loadMyths, loadConst, View, render, starRadius, lineKey } from './sky.js';

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const MODE_LABEL = { 12: '12星座モード', 88: '88星座モード', pick: 'えらんで描くモード' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12h-2" transform="translate(0 -5)"/></svg>',
  clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h9M5 17h11"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>',
};

// ---------- 状態 ----------
const store = {
  get(id) { try { return JSON.parse(localStorage.getItem('oekaki:v1:' + id)) || []; } catch { return []; } },
  set(id, lines) { try { localStorage.setItem('oekaki:v1:' + id, JSON.stringify(lines)); } catch {} },
};
const sessions = new Map(); // id -> { lines, undo, selected }
function session(id) {
  if (!sessions.has(id)) sessions.set(id, { lines: store.get(id), undo: [], selected: null });
  return sessions.get(id);
}
const getMode = () => sessionStorage.getItem('oekaki:mode') || 'pick';
const setMode = m => sessionStorage.setItem('oekaki:mode', m);

let toastTimer;
function toast(msg, ms = 2200) {
  $toast.textContent = msg;
  $toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('on'), ms);
}

async function randomPick(mode, avoid) {
  const idx = await loadIndex();
  const pool = idx.filter(c => (mode === '12' ? c.zod : true) && c.id !== avoid);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

// ---------- ルーター ----------
let cleanup = null;
async function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const h = location.hash.replace(/^#\/?/, '');
  const [page, arg] = h.split('/');
  document.body.dataset.page = page || 'home';
  window.scrollTo(0, 0);
  try {
    if (!page) return home();
    if (page === 'list') return listPage(arg || 'pick');
    if (page === 'draw') return drawPage(arg);
    if (page === 'guide') return guidePage(arg);
    if (page === 'compare') return comparePage(arg);
    if (page === 'start') { setMode(arg); location.replace('#/draw/' + await randomPick(arg)); return; }
  } catch (e) {
    console.error(e);
  }
  location.replace('#/');
}
window.addEventListener('hashchange', route);

// ---------- ホーム ----------
function starfield(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  let stars = [], raf;
  const size = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = r.width * dpr; canvas.height = r.height * dpr;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    stars = Array.from({ length: Math.round(r.width * r.height / 900) }, () => {
      const m = Math.pow(rnd(), 2.6) * 6;
      return { x: rnd() * r.width, y: rnd() * r.height, m: 6.2 - m, p: rnd() * 6.28, f: 0.6 + rnd() * 1.4, c: rnd() };
    });
  };
  const draw = t => {
    const W = canvas.width / dpr, H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      const tw = 0.82 + 0.18 * Math.sin(t / 1000 * s.f + s.p);
      const r = starRadius(s.m) * 0.8;
      const col = s.c < 0.2 ? '255,214,170' : s.c > 0.8 ? '190,210,255' : '245,247,255';
      const a = Math.min(1, 0.35 + (6.2 - s.m) * 0.16) * tw;
      ctx.fillStyle = `rgba(${col},${a})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.7, 0, 6.29); ctx.fill();
      if (s.m < 2.2) {
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 4);
        g.addColorStop(0, `rgba(${col},${0.35 * tw})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, r * 4, 0, 6.29); ctx.fill();
      }
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(draw);
  };
  size(); raf = requestAnimationFrame(draw);
  addEventListener('resize', size);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); };
}

async function home() {
  $app.innerHTML = `
  <section class="home">
    <canvas class="home-sky" aria-hidden="true"></canvas>
    <div class="home-in">
      <header class="brand">
        <p class="brand-sub">星をつないで、星座を描く</p>
        <h1>おえかきの夜</h1>
        <p class="brand-lead">星座の空域に見える星だけを使って、お題の星座の題材を描いてみましょう。描き終えたら、IAU推奨星座線と並べて見比べられます。</p>
      </header>
      <nav class="modes" aria-label="お題の選び方">
        <a class="mode" href="#/start/12">
          <span class="mode-k">12</span>
          <span class="mode-t"><b>12星座モード</b><small>おひつじ座〜うお座の黄道12星座からランダムに出題。初めての人に。</small></span>
        </a>
        <a class="mode" href="#/start/88">
          <span class="mode-k">88</span>
          <span class="mode-t"><b>88星座モード</b><small>全88星座からランダムに出題。けんびきょう座のような難題も。</small></span>
        </a>
        <a class="mode" href="#/list/pick">
          <span class="mode-k">${ico.book}</span>
          <span class="mode-t"><b>えらんで描くモード</b><small>好きな星座を選んで、じっくり描く。解説もここから読めます。</small></span>
        </a>
      </nav>
      <p class="home-foot">シングルモード 試作版 ・ 星のデータ：d3-celestial（XHIP、IAU境界）</p>
    </div>
  </section>`;
  cleanup = starfield($app.querySelector('.home-sky'));
}

// ---------- 星座の一覧 ----------
const kataToHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
async function listPage(mode) {
  setMode('pick');
  const [idx, myths] = await Promise.all([loadIndex(), loadMyths()]);
  const rows = idx.map(c => ({ ...c, m: myths[c.id] || {} }))
    .sort((a, b) => (a.m.kana || a.ja).localeCompare(b.m.kana || b.ja, 'ja'));
  $app.innerHTML = `
  <section class="page list">
    <header class="bar">
      <a class="btn-ico" href="#/" aria-label="ホームへ">${ico.back}</a>
      <h1>星座をえらぶ</h1>
      <span class="bar-gap"></span>
    </header>
    <div class="list-tools">
      <input type="search" class="search" placeholder="星座名・題材でさがす（例：はくちょう、狩人）" aria-label="星座をさがす">
      <div class="chips" role="group" aria-label="しぼりこみ">
        <button class="chip on" data-f="all">すべて 88</button>
        <button class="chip" data-f="zod">黄道12星座</button>
        <button class="chip" data-f="n">北の空</button>
        <button class="chip" data-f="s">南の空</button>
      </div>
    </div>
    <ul class="clist"></ul>
  </section>`;
  const $list = $app.querySelector('.clist');
  const $q = $app.querySelector('.search');
  let filt = 'all';
  const paint = () => {
    const q = kataToHira($q.value.trim());
    const out = rows.filter(c => {
      if (filt === 'zod' && !c.zod) return false;
      if (filt === 'n' && c.de < 0) return false;
      if (filt === 's' && c.de >= 0) return false;
      if (!q) return true;
      return [c.ja, c.m.kana, c.m.subject, c.la].some(t => t && kataToHira(t).toLowerCase().includes(q.toLowerCase()));
    });
    $list.innerHTML = out.map(c => `
      <li class="crow">
        <a class="crow-main" href="#/draw/${c.id}">
          <span class="crow-n">${esc(c.ja)}</span>
          <span class="crow-s">${esc(c.m.subject || '')} ・ 星 ${c.n}個 ・ ${esc(c.m.season || '')}</span>
        </a>
        <a class="crow-g" href="#/guide/${c.id}" aria-label="${esc(c.ja)}の解説">解説</a>
      </li>`).join('') || '<li class="empty">見つかりませんでした</li>';
  };
  $q.addEventListener('input', paint);
  $app.querySelector('.chips').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    filt = b.dataset.f;
    $app.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
    paint();
  });
  paint();
}

// ---------- 解説（ページとシートで共用） ----------
function guideHTML(c, m, d) {
  const bright = d ? d.inS.filter(s => s.name && /[^\x00-\x7f]/.test(s.name)).slice(0, 4) : [];
  return `
    <p class="g-subject"><span>題材</span>${esc(m.subject)}</p>
    <h3>描くときのヒント</h3>
    <p>${esc(m.shape)}</p>
    <h3>神話・由来</h3>
    <p>${esc(m.story)}</p>
    <dl class="g-facts">
      <div><dt>見やすい季節</dt><dd>${esc(m.season)}</dd></div>
      ${d ? `<div><dt>空域の中の星（6等星まで）</dt><dd>${d.nIn}個</dd></div>` : ''}
      ${bright.length ? `<div><dt>おもな明るい星</dt><dd>${bright.map(s => esc(s.name)).join('、')}</dd></div>` : ''}
      <div><dt>学名</dt><dd>${esc(c.la)}</dd></div>
    </dl>
    <p class="g-more"><a href="${esc(m.wiki)}" target="_blank" rel="noopener">Wikipediaでくわしく読む ↗</a></p>`;
}

async function guidePage(id) {
  const [idx, myths, d] = await Promise.all([loadIndex(), loadMyths(), loadConst(id)]);
  const c = idx.find(x => x.id === id), m = myths[id];
  const hasDrawing = session(id).lines.length > 0;
  $app.innerHTML = `
  <article class="page guide">
    <header class="bar">
      <button class="btn-ico js-back" aria-label="もどる">${ico.back}</button>
      <h1>${esc(c.ja)}</h1>
      <span class="bar-gap"></span>
    </header>
    <div class="g-map"><canvas aria-label="${esc(c.ja)}の空域と星"></canvas></div>
    <div class="g-body">${guideHTML(c, m, d)}</div>
    <div class="g-cta"><a class="btn primary" href="#/draw/${id}">${hasDrawing ? '描きかけの続きを描く' : 'この星座を描く'}</a></div>
  </article>`;
  $app.querySelector('.js-back').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/list/pick'));
  const cv = $app.querySelector('.g-map canvas');
  const paint = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const v = new View(d, r.width, r.height, { t: 14, r: 14, b: 14, l: 14 });
    render(ctx, d, v, { labels: true, starScale: 0.9 });
  };
  paint();
  addEventListener('resize', paint);
  cleanup = () => removeEventListener('resize', paint);
}

function openSheet(html, title) {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `
    <div class="sheet-bg"></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-grip"></div>
      <header class="sheet-h"><h2>${esc(title)}</h2><button class="btn-ico js-close" aria-label="とじる">${ico.close}</button></header>
      <div class="sheet-body">${html}</div>
    </section>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); };
  el.querySelector('.sheet-bg').onclick = close;
  el.querySelector('.js-close').onclick = close;
  return close;
}

// ---------- 描く画面 ----------
async function drawPage(id) {
  const [idx, myths, d] = await Promise.all([loadIndex(), loadMyths(), loadConst(id)]);
  const c = idx.find(x => x.id === id), m = myths[id] || {};
  const S = session(id);
  const mode = getMode();
  const labelsOn = () => localStorage.getItem('oekaki:labels') !== '0';
  $app.innerHTML = `
  <section class="draw">
    <header class="bar draw-bar">
      <a class="btn-ico" href="${mode === 'pick' ? '#/list/pick' : '#/'}" aria-label="もどる">${ico.back}</a>
      <div class="topic">
        <small>${esc(MODE_LABEL[mode] || '')} ・ お題</small>
        <h1>${esc(c.ja)}<span class="topic-sub">${esc(m.subject || '')}を描こう</span></h1>
      </div>
      ${mode !== 'pick' ? `<button class="btn-ico js-skip" aria-label="別のお題にする">${ico.dice}</button>` : '<span class="bar-gap"></span>'}
    </header>
    <div class="stage">
      <canvas class="sky" aria-label="${esc(c.ja)}の空域。星をタップして線でつなぎます"></canvas>
      <div class="stage-tools">
        <button class="btn-ico small js-labels ${labelsOn() ? 'on' : ''}" aria-label="星の名前" aria-pressed="${labelsOn()}">${ico.tag}</button>
        <button class="btn-ico small js-fit" aria-label="全体を表示">${ico.fit}</button>
      </div>
      <div class="stage-status"><span class="js-count"></span></div>
      <div class="coach" role="note">星をタップして、次の星をタップすると線がつながります。<br>2本指で拡大・移動できます。</div>
    </div>
    <nav class="dock" aria-label="描く操作">
      <button class="dock-b js-undo">${ico.undo}<span>1つ戻す</span></button>
      <button class="dock-b js-clear">${ico.clear}<span>全消し</span></button>
      <button class="dock-b js-hint">${ico.book}<span>ヒント</span></button>
      <button class="dock-b primary js-done">${ico.check}<span>完成</span></button>
    </nav>
  </section>`;

  const cv = $app.querySelector('.sky');
  const ctx = cv.getContext('2d');
  const $count = $app.querySelector('.js-count');
  const $undo = $app.querySelector('.js-undo'), $clear = $app.querySelector('.js-clear'), $done = $app.querySelector('.js-done');
  const $coach = $app.querySelector('.coach');
  if (S.lines.length || localStorage.getItem('oekaki:coached')) $coach.remove();
  else setTimeout(() => $coach.classList.add('fade'), 7000);
  let v, dpr = 1, raf = 0;
  let candidate = null, band = null;

  const keys = () => new Set(S.lines.map(([a, b]) => lineKey(a, b)));
  const sync = () => {
    store.set(id, S.lines);
    $undo.disabled = S.undo.length === 0;
    $clear.disabled = S.lines.length === 0;
    $done.disabled = S.lines.length === 0;
    $count.textContent = S.lines.length ? `線 ${S.lines.length}本` : '星をタップして描きはじめよう';
  };
  const paint = () => {
    raf = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render(ctx, d, v, { lines: S.lines, selected: S.selected, candidate, band, labels: labelsOn() });
  };
  const req = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const resize = () => {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const pad = { t: 46, r: 18, b: 40, l: 18 };
    if (!v) v = new View(d, r.width, r.height, pad); else v.resize(r.width, r.height, pad);
    paint();
  };

  // --- 操作 ---
  const HIT = 26; // 指で選べる半径（CSS px）
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function nearest(px, py, except) {
    let best = null, bd = Infinity;
    for (const s of d.inS) {
      if (s.i === except) continue;
      const dx = v.X(s.x) - px, dy = v.Y(s.y) - py;
      // 明るい星ほど少しだけ選ばれやすくする
      const dist = Math.hypot(dx, dy) - Math.max(0, 2.5 - s.mag) * 1.5;
      if (dist < bd) { bd = dist; best = s.i; }
    }
    const hit = Math.max(HIT, 12 * Math.sqrt(v.zoom));
    return bd <= hit ? best : null;
  }
  function lineAt(px, py) {
    let best = -1, bd = 12;
    S.lines.forEach(([a, b], k) => {
      const A = d.S[a], B = d.S[b];
      const x1 = v.X(A.x), y1 = v.Y(A.y), x2 = v.X(B.x), y2 = v.Y(B.y);
      const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / L2;
      if (t < 0.12 || t > 0.88) return;
      const dd = Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
      if (dd < bd) { bd = dd; best = k; }
    });
    return best;
  }
  const buzz = () => navigator.vibrate?.(8);
  function addLine(a, b) {
    if (a === b) return false;
    if (keys().has(lineKey(a, b))) return false;
    S.lines.push([a, b]);
    S.undo.push({ t: 'add', a, b, sel: a });
    buzz();
    if ($coach.isConnected) { $coach.remove(); localStorage.setItem('oekaki:coached', '1'); }
    return true;
  }
  function select(i) { S.selected = i; }

  const ptrs = new Map();
  let g = null; // ジェスチャー
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    const p = pos(e);
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      g = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
      candidate = null; band = null; req();
      return;
    }
    if (ptrs.size > 2) return;
    const star = nearest(p[0], p[1]);
    g = { type: 'tap', x0: p[0], y0: p[1], star, moved: false };
    candidate = star; req();
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !g) return;
    const p = pos(e);
    const prev = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, p);
    if (g.type === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      v.pan(mx - g.mx, my - g.my);
      v.zoomAt(mx, my, dd / g.d);
      g.d = dd; g.mx = mx; g.my = my;
      req();
      return;
    }
    if (g.type === 'pan') { v.pan(p[0] - prev[0], p[1] - prev[1]); req(); return; }
    if (g.type === 'tap' || g.type === 'drag') {
      const moved = Math.hypot(p[0] - g.x0, p[1] - g.y0) > 12;
      if (g.type === 'tap' && moved) {
        if (g.star != null) g.type = 'drag';
        else { g.type = 'pan'; candidate = null; req(); return; }
      }
      if (g.type === 'drag') {
        candidate = nearest(p[0], p[1], g.star);
        const s = d.S[g.star];
        const t = candidate != null ? d.S[candidate] : null;
        band = [v.X(s.x), v.Y(s.y), t ? v.X(t.x) : p[0], t ? v.Y(t.y) : p[1]];
        req();
      } else {
        // 指の位置に合わせて候補の星を更新（離した位置で決まる）
        candidate = nearest(p[0], p[1]);
        g.star = candidate;
        req();
      }
    }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    const p = pos(e);
    ptrs.delete(e.pointerId);
    if (!g) return;
    if (g.type === 'pinch') { if (ptrs.size === 0) g = null; else g = { type: 'none' }; return; }
    if (e.type === 'pointercancel') { g = null; candidate = null; band = null; req(); return; }
    if (g.type === 'drag') {
      const t = nearest(p[0], p[1], g.star);
      if (t != null) { addLine(g.star, t); select(t); }
      else select(g.star);
    } else if (g.type === 'tap') {
      const star = nearest(p[0], p[1]);
      if (star != null) {
        if (S.selected == null) select(star);
        else if (S.selected === star) select(null);
        else { const ok = addLine(S.selected, star); select(star); if (!ok) buzz(); }
      } else {
        const k = lineAt(p[0], p[1]);
        if (k >= 0) {
          const [a, b] = S.lines[k];
          S.lines.splice(k, 1);
          S.undo.push({ t: 'del', a, b, k });
          toast('線を1本消しました（「1つ戻す」で元にもどせます）');
          buzz();
        } else select(null);
      }
    }
    g = null; candidate = null; band = null;
    sync(); req();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const [x, y] = pos(e);
    v.zoomAt(x, y, Math.exp(-e.deltaY * 0.0015));
    req();
  }, { passive: false });

  $undo.onclick = () => {
    const a = S.undo.pop(); if (!a) return;
    if (a.t === 'add') {
      const k = S.lines.findIndex(([x, y]) => lineKey(x, y) === lineKey(a.a, a.b));
      if (k >= 0) S.lines.splice(k, 1);
      S.selected = a.sel;
    } else if (a.t === 'del') {
      S.lines.splice(a.k, 0, [a.a, a.b]);
    } else if (a.t === 'clear') {
      S.lines = a.lines.slice();
      S.selected = null;
    }
    sync(); req();
  };
  $clear.onclick = () => {
    if (!S.lines.length) return;
    S.undo.push({ t: 'clear', lines: S.lines.slice() });
    S.lines = []; S.selected = null;
    toast('全部消しました（「1つ戻す」で元にもどせます）');
    sync(); req();
  };
  $app.querySelector('.js-hint').onclick = () => {
    const close = openSheet(guideHTML(c, m, d) + `<p class="g-page"><a href="#/guide/${id}">解説ページで読む →</a></p>`, `${c.ja}のヒント`);
    document.querySelector('.g-page a').addEventListener('click', () => close());
  };
  $done.onclick = () => { if (S.lines.length) location.hash = '#/compare/' + id; };
  $app.querySelector('.js-fit').onclick = () => { v.reset(); req(); };
  const $lab = $app.querySelector('.js-labels');
  $lab.onclick = () => {
    const on = !labelsOn();
    localStorage.setItem('oekaki:labels', on ? '1' : '0');
    $lab.classList.toggle('on', on); $lab.setAttribute('aria-pressed', on);
    req();
  };
  const $skip = $app.querySelector('.js-skip');
  if ($skip) $skip.onclick = async () => location.replace('#/draw/' + await randomPick(mode, id));

  const ro = new ResizeObserver(resize);
  ro.observe(cv);
  sync();
  cleanup = () => { ro.disconnect(); cancelAnimationFrame(raf); };
}

// ---------- 見比べ ----------
async function comparePage(id) {
  const [idx, myths, d] = await Promise.all([loadIndex(), loadMyths(), loadConst(id)]);
  const c = idx.find(x => x.id === id), m = myths[id] || {};
  const S = session(id);
  if (!S.lines.length) { location.replace('#/draw/' + id); return; }
  const mode = getMode();
  const mine = new Set(S.lines.map(([a, b]) => lineKey(a, b)));
  const common = d.lines.filter(([a, b]) => mine.has(lineKey(a, b))).length;
  const asp = (d.bbox[2] - d.bbox[0]) / (d.bbox[3] - d.bbox[1]);
  const wide = asp > 1.25;
  const paneAsp = wide ? Math.min(2, Math.max(1.25, asp)) : Math.min(1.1, Math.max(0.62, asp));
  $app.innerHTML = `
  <section class="page compare">
    <header class="bar">
      <a class="btn-ico" href="#/draw/${id}" aria-label="描く画面へもどる">${ico.back}</a>
      <h1>${esc(c.ja)}を見比べる</h1>
      <span class="bar-gap"></span>
    </header>
    <div class="seg" role="tablist">
      <button role="tab" class="on" data-v="side" aria-selected="true">並べる</button>
      <button role="tab" data-v="over" aria-selected="false">重ねる</button>
    </div>
    <div class="cmp ${wide ? 'stack' : 'row'}" style="--asp:${paneAsp.toFixed(3)}">
      <figure class="pane"><canvas class="c-mine"></canvas><figcaption><i class="sw mine"></i>あなたの絵</figcaption></figure>
      <figure class="pane"><canvas class="c-iau"></canvas><figcaption><i class="sw iau"></i>IAU推奨星座線</figcaption></figure>
      <figure class="pane over" hidden><canvas class="c-over"></canvas><figcaption><span><i class="sw mine"></i>あなたの絵</span><span><i class="sw iau"></i>IAU推奨星座線</span></figcaption></figure>
    </div>
    <dl class="stats">
      <div><dt>あなたの線</dt><dd>${S.lines.length}本</dd></div>
      <div><dt>IAU推奨星座線</dt><dd>${d.lines.length}本</dd></div>
      <div><dt>同じ星どうしを結んだ線</dt><dd>${common}本</dd></div>
    </dl>
    <p class="cmp-note">星座線の引き方は一通りではありません。IAU推奨星座線も描き方のひとつです。${esc(m.subject || '')}らしさが伝わるのはどちらでしょう？</p>
    <div class="cmp-actions">
      <a class="btn" href="#/draw/${id}">描きなおす</a>
      ${mode === 'pick' ? '<a class="btn primary" href="#/list/pick">ほかの星座へ</a>' : `<button class="btn primary js-next">次のお題へ</button>`}
    </div>
  </section>`;
  const panes = [
    [$app.querySelector('.c-mine'), { lines: S.lines }],
    [$app.querySelector('.c-iau'), { lines: d.lines, lineColor: 'rgba(255,196,110,0.95)', showExt: true }],
    [$app.querySelector('.c-over'), { lines2: d.lines, line2Color: 'rgba(255,196,110,0.8)', line2Width: 4, lines: S.lines, lineWidth: 2, showExt: true }],
  ];
  const paint = () => {
    for (const [cv, o] of panes) {
      const r = cv.getBoundingClientRect();
      if (!r.width) continue;
      const dpr = Math.min(3, devicePixelRatio || 1);
      cv.width = r.width * dpr; cv.height = r.height * dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      const v = new View(d, r.width, r.height, { t: 10, r: 10, b: 10, l: 10 });
      render(ctx, d, v, { ...o, starScale: Math.min(1, 0.45 + v.fit / 40) });
    }
  };
  $app.querySelector('.seg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $app.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    const over = b.dataset.v === 'over';
    $app.querySelectorAll('.pane').forEach(p => (p.hidden = p.classList.contains('over') ? !over : over));
    $app.querySelector('.cmp').classList.toggle('is-over', over);
    paint();
  });
  const $next = $app.querySelector('.js-next');
  if ($next) $next.onclick = async () => (location.hash = '#/draw/' + await randomPick(mode, id));
  requestAnimationFrame(paint);
  addEventListener('resize', paint);
  cleanup = () => removeEventListener('resize', paint);
}

route();
