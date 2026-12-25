import { resized } from "./parts";
import { addDays, closeOn, dayOf, details, find, fundLine, num, priceLine, type Detail, type Row } from "./db";
import { S, factor, holdings, splitsOf } from "./store";

type Line = { d: number[]; p: number[] };
export const lines = new Map<string, Line>();
export const files = new Map<string, Detail>();
/** Loads the price history of everything that was ever bought. */
export async function loadFolio(extra: Row[] = []) {
  const list = [...new Set([...S.trades.map((x) => find(x.t)).filter((r): r is Row => !!r), ...extra])];
  for (const [r, d] of await details(list)) { files.set(r.t, d); splitsOf.set(r.t, d.splits); const l = priceLine(d); if (l) lines.set(r.t, l); }
}
export interface Track { days: number[]; total: number[]; put: number[]; bench: (number | null)[]; parts: { r: Row; v: number[] }[] }
/** What the portfolio was worth on every day there is a price for, what was put in by then, and what the same money in an index fund would be. */
export function track(from = 0): Track {
  const any = fundLine(S.bench) ?? [...lines.values()].sort((a, b) => b.d.length - a.d.length)[0]; if (!any || !S.trades.length) return { days: [], total: [], put: [], bench: [], parts: [] };
  const trades = [...S.trades].sort((a, b) => (a.date < b.date ? -1 : 1)), first = Math.max(from, num(trades[0].date)), days = any.d.filter((d) => d >= first), b = fundLine(S.bench);
  const names = [...new Set(trades.map((x) => x.t))].map(find).filter((r): r is Row => !!r), order = holdings().map((h) => h.r.t);
  names.sort((x, y) => (order.indexOf(x.t) < 0 ? 99 : order.indexOf(x.t)) - (order.indexOf(y.t) < 0 ? 99 : order.indexOf(y.t)));
  const parts = names.map((r) => { const l = lines.get(r.t), ts = trades.filter((x) => x.t === r.t); return { r, v: days.map((d) => { let n = 0; for (const x of ts) if (num(x.date) <= d) n += (x.side === "buy" ? 1 : -1) * x.shares * factor(x.t, x.date); return n > 1e-9 && l ? n * (closeOn(l, d) ?? 0) : 0; }) }; });
  const total = days.map((_, i) => parts.reduce((a, p) => a + p.v[i], 0));
  let units = 0, k = 0, paid = 0; const put: number[] = [], bench: (number | null)[] = [];
  days.forEach((d) => { while (k < trades.length && num(trades[k].date) <= d) { const x = trades[k++], m = x.shares * x.price * (x.side === "buy" ? 1 : -1), p = b && closeOn(b, num(x.date)); paid += m; if (p) units += m / p; } put.push(paid); const p = b && closeOn(b, d); bench.push(p ? units * p : null); });
  return { days, total, put, bench, parts };
}

/** Layers from the ground up. The lowest are cold and dark, the crest catches the light. */
const RAMP = ["#17505a", "#1b686c", "#28827f", "#469e93", "#76b9a3", "#abcfae", "#dadcb0", "#f4d999", "#f9b972", "#f79758", "#ee7347"];
const mix = (a: string, b: string, t: number) => { const h = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), x = h(a), y = h(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };
export const layerColor = (i: number, n: number) => { const p = n < 2 ? 0.2 : i / (n - 1), x = p * (RAMP.length - 1), a = Math.floor(x); return mix(RAMP[a], RAMP[Math.min(RAMP.length - 1, a + 1)], x - a); };

