import type { Row } from "./db";
import { $ } from "./parts";
import { esc } from "./fmt";
import { Painter, type Told } from "./painter";
import type { Msg } from "./painter.worker";

/** Every company as one dot. All of them are drawn in a single WebGL call, and they travel to a new place when the question changes. */
export interface Dot { r: Row; x: number; y: number; s: number; c: [number, number, number]; a: number }

/** What draws the dots: a thread of its own, or the page itself where a browser can’t do that. */
interface Brush { size: Painter["size"]; move: Painter["move"]; end: () => void }
let hand: Worker | null = null, ids = 0; const ears = new Map<number, (w: Told) => void>();
function brush(cv: HTMLCanvasElement, tell: (w: Told) => void): Brush {
  if (!("transferControlToOffscreen" in cv) || typeof Worker === "undefined") return new Painter(cv, tell);
  if (!hand) { hand = new Worker(new URL("./painter.worker.ts", import.meta.url), { type: "module" }); hand.onmessage = (e: MessageEvent<{ id: number; what: Told }>) => ears.get(e.data.id)?.(e.data.what); }
  const id = ++ids, say = (m: Msg, t: Transferable[] = []) => hand!.postMessage(m, t), off = cv.transferControlToOffscreen(); ears.set(id, tell); say({ id, cv: off }, [off]);
  return { size: (w, h, k) => say({ id, size: [w, h, k] }), move: (data, t0, dur) => say({ id, data, t0, dur }), end: () => { ears.delete(id); say({ id, end: true }); } };
}

