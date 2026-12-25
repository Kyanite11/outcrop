// Presses every control on every page and watches, frame by frame, what moves. node jump.mjs <engine> <WxH> <part>/<parts> [only]
import { createRequire } from 'node:module';
// PW is a folder outside the project with Playwright in it: npm i playwright there, then PLAYWRIGHT_BROWSERS_PATH=./browsers npx playwright install webkit.
const PW = process.env.PW; if (!PW) throw new Error('Set PW to the folder that has Playwright in it'); process.env.PLAYWRIGHT_BROWSERS_PATH = PW + '/browsers';
const pw = createRequire(PW + '/package.json')('playwright');
const [,, eng = 'chromium', size = '1440x900', part = '0/1', only] = process.argv, [W, H] = size.split('x').map(Number), [pi, pn] = part.split('/').map(Number);
const P = ['', 'portfolio', 'portfolio?v=split', 'portfolio?v=reasons', 'lists', 'lists/main', 'explore', 'explore?in=Technology', 'markets', 'screener', 'calendar', 'filings', 'compare', 'compare/NKE,LULU,DECK', 'c/NVDA', 'c/NKE', 'c/AAPL/numbers', 'c/COST/money', 'c/MSFT/value', 'c/TSLA/filings', 'c/NVDA/news', 'notes', 'notes/new', 'history', 'history?v=trades', 'learn', 'settings', 'system', 'play', 'replay'];
const pages = (only ? only.split(' ').map((x) => (x === 'home' ? '' : x)) : P).filter((_, i) => i % pn === pi);
const b = await pw[eng].launch(eng === 'chromium' ? { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
const ctx = await b.newContext({ viewport: { width: W, height: H }, ...(W < 700 ? { hasTouch: true, ...(eng === 'firefox' ? {} : { isMobile: true }) } : {}) }), p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
await p.goto((process.env.BASE || 'http://localhost:5317') + '/'); await p.waitForTimeout(2500);
await p.evaluate(async () => { document.querySelector('dialog [data-close]')?.click(); document.querySelector('dialog.welcome')?.close(); await new Promise((r) => setTimeout(r, 200)); document.querySelector('[data-show-sample]')?.click(); await new Promise((r) => setTimeout(r, 900)); });
await p.evaluate(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // The state that was painted: a task right after the frame.
  const painted = () => new Promise((r) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }));
  const nm = (e) => { const c = typeof e.className === 'string' ? e.className : e.getAttribute('class') || ''; return e.nodeName.toLowerCase() + (c ? '.' + c.trim().split(/\s+/).slice(0, 2).join('.') : '') + (/^(H1|H2|H3|BUTTON)$/.test(e.nodeName) ? `"${e.textContent.trim().slice(0, 18)}"` : ''); };
  const Q = 'main h1,main h2,main h3,main section,main .box,main .window,main .seg,main .seg button,main .btn,main button,main p,main table,main tr,main svg,main input,main dl,main li,.side section,.side h2,.side li,.top button,.top input,.nav a';
  window.__watch = async (act, ms, me) => {
    const st = document.querySelector('.stage'), vh = innerHeight, els = [...document.querySelectorAll(Q)].filter((e) => { if (e.closest('.toast,.menu,.tip,dialog')) return false; const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < vh; }).slice(0, 420);
    const get = () => els.map((e) => { if (!e.isConnected) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; });
    await painted(); const a = get(), s0 = st.scrollTop, txt = () => document.querySelector('main').innerText.length, t0 = txt(), F = [], T = [], S = []; act(); const from = performance.now();
    let n = 0; while (performance.now() - from < ms) { await painted(); F.push(get()); S.push(st.scrollTop); if (n++ % 2 === 0) T.push(txt()); }
    const z = F[F.length - 1], out = [], K = ['x', 'y', 'w', 'h'];
    let worst = null, count = 0; els.forEach((e, i) => { if (!a[i] || !z[i]) return; for (let k = 0; k < 4; k++) { const lo = Math.min(a[i][k], z[i][k]) - 1.5, hi = Math.max(a[i][k], z[i][k]) + 1.5; let dev = 0, fr = 0; F.forEach((f) => { if (!f[i]) return; const d = f[i][k] < lo ? lo - f[i][k] : f[i][k] > hi ? f[i][k] - hi : 0; if (d > 0) fr++; dev = Math.max(dev, d); }); if (dev > 0.5) { count++; if (!worst || dev > worst.dev) worst = { dev, k: K[k], e: nm(e), fr }; } } });
    if (worst) out.push(`THERE AND BACK ${worst.dev.toFixed(0)}px ${worst.k} ${worst.e} ${worst.fr} frames (${count} things)`);
    const gone = F.reduce((m, f, j) => { const c = f.filter((x, i) => !x && a[i] && z[i]).length; return Math.max(m, c); }, 0); if (gone) out.push(`BLINK ${gone} things gone for a moment`);
    const min = Math.min(...T), end = T[T.length - 1]; if (min < 0.7 * Math.min(t0, end)) out.push(`EMPTY text ${t0}>${min}>${end}`);
    const sEnd = S[S.length - 1], sMax = Math.max(...S.map((s) => Math.max(Math.min(s0, sEnd) - s, s - Math.max(s0, sEnd)))); if (sMax > 1) out.push(`SCROLL there and back ${sMax.toFixed(0)}`); if (Math.abs(sEnd - s0) > 1) out.push(`SCROLL ${s0.toFixed(0)}>${sEnd.toFixed(0)}`);
    if (me?.isConnected) { const i = els.indexOf(me); if (i >= 0 && a[i] && z[i]) { const dx = z[i][0] - a[i][0], dy = z[i][1] - a[i][1], dw = z[i][2] - a[i][2]; if (Math.abs(dx) > 1 || Math.abs(dy) > 1) out.push(`PRESSED THING moved ${dx.toFixed(0)},${dy.toFixed(0)}`); else if (Math.abs(dw) > 1) out.push(`pressed thing width ${dw.toFixed(0)}`); } }
    // Things that end up elsewhere: how far does what lies below or beside go?
    let mv = null; els.forEach((e, i) => { if (!a[i] || !z[i] || e === me) return; const d = Math.max(Math.abs(z[i][0] - a[i][0]), Math.abs(z[i][1] - a[i][1])); if (d > 1 && (!mv || d > mv.d)) mv = { d, e: nm(e) }; }); if (mv) out.push(`moved for good ${mv.d.toFixed(0)}px ${mv.e}`);
    return out;
  };
  window.__page = async (path, ms) => {
    const out = [], stage = document.querySelector('.stage'), base = path.split('?')[0]; const open = async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = '#/' + path + (location.hash === '#/' + path ? (path.includes('?') ? '&' : '?') + 'z=1' : ''); await sleep(1100); };
    await open(); const seen = new Map(), key = (e) => { const d = Object.keys(e.dataset).filter((k) => !/tip/.test(k)).join(','), seg = e.dataset.seg !== undefined; return (typeof e.className === 'string' ? e.className : '') + '|' + d + '|' + (seg ? e.dataset.seg + e.dataset.v : '') + (e.closest('.co-tabs') ? e.getAttribute('href') : '') + '|' + (e.closest('section')?.className ?? '') + '|' + (d || seg ? '' : e.textContent.trim().slice(0, 14)); };
    const list = () => [...document.querySelectorAll('main button,main [role=tab],main summary,main th button,main select,main input[type=range],main input[type=checkbox],main .co-tabs a,main .tabs-line a,main .seg a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.disabled && !e.closest('dialog'); });
    const done = new Set(); const t0 = performance.now();
    for (let guard = 0; guard < 60 && performance.now() - t0 < 60000; guard++) {
      const e = list().find((x) => { const k = key(x); return !done.has(k); }); if (!e) break; const k = key(e); done.add(k);
      const r = e.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 90) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await sleep(120); }
      const label = `${base || 'home'} [${(e.dataset.seg ? e.dataset.seg + '=' + e.dataset.v : (e.getAttribute('aria-label') || e.dataset.tip || e.textContent).trim().slice(0, 26))}]`, here = location.hash.split('?')[0];
      let acts = [() => e.click()]; if (e.type === 'range') acts = [e.min, e.max, String((+e.min + +e.max) / 2)].map((v) => () => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); if (e.nodeName === 'SELECT') acts = [...e.options].slice(0, 4).map((o) => () => { e.value = o.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
      for (const act of acts) { const o = await __watch(act, ms, e); if (location.hash.split('?')[0] !== here) { if (!/co-tabs/.test(e.parentElement?.className ?? '') ) { await open(); break; } } if (o.length) out.push(label + '  ' + o.join(' | ')); }
      const d = document.querySelector('dialog[open]'); if (d) { const o = await __watch(() => d.close(), 350); if (o.length) out.push(label + ' (closing)  ' + o.join(' | ')); } document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (location.hash.split('?')[0] !== here) await open();
    }
    // Pointing at charts must not move anything either.
    for (const c of document.querySelectorAll('main .pchart,main .bars,main .range,main .flow,main .hm svg')) { const r0 = c.getBoundingClientRect(); if (!r0.width) continue; c.scrollIntoView({ block: 'center', behavior: 'instant' }); await sleep(60); const r = c.getBoundingClientRect(); for (const f of [0.02, 0.3, 0.6, 0.97]) { const o = await __watch(() => { const t = document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2) ?? c; (c.contains(t) ? t : c).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * f, clientY: r.top + r.height / 2 })); }, 90); if (o.length) { out.push(`${base || 'home'} point at ${nm(c)} ${f}  ` + o.join(' | ')); break; } } }
    return { path, pressed: done.size, out };
  };
});
const only1 = process.env.ALL ? /./ : /THERE|BLINK|EMPTY|SCROLL|PRESSED|width/;
for (const q of pages) { try { const r = await p.evaluate(([q, ms]) => __page(q, ms), [q, +(process.env.MS || 420)]); console.log(`# ${q || 'home'} ${r.pressed} pressed`); for (const l of r.out) if (only1.test(l)) console.log('  ' + l); } catch (e) { console.log('FAIL', q, e.message.slice(0, 200)); } }
await b.close();
