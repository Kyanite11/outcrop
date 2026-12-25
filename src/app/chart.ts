import { addDays, dayOf, num } from "./db";
import { smooth } from "./folio";
import { chg, dMonth, dShort, dYear, usd } from "./fmt";
import { $, dir, resized } from "./parts";

export interface Line { d: number[]; p: number[] }
export interface Flag { day: number; text: string; kind: "report" | "buy" | "sell"; }
export const RANGES: [string, string, number][] = [["1w", "1W", 7], ["1m", "1M", 31], ["3m", "3M", 92], ["6m", "6M", 183], ["ytd", "YTD", -1], ["1y", "1Y", 366], ["3y", "3Y", 1200]];
export const cut = (l: Line, r: string): Line => {
  const last = l.d[l.d.length - 1]; if (!last) return l;
  const n = RANGES.find((x) => x[0] === r)![2], from = n < 0 ? num(`${Math.floor(last / 1e4) - 1}-12-27`) : num(addDays(dayOf(last), -n));
  let i = l.d.findIndex((x) => x >= from); if (i < 0) i = 0; if (l.d.length - i < 2) i = Math.max(0, l.d.length - 2);
  // A year has a point for every day and three years one for every week, so a line is equally fine all the way.
  const d = l.d.slice(i), p = l.p.slice(i); if (r !== "3y") return { d, p };
  const wk = (x: number) => Math.floor((Date.parse(dayOf(x)) / 864e5 + 3) / 7), keep = d.map((x, j) => j === d.length - 1 || wk(x) !== wk(d[j + 1])); return { d: d.filter((_, j) => keep[j]), p: p.filter((_, j) => keep[j]) };
};
const T = (d: number) => Date.parse(dayOf(d));