export class Field {
  private cv: HTMLCanvasElement | null = null; private brush: Brush | null = null; private flat = false;
  private dots: Dot[] = []; private data = new Float32Array(0); private t0 = 0; private dead = false; private tm = 0; private on: Row | null = null; private io: IntersectionObserver; private seen = true;
  W = 0; H = 0; private tags: HTMLElement; private ring: HTMLElement; readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  constructor(private el: HTMLElement, private o: { layout: () => void; hover?: (d: Dot | null) => void; pick?: (r: Row, d: Dot) => void; /** A click where there is no dot. */ blank?: (x: number, y: number) => void; tags?: number; /** A second line for the largest dots. */ note?: (r: Row) => string }) {
    el.classList.add("field"); el.innerHTML = `<div class="field-tags" aria-hidden="true"></div><i class="field-ring" hidden></i>`; this.tags = $(".field-tags", el); this.ring = $(".field-ring", el);
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || (w === this.W && h === this.H)) return; this.W = w; this.H = h; this.size(); this.snap = !!this.dots.length; o.layout(); this.snap = false; }); ro.observe(el);
    this.io = new IntersectionObserver((e) => { this.seen = e[0].isIntersecting; if (this.seen) this.wake(); else this.sleep(); }); this.io.observe(el);
    const vis = () => { if (document.hidden) this.sleep(); else this.wake(); }; document.addEventListener("visibilitychange", vis);
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); this.show(this.near(e.clientX - b.left, e.clientY - b.top)); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") this.show(null); }); el.addEventListener("click", (e) => { if ((e.target as Element).closest("a,button,input")) return; const b = el.getBoundingClientRect(), d = this.near(e.clientX - b.left, e.clientY - b.top); if (d) o.pick?.(d.r, d); else o.blank?.(e.clientX - b.left, e.clientY - b.top); });
    el.addEventListener("keydown", (e) => { if (e.target !== el) return; const lit = this.dots.filter((d) => d.a > 0.5); if (/^Arrow/.test(e.key) && lit.length) { e.preventDefault(); const i = lit.findIndex((d) => d.r === this.on); this.show(lit[(i + (/Right|Down/.test(e.key) ? 1 : lit.length - 1)) % lit.length] ?? lit[0]); } if (e.key === "Enter" && this.on) o.pick?.(this.on, this.at(this.on)!); });
    /* A finger on the card takes the focus away before the tap has landed. */ el.addEventListener("blur", () => { if (!matchMedia("(hover: none)").matches) this.show(null); }); this.off = () => { ro.disconnect(); this.io.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }
  private off = () => {};
  /** A canvas and its graphics context exist only while the picture can be seen. */
  private wake() {
    if (this.cv || this.dead || document.hidden || !this.seen || !this.W) return; const cv = (this.cv = document.createElement("canvas")); this.el.prepend(cv); if (this.flat) { this.plain(); return; }
    this.brush = brush(cv, (w) => { if (this.cv !== cv) return; if (w === "ready") return; this.sleep(); if (w === "none") { this.flat = true; this.wake(); } else setTimeout(() => this.wake(), 400); }); this.size(); this.send();
  }
  private sleep() { this.brush?.end(); this.brush = null; this.cv?.remove(); this.cv = null; }
  private send() { if (this.brush) this.brush.move(this.data, performance.timeOrigin + this.t0, this.still ? 0 : this.dur); else if (this.flat && this.cv) this.plain(); }
  /** Without WebGL the dots are drawn once, where they belong. */
  private plain() { const v = this.cv!, k = Math.min(2, devicePixelRatio || 1), c = v.getContext("2d"); if (!c) return; v.width = Math.round(this.W * k); v.height = Math.round(this.H * k); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, this.W, this.H); for (const d of this.dots) { c.fillStyle = `rgba(${d.c.map((v) => Math.round(v * 255)).join(",")},${d.a})`; c.beginPath(); c.arc(d.x, d.y, d.s, 0, 7); c.fill(); } }
  private size() { this.brush?.size(this.W, this.H, Math.min(2, devicePixelRatio || 1)); }
  private now() { return this.still || !this.dur ? 1 : Math.min(1, (performance.now() - this.t0) / this.dur); }
  private ease(k: number) { k = Math.max(0, Math.min(1, k)); return k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2; }
  /** Sends every dot to a new place. The same company is always the same dot. */
  set(list: Dot[], ms = this.snap ? 0 : 1100) {
    const was = new Map<Row, number[]>(), t = this.now(), D = this.data; this.dots.forEach((d, i) => { const o = i * 17, k = this.ease((t - D[o + 16] * 0.34) / 0.66), v: number[] = []; for (let j = 0; j < 4; j++) v.push(D[o + j] + (D[o + 4 + j] - D[o + j]) * k); for (let j = 8; j < 12; j++) v.push(D[o + j] + (D[o + 4 + j] - D[o + j]) * k); was.set(d.r, v); });
    // A dot that isn’t part of the new picture fades out instead of vanishing.
    if (ms && !this.still) { const now = new Set(list.map((d) => d.r)); list = [...this.dots.filter((d) => d.a > 0 && !now.has(d.r)).map((d) => ({ ...d, a: 0 })), ...list]; }
    this.dots = list; const n = list.length, F = (this.data = new Float32Array(n * 17)), cx = this.W / 2, cy = this.H / 2;
    list.forEach((d, i) => { const o = i * 17, p = was.get(d.r); if (p) { F.set(p.slice(0, 4), o); F.set(p.slice(4), o + 8); } else { const a = i * 2.399, q = Math.sqrt(i / n) * this.W * 0.75; F.set([cx + Math.cos(a) * q, cy + Math.sin(a) * q, d.s * 0.4, 0], o); F.set([...d.c, 0], o + 8); } F.set([d.x, d.y, d.s, 0], o + 4); F.set([...d.c, d.a], o + 12); F[o + 16] = Math.min(1, Math.hypot(d.x - cx, d.y - cy) / (this.W * 0.6)); });
    this.dur = ms; this.t0 = performance.now(); this.show(null, true); this.tags.classList.add("off"); clearTimeout(this.tm); this.tm = window.setTimeout(() => this.label(), ms && !this.still ? ms * 0.86 : 0); if (this.cv) this.send(); else this.wake();
  }
  private dur = 1100; private snap = false; /** How many of the largest dots get a ticker. */ most = 0;
  /** Tickers on the dots that have room for one, once they have arrived. The largest also say how far they moved. */
  private label() {
    const l = this.dots.filter((d) => d.a > 0.5 && d.s >= 11).sort((a, b) => b.s - a.s).slice(0, this.most || (this.o.tags ?? 90));
    // Where two would cross, the larger company keeps its name.
    const kept: number[][] = []; let out = "";
    for (const d of l) { const t = d.r.t.replace("-", "."), fs = Math.min(24, d.s * 0.6, (d.s * 1.62) / (t.length * 0.66)); if (fs < 7.5) continue; const more = d.s > 32 ? this.o.note?.(d.r) : "", w = t.length * fs * 0.33, h = fs * (more ? 1.1 : 0.6); if (kept.some((k) => Math.abs(k[0] - d.x) < k[2] + w && Math.abs(k[1] - d.y) < k[3] + h)) continue; kept.push([d.x, d.y, w, h]); out += `<span style="left:${d.x.toFixed(1)}px;top:${d.y.toFixed(1)}px"><b style="font-size:${fs.toFixed(1)}px">${esc(t)}</b>${more ? `<small>${more}</small>` : ""}</span>`; }
    this.tags.innerHTML = out; this.tags.classList.remove("off");
  }
  private near(x: number, y: number): Dot | null { let best: Dot | null = null, m = 1e9; for (const d of this.dots) { if (d.a < 0.5) continue; const q = Math.hypot(d.x - x, d.y - y) - d.s; if (q < m && q < 9) { m = q; best = d; if (q < -d.s * 0.5 && d.s > 9) break; } } return best; }
  show(d: Dot | null, force = false) { if (d?.r === this.on && !force) return; if (!d && !this.on && !force) return; this.on = d?.r ?? null; this.el.dataset.hover = d?.r.t ?? ""; this.ring.hidden = !d; this.el.style.cursor = d ? "pointer" : ""; if (d) { this.ring.style.transform = `translate(${d.x}px,${d.y}px)`; this.ring.style.setProperty("--s", `${Math.max(5, d.s + 3)}px`); } this.o.hover?.(d); }
  at(r: Row) { return this.dots.find((d) => d.r === r) ?? null; }
  destroy() { this.dead = true; clearTimeout(this.tm); this.off(); this.sleep(); }
}

