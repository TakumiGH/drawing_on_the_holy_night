import { loadIndex, loadMyths, loadConst, View, render, renderLoupe, starRadius, lineKey, drawStar } from './sky.js';

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const MODE_LABEL = { 12: '12星座モード', 88: '88星座モード', pick: 'えらんで描くモード', tut: 'チュートリアル' };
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
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>',
};

// ---------- 状態 ----------
const store = {
  get(id) {
    try {
      const v = JSON.parse(localStorage.getItem('oekaki:v2:' + id));
      if (v && Array.isArray(v.lines)) return { lines: v.lines, undo: Array.isArray(v.undo) ? v.undo : [], selected: null };
    } catch {}
    return { lines: [], undo: [], selected: null };
  },
  set(id, S) {
    try { localStorage.setItem('oekaki:v2:' + id, JSON.stringify({ lines: S.lines, undo: S.undo.slice(-200) })); } catch {}
  },
};
const sessions = new Map(); // id -> { lines, undo, selected }
function session(id) {
  if (!sessions.has(id)) sessions.set(id, store.get(id));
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
  if (closeSheet) closeSheet(true);
  document.querySelector('.confirm-wrap')?.remove();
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
    if (page === 'tutorial') return tutorialPage(arg);
    if (page === 'start') { if (!['12', '88'].includes(arg)) return location.replace('#/'); setMode(arg); location.replace('#/draw/' + await randomPick(arg)); return; }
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
      const m = Math.pow(rnd(), 3.2) * 4.4;
      return { x: rnd() * r.width, y: rnd() * r.height, m: 6.2 - m, p: rnd() * 6.28, f: 0.6 + rnd() * 1.4, c: rnd() };
    });
  };
  const draw = t => {
    const W = canvas.width / dpr, H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of stars) {
      const tw = 0.85 + 0.15 * Math.sin(t / 1000 * s.f + s.p);
      drawStar(ctx, s.x, s.y, s.m, s.c < 0.2 ? 1.2 : s.c > 0.8 ? -0.1 : 0.4, tw);
    }
    ctx.globalCompositeOperation = 'source-over';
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
        <p class="brand-lead">星座の空域に見える星だけを使って、お題の星座の題材を描いてみましょう。描き終えたら、よく使われる星座線と並べて見比べられます。</p>
      </header>
      <nav class="modes" aria-label="お題の選び方">
        <a class="mode mode-tut" href="#/tutorial/1">
          <span class="mode-k">${ico.star}</span>
          <span class="mode-t"><b>はじめに（チュートリアル）</b><small>星座ってなに？ 遊び方は？ しし座を描きながら覚えよう。</small></span>
        </a>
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
      <input type="search" class="search" placeholder="星座名や題材でさがす" aria-label="星座をさがす">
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
    <p class="g-more"><a href="${esc(m.wiki)}" target="_blank" rel="noopener">Wikipediaでくわしく読む ↗</a></p>
    <p class="g-src">描き終えたあと、よく使われる星座線（IAUの星座図をもとにした線。d3-celestial による一部修正あり）と見比べられます。</p>`;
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

let closeSheet = null;
if (history.state?.sheet) history.replaceState(null, '', location.href);
window.addEventListener('popstate', () => { if (closeSheet) closeSheet(true); });
function openSheet(html, title) {
  if (closeSheet) closeSheet(true);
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
  history.pushState({ sheet: 1 }, '', location.href);
  const close = fromHistory => {
    if (closeSheet !== close) return;
    closeSheet = null;
    el.classList.remove('on'); el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), 250);
    if (!fromHistory && history.state?.sheet) history.back();
  };
  closeSheet = close;
  el.querySelector('.sheet-bg').onclick = () => close();
  el.querySelector('.js-close').onclick = () => close();
  // 下へスワイプで閉じる
  let y0 = null;
  const sh = el.querySelector('.sheet'), body = el.querySelector('.sheet-body');
  sh.addEventListener('touchstart', e => { y0 = body.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 != null) { const dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; } }, { passive: true });
  sh.addEventListener('touchend', e => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0; y0 = null; sh.style.transform = '';
    if (dy > 90) close();
  });
  el.querySelector('.g-page a')?.addEventListener('click', ev => {
    ev.preventDefault();
    const href = ev.currentTarget.getAttribute('href');
    closeSheet = null; el.remove();
    location.replace(href); // シートの履歴を解説ページに置きかえる
  });
  return close;
}

// ---------- 確認ダイアログ（アプリ内） ----------
function confirmBox(msg, ok, cancel = 'やめる') {
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'confirm-wrap';
    el.innerHTML = `<div class="confirm" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p>
      <div class="confirm-b"><button class="btn js-no">${esc(cancel)}</button><button class="btn danger js-yes">${esc(ok)}</button></div></div>`;
    document.body.appendChild(el);
    const done = v => { el.remove(); res(v); };
    el.querySelector('.js-no').onclick = () => done(false);
    el.querySelector('.js-yes').onclick = () => done(true);
    el.onclick = e => { if (e.target === el) done(false); };
    el.querySelector('.js-yes').focus();
  });
}

// ---------- 描く画面 ----------
async function drawPage(id) {
  const [idx, myths, d] = await Promise.all([loadIndex(), loadMyths(), loadConst(id)]);
  const c = idx.find(x => x.id === id), m = myths[id] || {};
  const S = session(id);
  const mode = getMode();
  const labelsOn = () => localStorage.getItem('oekaki:labels') !== '0';
  window.__oekaki = S; // 動作確認用
  window.__oekakiView = () => v;
  $app.innerHTML = `
  <section class="draw">
    <header class="bar draw-bar">
      <a class="btn-ico" href="${mode === 'pick' ? '#/list/pick' : mode === 'tut' ? '#/tutorial/3' : '#/'}" aria-label="もどる">${ico.back}</a>
      <div class="topic">
        <small>${esc(MODE_LABEL[mode] || '')} ・ お題</small>
        <h1>${esc(c.ja)}</h1>
        <p class="topic-sub">${esc(m.subject || '')}を描こう</p>
      </div>
      ${mode === '12' || mode === '88' ? `<button class="btn-ico js-skip" aria-label="別のお題にする">${ico.dice}</button>` : '<span class="bar-gap"></span>'}
    </header>
    <div class="stage">
      <canvas class="sky" aria-label="${esc(c.ja)}の空域。星をタップして線でつなぎます"></canvas>
      <div class="stage-tools">
        <button class="btn-ico small js-labels ${labelsOn() ? 'on' : ''}" aria-label="星の名前" aria-pressed="${labelsOn()}">${ico.tag}</button>
        <button class="btn-ico small js-fit" aria-label="全体を表示">${ico.fit}</button>
      </div>
      <div class="stage-status"><span class="js-count"></span></div>
      <div class="compass" aria-hidden="true" style="transform: rotate(${(-d.rot * 180 / Math.PI).toFixed(1)}deg)"><span>N</span></div>
      <div class="coach" role="note">星をタップ → 次の星をタップで線がつながります。<br>黄色い輪の星から指をすべらせても引けます。2本指で拡大・移動。</div>
    </div>
    <nav class="dock" aria-label="描く操作">
      <button class="dock-b js-undo">${ico.undo}<span>1つ戻す</span></button>
      <button class="dock-b js-clear">${ico.clear}<span>全消し</span></button>
      <button class="dock-b js-hint">${ico.book}<span>ヒント</span></button>
      <button class="dock-b primary js-done">${ico.check}<span>完成</span></button>
      <div class="dock-del" hidden><span>赤い線を</span><button class="btn js-del-no">やめる</button><button class="btn danger line-del">消す</button></div>
    </nav>
  </section>`;

  const cv = $app.querySelector('.sky');
  const ctx = cv.getContext('2d');
  const $count = $app.querySelector('.js-count');
  const $undo = $app.querySelector('.js-undo'), $clear = $app.querySelector('.js-clear'), $done = $app.querySelector('.js-done');
  const $coach = $app.querySelector('.coach');
  const $del = $app.querySelector('.line-del');
  let delShown = 0;
  const $delBar = $app.querySelector('.dock-del');
  $app.querySelector('.js-del-no').onclick = () => { hiLine = null; req(); };
  if (S.lines.length || localStorage.getItem('oekaki:coached')) $coach.remove();
  else setTimeout(() => $coach.classList.add('fade'), 9000);
  const dismissCoach = () => { if ($coach.isConnected) { $coach.classList.add('fade'); setTimeout(() => $coach.remove(), 600); localStorage.setItem('oekaki:coached', '1'); } };
  let v, dpr = 1, raf = 0, anim = 0;
  let candidate = null, band = null, loupe = null, hiLine = null;

  const keys = () => new Set(S.lines.map(([a, b]) => lineKey(a, b)));
  const sync = () => {
    store.set(id, S);
    $undo.disabled = S.undo.length === 0;
    $clear.disabled = S.lines.length === 0;
    $done.disabled = S.lines.length === 0;
    $count.textContent = S.lines.length ? `線 ${S.lines.length}本` : '星をタップして描きはじめよう';
  };
  const paint = () => {
    raf = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const o = { lines: S.lines, selected: S.selected, candidate, band, hiLine, labels: labelsOn(), avoid: [[0, 0, 210, 44], [v.w - 110, 0, v.w, 60]] };
    render(ctx, d, v, o);
    if (loupe) {
      const R = 58;
      let cx = loupe[0], cy = loupe[1] - 96;
      if (cy < R + 6) cy = loupe[1] + 96;
      cx = Math.max(R + 6, Math.min(v.w - R - 6, cx));
      renderLoupe(ctx, d, v, loupe[0], loupe[1], o, cx, cy, R, loupeMag());
    }
    if (hiLine) placeDel(); else $delBar.hidden = true;
  };
  const req = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const loupeMag = () => Math.max(2.2, 3.2 / Math.sqrt(v.zoom));
  const resize = () => {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const pad = { t: 66, r: 16, b: 22, l: 16 };
    if (!v) v = new View(d, r.width, r.height, pad); else v.resize(r.width, r.height, pad);
    paint();
  };

  // --- なめらかな動き ---
  const stopAnim = () => { cancelAnimationFrame(anim); anim = 0; };
  function animateTo(target, ms = 280) {
    stopAnim();
    const from = { s: v.s, tx: v.tx, ty: v.ty }, t0 = performance.now();
    const step = t => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      v.s = from.s + (target.s - from.s) * e;
      v.tx = from.tx + (target.tx - from.tx) * e;
      v.ty = from.ty + (target.ty - from.ty) * e;
      paint();
      anim = k < 1 ? requestAnimationFrame(step) : 0;
    };
    anim = requestAnimationFrame(step);
  }
  function zoomTarget(px, py, f) {
    const ns = Math.max(v.fit * 0.9, Math.min(v.fit * 12, v.s * f)), k = ns / v.s;
    const save = { s: v.s, tx: v.tx, ty: v.ty };
    v.tx = px - (px - v.tx) * k; v.ty = py - (py - v.ty) * k; v.s = ns; v.clamp();
    const t = { s: v.s, tx: v.tx, ty: v.ty };
    Object.assign(v, save);
    return t;
  }
  function fling(vx, vy) {
    stopAnim();
    let last = performance.now();
    const step = t => {
      const dt = Math.min(40, t - last); last = t;
      const hit = v.pan(vx * dt, vy * dt);
      const f = Math.pow(0.9945, dt);
      vx *= hit ? 0.5 : f; vy *= hit ? 0.5 : f;
      paint();
      anim = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    anim = requestAnimationFrame(step);
  }

  // --- 当たり判定 ---
  const HIT = 24; // 指で選べる半径（CSS px）
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function near2(px, py, except) {
    let a = null, da = Infinity, db = Infinity;
    for (const s of d.inS) {
      if (s.i === except) continue;
      const dist = Math.hypot(v.sx(s) - px, v.sy(s) - py);
      if (dist < da) { db = da; da = dist; a = s.i; } else if (dist < db) db = dist;
    }
    return { i: da <= HIT ? a : null, d1: da, d2: db };
  }
  const nearest = (px, py, except) => near2(px, py, except).i;
  const dense = (px, py) => d.inS.reduce((n, s) => n + (Math.hypot(v.sx(s) - px, v.sy(s) - py) < 18 ? 1 : 0), 0) >= 2;
  function tapStar(star) {
    hiLine = null;
    if (S.selected == null) S.selected = star;
    else if (S.selected === star) S.selected = null;
    else { addLine(S.selected, star); S.selected = star; }
  }
  function lineDist(k, px, py) {
    const [a, b] = S.lines[k], A = d.S[a], B = d.S[b];
    const x1 = v.sx(A), y1 = v.sy(A), x2 = v.sx(B), y2 = v.sy(B);
    const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1e-9;
    const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / L2));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }
  function endGap(k, px, py) {
    const [a, b] = S.lines[k];
    return Math.min(Math.hypot(v.sx(d.S[a]) - px, v.sy(d.S[a]) - py), Math.hypot(v.sx(d.S[b]) - px, v.sy(d.S[b]) - py));
  }
  function lineAt(px, py) {
    let best = -1, bd = 9;
    S.lines.forEach(([a, b], k) => {
      const A = d.S[a], B = d.S[b];
      const x1 = v.sx(A), y1 = v.sy(A), x2 = v.sx(B), y2 = v.sy(B);
      const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      const t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / L2;
      if (t < 0.04 || t > 0.96) return;
      const dd = Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
      if (dd < bd) { bd = dd; best = k; }
    });
    return best;
  }
  function placeDel() {
    const [a, b] = hiLine, A = d.S[a], B = d.S[b];
    const mx = (v.sx(A) + v.sx(B)) / 2, my = (v.sy(A) + v.sy(B)) / 2;
    if ($delBar.hidden) delShown = performance.now();
    $delBar.hidden = false;
  }
  const buzz = () => navigator.vibrate?.(8);
  function addLine(a, b) {
    if (a === b || keys().has(lineKey(a, b))) return false;
    S.lines.push([a, b]);
    S.undo.push({ t: 'add', a, b, sel: a });
    buzz();
    dismissCoach();
    return true;
  }

  // --- ポインター操作 ---
  const ptrs = new Map();
  let g = null, lastTap = null, moves = [];
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    stopAnim();
    const p = pos(e);
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      g = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
      candidate = null; band = null; loupe = null; req();
      return;
    }
    if (ptrs.size > 2) return;
    const star = nearest(p[0], p[1]);
    const onSel = S.selected != null && Math.hypot(v.sx(d.S[S.selected]) - p[0], v.sy(d.S[S.selected]) - p[1]) <= 15;
    g = { type: 'tap', x0: p[0], y0: p[1], star, onSel, t0: performance.now() };
    moves = [[p[0], p[1], performance.now()]];
    candidate = star;
    loupe = null;
    if (dense(p[0], p[1])) {
      // ふつうの速いタップでちらつかないよう、少し置いてから拡大鏡を出す
      const gg = g;
      setTimeout(() => {
        if (g === gg && g.type === 'tap' && !g.early && !g.slide) { loupe = [g.x0, g.y0]; g.loupeT = performance.now(); req(); }
      }, 150);
    }
    req();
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
      if (g.d > 0) v.zoomAt(mx, my, dd / g.d);
      g.d = dd; g.mx = mx; g.my = my;
      req();
      return;
    }
    if (g.type === 'none') return;
    moves.push([p[0], p[1], performance.now()]);
    if (moves.length > 6) moves.shift();
    if (g.type === 'pan') { v.pan(p[0] - prev[0], p[1] - prev[1]); req(); return; }
    const moved = Math.hypot(p[0] - g.x0, p[1] - g.y0) > 10;
    // 拡大鏡を出して指を置いたあとは、すべらせて星を選ぶ（指の動きを拡大鏡の倍率で細かくする）
    if (!g.slide && Math.hypot(p[0] - g.x0, p[1] - g.y0) > 6 && performance.now() - g.t0 < 250) g.early = true;
    if (g.type === 'tap' && loupe && !g.early && (g.slide || performance.now() - g.t0 >= 250)) {
      g.slide = true;
      const k = loupeMag();
      const q = [g.x0 + (p[0] - g.x0) / k, g.y0 + (p[1] - g.y0) / k];
      if (Math.hypot(q[0] - g.x0, q[1] - g.y0) > 58 / k + 4) { g.cancel = true; candidate = null; } else g.cancel = false;
      g.q = q; loupe = q;
      if (!g.cancel) candidate = nearest(q[0], q[1]);
      req();
      return;
    }
    if (g.type === 'tap' && moved) {
      // 黄色い輪（選択中）の星から動かしたときだけ線を引く。それ以外は画面を動かす
      if (g.onSel) { g.type = 'drag'; g.star = S.selected; }
      else { g.type = 'pan'; candidate = null; loupe = null; req(); return; }
    }
    if (g.type === 'drag') {
      candidate = nearest(p[0], p[1], g.star);
      const s = d.S[g.star], t = candidate != null ? d.S[candidate] : null;
      band = [v.sx(s), v.sy(s), t ? v.sx(t) : p[0], t ? v.sy(t) : p[1]];
      loupe = dense(p[0], p[1]) ? p : null;
    } else {
      candidate = nearest(p[0], p[1]);
      if (loupe) loupe = p;
    }
    req();
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    const p = pos(e);
    ptrs.delete(e.pointerId);
    if (!g) return;
    const type = g.type;
    if (type === 'pinch') { g = ptrs.size ? { type: 'none' } : null; return; }
    if (type === 'none') { if (!ptrs.size) g = null; return; }
    const hadLoupe = loupe;
    loupe = null;
    if (e.type === 'pointercancel') { g = null; candidate = null; band = null; req(); return; }
    if (type === 'pan') {
      const a = moves[0], b = moves[moves.length - 1];
      const dt = b[2] - a[2];
      if (dt > 0 && performance.now() - b[2] < 80) fling((b[0] - a[0]) / dt, (b[1] - a[1]) / dt);
    } else if (type === 'drag') {
      const t = nearest(p[0], p[1], g.star);
      if (t != null) { addLine(g.star, t); S.selected = t; }
    } else if (type === 'tap' && g.slide) {
      // 拡大鏡で確かめて離した → その星に決める
      const star = g.cancel ? null : g.q ? nearest(g.q[0], g.q[1]) : candidate;
      if (star != null) tapStar(star);
    } else if (type === 'tap') {
      const now = performance.now();
      const held = !!hadLoupe && g.loupeT && now - g.loupeT >= 400; // 拡大鏡で候補を確かめてから離した
      const near = d.inS.map(s => [Math.hypot(v.sx(s) - p[0], v.sy(s) - p[1]), s.i]).filter(x => x[0] <= HIT).sort((x, y) => x[0] - y[0]);
      const k = lineAt(p[0], p[1]);
      const lineD = k >= 0 ? lineDist(k, p[0], p[1]) : Infinity;
      const close = near.filter(x => x[0] <= 12);
      if (k >= 0 && lineD <= 6 && (!near.length || near[0][0] > 11) && endGap(k, p[0], p[1]) > 14) {
        // 線の上をタップ → 線を選ぶ（新しい線は作らない）
        hiLine = S.lines[k]; S.selected = null;
      } else if (!near.length) {
        const dbl = lastTap && now - lastTap[2] < 320 && Math.hypot(p[0] - lastTap[0], p[1] - lastTap[1]) < 30;
        if (dbl) { animateTo(zoomTarget(p[0], p[1], 2)); lastTap = null; }
        else lastTap = [p[0], p[1], now];
        S.selected = null; hiLine = null;
      } else if (!held && v.zoom < 11.5 && !((near[0][0] <= 3 && (near.length < 2 || near[1][0] >= 9)) || (near[0][0] <= 4 && (near.length < 2 || near[1][0] >= near[0][0] * 2 + 4))) &&
                 (close.length >= 2 || (near.length >= 2 && near[1][0] - near[0][0] < 8 && near[0][0] > 6))) {
        // どの星を狙ったか分からない → 近い星どうしが十分離れて見える倍率まで拡大する
        const grp = (close.length >= 2 ? close : near.slice(0, 2)).map(x => d.S[x[1]]);
        let md = Infinity;
        for (let i = 0; i < grp.length; i++) for (let j = i + 1; j < grp.length; j++)
          md = Math.min(md, Math.hypot(v.sx(grp[i]) - v.sx(grp[j]), v.sy(grp[i]) - v.sy(grp[j])));
        const f = Math.max(1.6, Math.min(6, 26 / Math.max(md, 1)));
        const tg = zoomTarget(p[0], p[1], f);
        if (S.selected != null) {
          // 選んでいる星も画面に残るように寄せる
          const s0 = d.S[S.selected], [ax, ay] = v.px(s0.x, s0.y);
          const X = ax * tg.s + tg.tx, Y = -ay * tg.s + tg.ty, m = 30;
          const tx2 = X < m ? m - X : X > v.w - m ? v.w - m - X : 0;
          const ty2 = Y < m + 40 ? m + 40 - Y : Y > v.h - m ? v.h - m - Y : 0;
          const px2 = p[0] + tx2, py2 = p[1] + ty2;
          if (px2 > m && px2 < v.w - m && py2 > m && py2 < v.h - m) { tg.tx += tx2; tg.ty += ty2; }
        }
        animateTo(tg);
        if (!localStorage.getItem('oekaki:zoomtip')) { toast('星が近いので拡大しました。もう一度タップしてください'); localStorage.setItem('oekaki:zoomtip', '1'); }
        else toast('拡大しました', 1000);
      } else {
        tapStar(near[0][1]);
      }
    }
    g = null; candidate = null; band = null;
    sync(); req();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    stopAnim();
    const [x, y] = pos(e);
    v.zoomAt(x, y, Math.exp(-e.deltaY * 0.0015));
    req();
  }, { passive: false });

  $del.onclick = () => {
    if (!hiLine || performance.now() - delShown < 300) return;
    const k = S.lines.findIndex(([x, y]) => lineKey(x, y) === lineKey(hiLine[0], hiLine[1]));
    if (k >= 0) {
      const [a, b] = S.lines[k];
      S.lines.splice(k, 1);
      S.undo.push({ t: 'del', a, b, k });
      buzz();
    }
    hiLine = null; sync(); req();
  };
  $undo.onclick = () => {
    const a = S.undo.pop(); if (!a) return;
    hiLine = null;
    if (a.t === 'add') {
      const k = S.lines.findIndex(([x, y]) => lineKey(x, y) === lineKey(a.a, a.b));
      if (k >= 0) S.lines.splice(k, 1);
      S.selected = a.sel;
    } else if (a.t === 'del') {
      S.lines.splice(Math.min(a.k, S.lines.length), 0, [a.a, a.b]);
    } else if (a.t === 'clear') {
      S.lines = a.lines.slice();
      S.selected = null;
    }
    sync(); req();
  };
  $clear.onclick = async () => {
    if (!S.lines.length) return;
    if (!await confirmBox(`線を${S.lines.length}本とも消しますか？（「1つ戻す」で元にもどせます）`, '全部消す')) return;
    S.undo.push({ t: 'clear', lines: S.lines.slice() });
    S.lines = []; S.selected = null; hiLine = null;
    sync(); req();
  };
  $app.querySelector('.js-hint').onclick = () => {
    const note = d.rot ? '<p class="g-rot">この星座は画面に大きく収まるよう回して表示しています。左下の N の印が北の向きです。</p>' : '';
    openSheet(note + guideHTML(c, m, d) + `<p class="g-page"><a href="#/guide/${id}">解説ページで読む →</a></p>`, `${c.ja}のヒント`);
  };
  $done.onclick = () => { if (S.lines.length) location.hash = '#/compare/' + id; };
  $app.querySelector('.js-fit').onclick = () => animateTo(v.home());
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
  cleanup = () => { ro.disconnect(); cancelAnimationFrame(raf); stopAnim(); };
}

// ---------- チュートリアル ----------
const TUT = [
  {
    id: 'Ori', lines: true,
    k: '星座とは？',
    h: '星をつないで、ものに見立てる',
    body: `<p>夜空の星は、ばらばらに散らばっているだけです。それでも人は大昔から、明るい星どうしを心の中で結んで、動物や英雄や道具の姿を思いえがいてきました。これが<b>星座</b>のはじまりです。</p>
      <p>メソポタミアや古代ギリシャで生まれた星座が受けつがれ、いまの星座のもとになっています。</p>`,
    cap: 'オリオン座。3つ並んだ星をベルトに見立てた、狩人の姿です。',
  },
  {
    id: 'Ori', bounds: true,
    k: 'IAUが決めた88星座',
    h: '決まっているのは「区画」だけ',
    body: `<p>星座の数や名前は、国や時代によってばらばらでした。そこで<b>国際天文学連合（IAU）</b>は1922年に星座を88個に決め、1928年には空を88の区画に切り分ける境界線を定めました（1930年に発表）。いま天文学で「〇〇座」といえば、この区画のことです。</p>
      <p>ところが、IAUが決めたのは<b>区画の境界線だけ</b>。どの星をどう結ぶかは決められていません。本やアプリによって星座線が少しずつちがうのはそのためです。</p>`,
    cap: '点線で囲まれた区画がオリオン座。中の星をどう結ぶかは自由です。',
  },
  {
    id: 'Leo', play: true,
    k: '遊び方',
    h: 'しし座でライオンを描いてみよう',
    body: `<p>ここに「しし座」の区画と、その中に見える星（6等星まで）があります。好きな星を結んで、<b>ライオン</b>を描いてみましょう。</p>
      <ul class="tut-how">
        <li><b>星をタップ</b>して、次の星をタップすると線がつながります。</li>
        <li>線をタップすると消せます。「1つ戻す」「全消し」もあります。</li>
        <li>2本指で拡大・移動。迷ったら「ヒント」で形や神話を読めます。</li>
        <li>描けたら「完成」。よく使われる星座線と並べて見比べられます。</li>
      </ul>`,
    cap: 'しし座の区画。まだ線は引かれていません。',
  },
];

async function tutorialPage(arg) {
  const n = Math.max(1, Math.min(TUT.length, parseInt(arg, 10) || 1));
  if (String(n) !== arg) return location.replace('#/tutorial/' + n);
  const T = TUT[n - 1];
  const [idx, d] = await Promise.all([loadIndex(), loadConst(T.id)]);
  const c = idx.find(x => x.id === T.id);
  const last = n === TUT.length;
  $app.innerHTML = `
  <section class="tut">
    <header class="bar">
      <a class="btn-ico" href="${n > 1 ? '#/tutorial/' + (n - 1) : '#/'}" aria-label="もどる">${ico.back}</a>
      <h1>はじめに <small>${n} / ${TUT.length}</small></h1>
      <a class="btn-ico tut-close" href="#/" aria-label="ホームへ">${ico.close}</a>
    </header>
    <figure class="tut-fig">
      <canvas aria-label="${esc(c.ja)}の空域"></canvas>
      <figcaption>${esc(T.cap)}</figcaption>
    </figure>
    <article class="tut-card">
      <p class="tut-k">${esc(T.k)}</p>
      <h2>${esc(T.h)}</h2>
      ${T.body}
    </article>
    <nav class="tut-nav">
      <div class="tut-dots" aria-hidden="true">${TUT.map((_, i) => `<i class="${i + 1 === n ? 'on' : ''}"></i>`).join('')}</div>
      ${last ? '<button class="btn primary js-go">しし座を描いてみる</button>' : `<a class="btn primary" href="#/tutorial/${n + 1}">次へ</a>`}
    </nav>
  </section>`;
  const cv = $app.querySelector('.tut-fig canvas');
  const paint = () => {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = new View(d, r.width, r.height, { t: 14, r: 14, b: 14, l: 14 });
    render(ctx, d, v, { lines: T.lines ? d.lines : [], lineColor: 'rgba(255,196,110,0.95)', starScale: 1 });
    if (T.bounds) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,196,110,0.9)'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]);
      ctx.shadowColor = 'rgba(255,196,110,0.6)'; ctx.shadowBlur = 8;
      for (const ring of d.bounds) {
        ctx.beginPath();
        ring.forEach(([x, y], i) => { const [px, py] = v.P(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
    }
  };
  const $go = $app.querySelector('.js-go');
  if ($go) $go.onclick = () => { setMode('tut'); location.hash = '#/draw/' + T.id; };
  const ro = new ResizeObserver(() => requestAnimationFrame(paint));
  ro.observe(cv);
  cleanup = () => ro.disconnect();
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
  $app.innerHTML = `
  <section class="compare">
    <header class="bar">
      <a class="btn-ico" href="#/draw/${id}" aria-label="描く画面へもどる">${ico.back}</a>
      <h1>${esc(c.ja)}を見比べる</h1>
      <span class="bar-gap"></span>
    </header>
    <div class="seg" role="tablist">
      <button role="tab" class="on" data-v="side" aria-selected="true">並べる</button>
      <button role="tab" data-v="over" aria-selected="false">重ねる</button>
    </div>
    <div class="cmp">
      <figure class="pane"><canvas class="c-mine"></canvas><figcaption><i class="sw mine"></i>あなたの絵</figcaption></figure>
      <figure class="pane"><canvas class="c-iau"></canvas><figcaption><i class="sw iau"></i>よく使われる星座線</figcaption></figure>
      <figure class="pane over" hidden><canvas class="c-over"></canvas><figcaption><span><i class="sw mine"></i>あなたの絵</span><span><i class="sw iau"></i>よく使われる星座線</span></figcaption></figure>
    </div>
    <p class="stats">あなた <b>${S.lines.length}</b>本 ・ よく使われる線 <b>${d.lines.length}</b>本 ・ 同じ線 <b>${common}</b>本</p>
    <p class="cmp-note">星座線の引き方は一通りではありません。${esc(m.subject || '')}らしく見えるのはどちら？<br><small>よく使われる星座線：IAUの星座図をもとにした線（d3-celestial、一部修正あり）</small></p>
    <div class="cmp-actions">
      <a class="btn" href="#/draw/${id}">描きなおす</a>
      ${mode === 'pick' ? '<a class="btn primary" href="#/list/pick">ほかの星座へ</a>' : mode === 'tut' ? '<a class="btn primary" href="#/">モードを選んで遊ぶ</a>' : `<button class="btn primary js-next">次のお題へ</button>`}
    </div>
  </section>`;
  const $cmp = $app.querySelector('.cmp');
  const panes = [
    [$app.querySelector('.c-mine'), { lines: S.lines }],
    [$app.querySelector('.c-iau'), { lines: d.lines, lineColor: 'rgba(255,196,110,0.95)', showExt: true }],
    [$app.querySelector('.c-over'), { lines2: d.lines, line2Color: 'rgba(255,196,110,0.8)', line2Width: 4, lines: S.lines, lineWidth: 2, showExt: true }],
  ];
  const layout = () => {
    // 2枚が1画面に収まるよう、星座の形に合わせて横並びか縦並びかを決める
    const r = $cmp.getBoundingClientRect();
    const [x0, y0, x1, y1] = new View(d, 100, 100).box;
    const asp = (x1 - x0) / (y1 - y0);
    const side = Math.min((r.width - 10) / 2 / asp, r.height - 34) * asp; // 横並びのときの図の幅
    const stack = Math.min(r.width / asp, (r.height - 10) / 2 - 34) * asp;
    $cmp.classList.toggle('stack', stack > side * 1.15);
  };
  const paint = () => {
    layout();
    for (const [cv, o] of panes) {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const dpr = Math.min(3, devicePixelRatio || 1);
      cv.width = r.width * dpr; cv.height = r.height * dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
      const v = new View(d, r.width, r.height, { t: 10, r: 10, b: 10, l: 10 });
      render(ctx, d, v, { ...o, starScale: Math.min(1, 0.5 + v.fit / 40) });
    }
  };
  $app.querySelector('.seg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $app.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    const over = b.dataset.v === 'over';
    $app.querySelectorAll('.pane').forEach(p => (p.hidden = p.classList.contains('over') ? !over : over));
    $cmp.classList.toggle('is-over', over);
    paint();
  });
  const $next = $app.querySelector('.js-next');
  if ($next) $next.onclick = async () => (location.hash = '#/draw/' + await randomPick(mode, id));
  const ro = new ResizeObserver(() => requestAnimationFrame(paint));
  ro.observe($cmp);
  cleanup = () => ro.disconnect();
}

route();