/** Prices over time. One line, or several that all start at zero. The cursor reads them and the page shows the numbers. */
/** Profit for one share, day by day. With it the chart can show if the price moved or the profit did. */
export type Bands = (number | null)[];
const LAYER = (k: number, n: number) => { const P = [[21, 112, 108], [47, 160, 148], [140, 201, 178], [240, 217, 168], [250, 172, 104], [232, 104, 52]], t = (k / Math.max(1, n - 2)) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)); return `rgb(${P[i].map((v, j) => Math.round(v + (P[i + 1][j] - v) * Math.min(1, t - i))).join(" ")})`; };
export class PriceChart {
  private W = 0; private ro: ResizeObserver; private at: number | null = null; private xs: number[] = [];
  private lines: { l: Line; name: string; color: string }[] = []; private flags: Flag[] = []; private percent = false; private level: number | null = null; private xa: number[] = []; private bands: Bands | null = null; /** Years of profit in one layer. */ unit = 0; /** Hears how thick a layer is each time the chart is drawn. */ told?: (unit: number) => void;
  constructor(private el: HTMLElement, private read?: (i: number | null, day: number | null) => void, private h = 280, private money = (v: number) => usd(v)) {
    el.classList.add("pchart"); el.tabIndex = 0; el.setAttribute("role", "img");
    this.W = el.clientWidth; this.ro = resized(() => { const w = el.clientWidth; if (w && w !== this.W) { this.W = w; this.draw(); } }); this.ro.observe(el);
    const go = (e: PointerEvent) => { const r = el.getBoundingClientRect(), x = e.clientX - r.left; let b = 0; for (let i = 1; i < this.xs.length; i++) if (Math.abs(this.xs[i] - x) < Math.abs(this.xs[b] - x)) b = i; this.show(b); };
    el.addEventListener("pointermove", go); el.addEventListener("pointerdown", go); el.addEventListener("pointerleave", () => this.show(null)); el.addEventListener("blur", () => this.show(null));
    el.addEventListener("keydown", (e) => { const n = this.xs.length; if (!/^(Arrow(Left|Right)|Home|End)$/.test(e.key) || !n) return; e.preventDefault(); const a = this.at ?? n - 1; this.show(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : Math.max(0, Math.min(n - 1, a + (e.key === "ArrowRight" ? 1 : -1)))); });
  }
  set(lines: PriceChart["lines"], o: { flags?: Flag[]; percent?: boolean; level?: number | null; bands?: Bands | null } = {}) { this.lines = lines.filter((x) => x.l.d.length > 1); this.flags = o.flags ?? []; this.percent = !!o.percent; this.level = o.level ?? null; this.bands = o.bands ?? null; this.el.classList.toggle("banded", !!this.bands); this.at = null; this.draw(); }
  private y = (_: number) => 0;
  private vals(k: number) { const { l } = this.lines[k]; return this.percent ? l.p.map((v) => v / l.p[0] - 1) : l.p; }
  private draw() {
    const W = this.W, H = this.h; if (!W) return;
    if (!this.lines.length) { this.el.innerHTML = `<p class="nochart">The SEC’s price files have no line for this one.</p>`; this.xs = []; return; }
    const main = this.lines[0].l, t0 = T(main.d[0]), t1 = T(main.d[main.d.length - 1]), all = this.lines.flatMap((_, k) => this.vals(k));
    let lo = Math.min(...all, ...(this.level != null && !this.percent ? [this.level] : [])), hi = Math.max(...all, ...(this.level != null && !this.percent ? [this.level] : [])); const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.08; lo -= pad; hi += pad; if (this.bands && !this.percent) lo = 0;
    const R = 58, B = 24, w = W - R, h = H - B, X = (t: number) => ((t - t0) / (t1 - t0 || 1)) * (w - 2) + 1, Y = (this.y = (v: number) => ((hi - v) / (hi - lo)) * (h - 8) + 4);
    this.xa = this.xs = main.d.map((d) => X(T(d)));
    const raw = (hi - lo) / 4, e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => x >= raw)!; let grid = "";
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) grid += `<line x1="0" x2="${w}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${W}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${this.percent ? chg(Math.abs(v) < 1e-9 ? 0 : v, step < 0.01 ? 1 : 0).replace("+0%", "0%") : this.money(v).replace(/\.00$/, "")}</text>`;
    const span = (t1 - t0) / 864e5, ticks: string[] = [], n = Math.max(2, Math.min(7, Math.floor(w / 110)));
    for (let i = 0; i < n; i++) { const t = t0 + ((t1 - t0) * (i + 0.5)) / n, iso = new Date(t).toISOString().slice(0, 10); ticks.push(`<text x="${X(t).toFixed(0)}" y="${H - 4}" text-anchor="middle">${span > 200 ? dMonth(iso) : dShort(iso)}</text>`); }
    // Days without a new price in the files are skipped, so the line goes straight from one known close to the next.
    const path = (k: number) => { const v = this.vals(k), d = this.lines[k].l.d; return v.map((y, i) => (i && i < v.length - 1 && y === v[i - 1] ? "" : `${i ? "L" : "M"}${X(T(d[i])).toFixed(1)} ${Y(y).toFixed(1)}`)).join(""); };