/** A soft line through all points that never swings past them. */
export function smooth(x: number[], y: number[]) {
  const n = x.length, d = Array.from({ length: n - 1 }, (_, i) => (y[i + 1] - y[i]) / (x[i + 1] - x[i])), m = x.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let s = `M${x[0].toFixed(2)} ${y[0].toFixed(2)}`; for (let i = 0; i < n - 1; i++) { const h = (x[i + 1] - x[i]) / 3; s += `C${(x[i] + h).toFixed(2)} ${(y[i] + m[i] * h).toFixed(2)} ${(x[i + 1] - h).toFixed(2)} ${(y[i + 1] - m[i + 1] * h).toFixed(2)} ${x[i + 1].toFixed(2)} ${y[i + 1].toFixed(2)}`; } return s;
}

export interface Seen { i: number; layer: number | null }
/** The portfolio as a range of layers. Every holding is one layer, and its thickness is what it was worth. */
export class Range {
  private W = 0; private ro: ResizeObserver; private t: Track = { days: [], total: [], put: [], bench: [], parts: [] }; private xs: number[] = []; private max = 1; private at: number | null = null; private hot: number | null = null; private lit = true;
  constructor(private el: HTMLElement, private read: (s: Seen | null) => void, private h = 260) {
    el.classList.add("range"); el.tabIndex = 0;
    this.W = el.clientWidth; this.ro = resized(() => { const w = el.clientWidth; if (w && w !== this.W) { this.W = w; this.draw(); } }); this.ro.observe(el);
    const go = (e: PointerEvent) => {
      const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (!this.xs.length) return; let i = 0; for (let k = 1; k < this.xs.length; k++) if (Math.abs(this.xs[k] - x) < Math.abs(this.xs[i] - x)) i = k;
      let v = ((this.h - y) / (this.h - 22)) * this.max, l: number | null = null; for (let k = 0; k < this.t.parts.length; k++) { v -= this.t.parts[k].v[i]; if (v < 0) { l = k; break; } } this.show(i, l);
    };
    el.addEventListener("pointermove", go); el.addEventListener("pointerdown", go); el.addEventListener("pointerleave", () => this.show(null, null)); el.addEventListener("blur", () => this.show(null, null));
    el.addEventListener("keydown", (e) => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const n = this.xs.length - 1; this.show(Math.max(0, Math.min(n, (this.at ?? n) + (e.key === "ArrowRight" ? 1 : -1))), this.hot); });
    el.addEventListener("click", () => { if (this.hot != null) location.hash = `#/c/${this.t.parts[this.hot].r.t}`; });
  }
  /** Everything bought on the newest day: the layers lie flat until there's a second price. */
  private one = false;
  set(t: Track) { this.one = t.days.length === 1; const parts = t.parts.filter((p) => p.v.some((v) => v > 0)), two = <T>(l: T[]) => (this.one ? [l[0], l[0]] : l); this.t = { ...t, days: this.one ? [num(addDays(dayOf(t.days[0]), -1)), t.days[0]] : t.days, total: two(t.total), parts: parts.map((p) => ({ ...p, v: two(p.v) })) }; this.draw(); }
  /** The layers are drawn through a point every few pixels. Each point is the average of the days around it, so the edges stay calm
      and the layers still add up. The numbers you read are the exact ones of the day. */
  private curve: { x: number; y: number }[] = [];
  private draw() {
    const { days, parts, total } = this.t, W = this.W, H = this.h, n = days.length; this.curve = []; if (!W || n < 2) { this.el.innerHTML = ""; this.xs = []; return; }
    const t0 = Date.parse(dayOf(days[0])), t1 = Date.parse(dayOf(days[n - 1])); this.xs = days.map((d) => ((Date.parse(dayOf(d)) - t0) / (t1 - t0)) * W); this.max = Math.max(...total) * (this.one ? 1.6 : 1.02);
    const y = (v: number) => H - (v / this.max) * (H - 22), S = Math.min(n - 1, Math.max(2, Math.round(W / 7))), step = W / S, px = Array.from({ length: S + 1 }, (_, i) => i * step);
    // How much each day counts for each point: a tent as wide as two steps. The first and the last point are the exact days.
    const near = px.map((x, k) => { if (!k) return [[0, 1]]; if (k === S) return [[n - 1, 1]]; const l: number[][] = []; let sum = 0, i = 0; while (i < n - 1 && this.xs[i + 1] <= x - step) i++; for (; i < n && this.xs[i] < x + step; i++) { const w = 1 - Math.abs(this.xs[i] - x) / step; if (w > 0) { l.push([i, w]); sum += w; } } if (l.length) return l.map(([j, w]) => [j, w / sum]); let a = 0; while (a < n - 2 && this.xs[a + 1] < x) a++; const t = (x - this.xs[a]) / (this.xs[a + 1] - this.xs[a]); return [[a, 1 - t], [a + 1, t]]; });
    const calm = (v: number[]) => near.map((l) => l.reduce((a, [i, w]) => a + v[i] * w, 0)), low = days.map(() => 0), body: string[] = []; let defs = "", under = px.map(() => H);
    parts.forEach((p, k) => {
      p.v.forEach((v, i) => { low[i] += v; }); const ys = calm(low).map(y), c = layerColor(k, parts.length), a = Math.min(...ys), b = Math.max(...under);
      defs += `<linearGradient id="l${k}" data-g="${k}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${a.toFixed(1)}" y2="${b.toFixed(1)}"><stop offset="0" style="--c:${mix(c, "#ffffff", 0.16)}"/><stop offset=".5" style="--c:${c}"/><stop offset="1" style="--c:${mix(c, "#07191c", 0.34)}"/></linearGradient>`;
      body.push(`<path data-l="${k}" d="${smooth(px, ys)}L${W} ${H}L0 ${H}z" fill="url(#l${k})"/>`); under = ys; if (k === parts.length - 1) this.curve = px.map((x, i) => ({ x, y: ys[i] }));
    });
    // Every layer reaches the ground and lies over the one behind it, so no gap can shine through between two of them.
    this.el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><defs>${defs}</defs><g${this.lit ? ' class="rise"' : ""}>${body.reverse().join("")}</g></svg><i class="needle" hidden></i><i class="knob" hidden></i>`; this.lit = false;
  }
  show(i: number | null, l: number | null) {
    if (i === this.at && l === this.hot) return; const nd = this.el.querySelector<HTMLElement>(".needle"), kn = this.el.querySelector<HTMLElement>(".knob"); if (!nd || !kn) return;
    if (l !== this.hot) for (const g of this.el.querySelectorAll<SVGElement>("[data-g]")) g.classList.toggle("dim", l != null && +g.dataset.g! !== l);
    this.at = i; this.hot = l; nd.hidden = kn.hidden = i == null || this.one; this.el.style.cursor = l == null ? "" : "pointer"; if (i == null) { this.read(null); return; }
    const x = this.xs[i], top = this.crest(x); nd.style.transform = `translateX(${x}px)`; nd.style.top = `${top}px`; kn.style.transform = `translate(${x}px,${top}px)`; this.read({ i: this.one ? 0 : i, layer: l });
  }
  /** The height of the drawn edge, so the knob sits on it. */
  private crest(x: number) { const c = this.curve; let i = 0; while (i < c.length - 2 && c[i + 1].x < x) i++; const a = c[i], b = c[i + 1], t = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x))); return a.y + (b.y - a.y) * t; }
  point(l: number | null) { this.show(l == null ? null : this.xs.length - 1, l); }
  get parts() { return this.t.parts; }
  destroy() { this.ro.disconnect(); }
}
/** The part of every company's year that belongs to the owner of these shares. */
export function myPart() { let rev = 0, net = 0, free = 0, div = 0; for (const { r, shares } of holdings()) if (r.sh) { const k = shares / 1e6 / r.sh; rev += (r.rev ?? 0) * k * 1e6; net += (r.net ?? 0) * k * 1e6; free += (r.free ?? 0) * k * 1e6; div += (r.dv ?? 0) * k * 1e6; } return { rev, net, free, div }; }