// ---- Circles laid against each other, the largest in the middle
interface C { x: number; y: number; r: number }
interface N { c: C; next: N; prev: N }
/** Packs circles tightly, as in Wang and others, “Visualization of large hierarchical data by circle packing” (2006). */
export function pack(rs: number[]): { at: C[]; R: number } {
  const cs: C[] = rs.map((r) => ({ x: 0, y: 0, r })), n = cs.length; if (!n) return { at: cs, R: 0 };
  const place = (b: C, a: C, c: C) => { const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (d2) { const a2 = (a.r + c.r) ** 2, b2 = (b.r + c.r) ** 2; if (a2 > b2) { const x = (d2 + b2 - a2) / (2 * d2), y = Math.sqrt(Math.max(0, b2 / d2 - x * x)); c.x = b.x - x * dx - y * dy; c.y = b.y - x * dy + y * dx; } else { const x = (d2 + a2 - b2) / (2 * d2), y = Math.sqrt(Math.max(0, a2 / d2 - x * x)); c.x = a.x + x * dx - y * dy; c.y = a.y + x * dy + y * dx; } } else { c.x = a.x + c.r; c.y = a.y; } };
  const hit = (a: C, b: C) => { const dr = a.r + b.r - 1e-6; return dr > 0 && dr * dr > (b.x - a.x) ** 2 + (b.y - a.y) ** 2; }, score = (q: N) => { const a = q.c, b = q.next.c, ab = a.r + b.r, x = (a.x * b.r + b.x * a.r) / ab, y = (a.y * b.r + b.y * a.r) / ab; return x * x + y * y; }, node = (c: C) => { const q = { c } as N; q.next = q.prev = q; return q; };
  if (n > 1) { cs[0].x = -cs[1].r; cs[1].x = cs[0].r; }
  if (n > 2) {
    place(cs[1], cs[0], cs[2]); let a = node(cs[0]), b = node(cs[1]), c = node(cs[2]); a.next = c.prev = b; b.next = a.prev = c; c.next = b.prev = a;
    pack: for (let i = 3; i < n; i++) { place(a.c, b.c, cs[i]); c = node(cs[i]); let j = b.next, k = a.prev, sj = b.c.r, sk = a.c.r; do { if (sj <= sk) { if (hit(j.c, c.c)) { b = j; a.next = b; b.prev = a; i--; continue pack; } sj += j.c.r; j = j.next; } else { if (hit(k.c, c.c)) { a = k; a.next = b; b.prev = a; i--; continue pack; } sk += k.c.r; k = k.prev; } } while (j !== k.next);
      c.prev = a; c.next = b; a.next = b.prev = b = c; let aa = score(a), q: N = c; while ((q = q.next) !== b) { const ca = score(q); if (ca < aa) { a = q; aa = ca; } } b = a.next; }
  }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of cs) { x0 = Math.min(x0, c.x - c.r); x1 = Math.max(x1, c.x + c.r); y0 = Math.min(y0, c.y - c.r); y1 = Math.max(y1, c.y + c.r); } const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; let R = 0; for (const c of cs) { c.x -= mx; c.y -= my; R = Math.max(R, Math.hypot(c.x, c.y) + c.r); } return { at: cs, R };
}
/** The same packing, settled into layers: what rose floats to the top and what fell sinks. `rs` goes from large to small, `vs` says how far each one moved. */
export function settle(rs: number[], vs: number[]): { at: C[]; R: number } {
  const { at, R } = pack(rs), n = at.length; if (n < 3) return { at, R };
  // Turning or mirroring the whole circle costs nothing, so the large ones get as close to their layer as that allows.
  const by = vs.map((_, i) => i).sort((a, b) => vs[b] - vs[a]), t = new Float32Array(n); by.forEach((i, k) => { t[i] = 1 - (2 * k) / (n - 1); });
  let best = -1e99, co = 1, si = 0, fl = 1; for (let a = 0; a < 72; a++) for (const f of [1, -1]) { const c = Math.cos((a * Math.PI) / 36), s = Math.sin((a * Math.PI) / 36); let q = 0; for (let i = 0; i < Math.min(n, 14); i++) q -= rs[i] * rs[i] * t[i] * (at[i].x * f * s + at[i].y * c); if (q > best) { best = q; co = c; si = s; fl = f; } }
  for (const c of at) { const x = c.x * fl; c.x = x * co - c.y * si; c.y = x * si + c.y * co; }
  // Dots of about the same size swap places until their order fits.
  for (let a = 0; a < n; ) { let b = a + 1; while (b < n && rs[a] / rs[b] < 1.34) b++; const spots = at.slice(a, b).map((c) => [c.x, c.y]).sort((p, q) => p[1] - q[1]), who = Array.from({ length: b - a }, (_, i) => a + i).sort((p, q) => vs[q] - vs[p]); who.forEach((i, k) => { [at[i].x, at[i].y] = spots[k]; }); a = b; }
  // A few small pushes, so nothing overlaps after the swaps.
  let few = 0; const lim = R * 0.12; while (few < n && rs[few] > lim) few++; const cell = lim * 2, push = (a: C, b: C) => { const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r, q = dx * dx + dy * dy; if (q >= m * m) return; const l = Math.sqrt(q) || 0.01, o = (m - l) / l, w = (b.r * b.r) / (a.r * a.r + b.r * b.r); a.x -= dx * o * w; a.y -= dy * o * w; b.x += dx * o * (1 - w); b.y += dy * o * (1 - w); };
  for (let go = 0; go < 18; go++) {
    const g = new Map<number, C[]>(); for (let i = few; i < n; i++) { const c = at[i], k = Math.floor(c.x / cell) * 4096 + Math.floor(c.y / cell), l = g.get(k); if (l) l.push(c); else g.set(k, [c]); }
    for (const [k, l] of g) for (const d of [0, 1, 4095, 4096, 4097]) { const m = g.get(k + d); if (m) for (let i = 0; i < l.length; i++) for (let j = d ? 0 : i + 1; j < m.length; j++) push(l[i], m[j]); }
    for (let i = 0; i < few; i++) for (let j = i + 1; j < n; j++) push(at[i], at[j]);
    for (const c of at) { const l = Math.hypot(c.x, c.y), m = R - c.r; if (l > m) { c.x *= m / l; c.y *= m / l; } }
  }
  return { at, R };
}