// The hill under the price is made of layers, and every layer is the same number of years of profit.
    let layers = ""; this.unit = 0; const eps = this.bands; if (eps && !this.percent) {
      const xs = this.xs, runs: [number, number][] = []; eps.forEach((v, i) => { if (v == null) return; const r = runs[runs.length - 1]; if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); });
      const top = Math.max(...eps.map((v, i) => (v ? main.p[i] / v : 0))), u = (this.unit = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((x) => top / x <= 9) ?? 1000), id = `c${Math.round(Math.random() * 1e6)}`, N = Math.ceil(top / u) + 1;
      // Profit changes with each report. The layers are joined up between the middles of those stretches.
      layers = runs.filter((r) => r[1] > r[0]).map(([p, q], n) => { const knots: [number, number][] = []; for (let i = p; i <= q; ) { let j = i; while (j < q && eps[j + 1] === eps[i]) j++; knots.push([(xs[i] + xs[j]) / 2, eps[i]!]); i = j + 1; } knots[0] = [xs[p], knots[0][1]]; knots[knots.length - 1] = [xs[q], knots[knots.length - 1][1]]; if (knots.length === 1 || knots[0][0] === knots[knots.length - 1][0]) knots.splice(0, 9, [xs[p], eps[p]!], [xs[q], eps[q]!]);
        const at = (x: number) => { let i = 0; while (i < knots.length - 2 && knots[i + 1][0] < x) i++; const [x0, v0] = knots[i], [x1, v1] = knots[i + 1], t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0 || 1))); return v0 + (v1 - v0) * (t * t * (3 - 2 * t)); }, S = Math.max(2, Math.round((xs[q] - xs[p]) / 9)), pts = Array.from({ length: S + 1 }, (_, i) => { const x = xs[p] + ((xs[q] - xs[p]) * i) / S; return [x, at(x)] as const; });
        const hill = `M${xs[p]} ${h}${main.p.slice(p, q + 1).map((v, i) => (i && i < q - p && v === main.p[p + i - 1] ? "" : `L${xs[p + i].toFixed(1)} ${Y(v).toFixed(1)}`)).join("")}L${xs[q]} ${h}z`, tops = Array.from({ length: N }, (_, k) => smooth(pts.map((v) => v[0]), pts.map(([, e]) => Y(e * u * (k + 1)))));
        return `<clipPath id="${id}${n}"><path d="${hill}"/></clipPath><g class="bands" clip-path="url(#${id}${n})">${tops.map((t, k) => `<path fill="${LAYER(k, N)}" d="${t}L${xs[q]} ${h}L${xs[p]} ${h}z"/>`).reverse().join("")}</g><g class="bands far" clip-path="inset(0)">${tops.map((t) => `<path class="rim" d="${t}"/>`).join("")}</g>`; }).join(""); }
    const id = `g${Math.round(Math.random() * 1e6)}`, first = path(0), base = this.percent ? Y(0) : Y(main.p[0]);
    const flags = this.flags.filter((f) => T(f.day) >= t0 && T(f.day) <= t1).map((f) => { let i = 0; while (i < main.d.length - 1 && main.d[i] < f.day) i++; const x = this.xs[i], y = Y(this.vals(0)[i]); return f.kind === "report" ? `<g class="flag report" data-tip="${f.text}"><line x1="${x}" x2="${x}" y1="${y}" y2="${h}"/><rect x="${x - 7}" y="${h - 14}" width="14" height="14" rx="4"/><text x="${x}" y="${h - 3.6}" text-anchor="middle">R</text></g>` : `<circle class="flag ${f.kind}" data-tip="${f.text}" cx="${x}" cy="${y}" r="5.5"/>`; }).join("");
    this.el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${this.lines[0].color}" stop-opacity=".22"/><stop offset="1" stop-color="${this.lines[0].color}" stop-opacity="0"/></linearGradient></defs><g class="grid">${grid}${ticks.join("")}</g>${this.lines.length === 1 ? `<path d="${first}L${this.xs[this.xs.length - 1]} ${h}L${this.xs[0]} ${h}z" fill="url(#${id})"/>` : ""}${layers}<line class="base" x1="0" x2="${w}" y1="${base}" y2="${base}"/>${this.level != null && !this.percent ? `<line class="level" x1="0" x2="${w}" y1="${Y(this.level)}" y2="${Y(this.level)}"/>` : ""}${this.lines.map((_, k) => `<path class="ln" d="${path(k)}" style="stroke:${this.lines[k].color}"/>`).reverse().join("")}${flags}<g class="cur" hidden><line y1="0" y2="${h}"/></g></svg>${this.lines.map((x) => `<i class="pt" style="background:${x.color}" hidden></i>`).join("")}<div class="bubble" hidden></div>`; this.told?.(this.unit);
  }
  private show(i: number | null) {
    if (!this.lines.length || i === this.at) return; this.at = i; const cur = this.el.querySelector<SVGGElement>(".cur"), b = $(".bubble", this.el), pts = this.el.querySelectorAll<HTMLElement>(".pt"); if (!cur) return;
    if (i == null) { cur.setAttribute("hidden", ""); b.hidden = true; pts.forEach((p) => (p.hidden = true)); this.read?.(null, null); return; }
    const x = this.xa[i], day = this.lines[0].l.d[i]; cur.removeAttribute("hidden"); const ln = cur.querySelector("line")!; ln.setAttribute("x1", String(x)); ln.setAttribute("x2", String(x));
    let html = `<small>${dYear(dayOf(day))}</small>`;
    this.lines.forEach((L, k) => { let j = i; if (k) { j = L.l.d.findIndex((d) => d >= day); if (j < 0) j = L.l.d.length - 1; } const v = this.vals(k)[j]; pts[k].hidden = false; pts[k].style.transform = `translate(${x}px,${this.y(v)}px)`; html += this.lines.length > 1 ? `<span><i style="background:${L.color}"></i>${L.name}<b class="${dir(v)}">${chg(v)}</b></span>` : `<b>${this.percent ? chg(v) : this.money(v)}</b>`; });
    b.innerHTML = html; b.hidden = false; const w = b.offsetWidth; b.style.transform = `translate(${Math.max(0, Math.min(this.W - w, x - w / 2))}px,0)`;
    this.read?.(i, day);
  }
  destroy() { this.ro.disconnect(); }
}

// ---- Bars for what a company reported
export interface Bars { names: string[]; sets: { name: string; color: string; v: (number | null)[] }[]; show: (v: number) => string; kind?: "bars" | "stack" | "line"; h?: number; note?: string }
/** Bars, stacked bars or lines over periods. Every one can be pointed at. Bars are cut into tiles of one round amount, so they can be counted without an axis. */
export function bars(el: HTMLElement, o: Bars): () => void {
  const n = o.names.length, H = o.h ?? 150, B = 20; let W = 0, gut = 0;
  el.classList.add("bars"); el.tabIndex = 0;
  const sum = (i: number, up: boolean) => o.sets.reduce((a, s) => { const v = s.v[i] ?? 0; return a + (up ? Math.max(0, v) : Math.min(0, v)); }, 0);
  const all = o.kind === "stack" ? o.names.flatMap((_, i) => [sum(i, true), sum(i, false)]) : o.sets.flatMap((s) => s.v.map((v) => v ?? 0)), hi = Math.max(0, ...all) || 1, lo = Math.min(0, ...all), Y = (v: number) => ((hi - v) / (hi - lo || 1)) * (H - B - 6) + 4;
  const draw = () => {
    const line = o.kind === "line"; gut = line ? 50 : 0; const step = (W - gut) / n, k = o.kind === "bars" || !o.kind ? o.sets.length : 1, bw = Math.min(38, (step * 0.68) / k); let g = "";
    if (o.kind === "line") for (const s of o.sets) { let d = "", pen = false; s.v.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${(step * (i + 0.5)).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }); g += `<path class="ln" d="${d}" style="stroke:${s.color}"/>`; }
    else for (let i = 0; i < n; i++) { let a = 0, b = 0; o.sets.forEach((s, j) => { const v = s.v[i]; if (v == null || v === 0) return; const x = step * (i + 0.5) - (bw * k + (k - 1) * 2) / 2 + (k > 1 ? j * (bw + 2) : 0); let y0 = 0, y1 = v; if (o.kind === "stack") { if (v > 0) { y0 = a; y1 = a += v; } else { y0 = b; y1 = b += v; } } const top = Math.min(Y(y0), Y(y1)), h = Math.max(1.5, Math.abs(Y(y0) - Y(y1)) - (o.kind === "stack" ? 1.5 : 0)); g += `<rect data-i="${i}" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3.5, bw / 3)}" style="fill:${s.color}"${v < 0 ? ' class="neg"' : ""}/>`; }); }
    const raw = (hi - lo) / 5, e = 10 ** Math.floor(Math.log10(raw)), tile = [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => x >= raw)!; let cuts = "";
    if (o.kind !== "line" && o.kind !== "stack") for (let v = Math.ceil(lo / tile) * tile; v < hi; v += tile) if (Math.abs(v) > tile / 2) cuts += `M0 ${Y(v).toFixed(1)}H${W}`;
    const every = Math.ceil(n / Math.max(1, Math.floor(W / 52)));
    el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><line class="zero" x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}"/>${g}<path class="cuts" d="${cuts}"/>${line ? ends(step) : ""}<g class="grid">${o.names.map((t, i) => ((n - 1 - i) % every ? "" : `<text x="${step * (i + 0.5)}" y="${H - 4}" text-anchor="middle">${t}</text>`)).join("")}</g></svg>${cuts ? `<p class="tile-is">One tile is ${o.show(tile).replace(/\.0+(?=[A-Z]|$)/, "")}</p>` : ""}<div class="bubble" hidden></div>`;
  };
  /** The newest value of every line, written where the line ends. */
  const ends = (step: number) => {
    const l = o.sets.flatMap((s) => { let i = s.v.length - 1; while (i >= 0 && s.v[i] == null) i--; return i < 0 ? [] : [{ x: step * (i + 0.5), y: Y(s.v[i]!), at: Y(s.v[i]!), t: o.show(s.v[i]!), c: s.color }]; }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < l.length; i++) l[i].at = Math.max(l[i].at, l[i - 1].at + 15);
    for (let i = l.length - 1, max = H - B - 2; i >= 0; i--) { l[i].at = Math.min(l[i].at, max); max = l[i].at - 15; }
    return l.map((x) => `<circle cx="${x.x.toFixed(1)}" cy="${x.y.toFixed(1)}" r="3.5" style="fill:${x.c}"/><text class="end" x="${W - gut + 4}" y="${(x.at + 4).toFixed(1)}">${x.t}</text>`).join("");
  };
  let at = -1;
  const show = (i: number) => {
    if (i === at) return; at = i; const b = el.querySelector<HTMLElement>(".bubble"); if (!b) return; el.classList.toggle("reading", i >= 0); el.querySelectorAll("rect.on").forEach((r) => r.classList.remove("on"));
    if (i < 0) { b.hidden = true; return; } el.querySelectorAll(`rect[data-i="${i}"]`).forEach((r) => r.classList.add("on"));
    b.innerHTML = `<small>${o.names[i]}</small>${o.sets.map((s) => (o.sets.length > 1 ? `<span><i style="background:${s.color}"></i>${s.name}<b>${s.v[i] == null ? "–" : o.show(s.v[i]!)}</b></span>` : `<b>${s.v[i] == null ? "Not reported" : o.show(s.v[i]!)}</b>`)).join("")}`;
    b.hidden = false; const w = b.offsetWidth; b.style.transform = `translate(${Math.max(0, Math.min(W - w, ((W - gut) / n) * (i + 0.5) - w / 2))}px,0)`;
  };
  const fit = () => { const w = el.clientWidth; if (w && w !== W) { W = w; at = -1; draw(); } }, ro = resized(fit); fit(); ro.observe(el);
  const go = (e: PointerEvent) => show(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - el.getBoundingClientRect().left) / (W - gut)) * n))));
  el.addEventListener("pointermove", go); el.addEventListener("pointerdown", go); el.addEventListener("pointerleave", () => show(-1)); el.addEventListener("blur", () => show(-1));
  el.addEventListener("keydown", (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); show(Math.max(0, Math.min(n - 1, (at < 0 ? n : at) + (e.key === "ArrowRight" ? 1 : -1)))); } });
  return () => ro.disconnect();
}
