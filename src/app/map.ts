import { sectors, type Row } from "./db";
import { chg, esc, mil } from "./fmt";
import { val } from "./metrics";
import { dir, LOGOS, logoUrl, resized } from "./parts";

interface Cell<T> { x: number; y: number; w: number; h: number; o: T }
/** Fills a box with rectangles whose areas follow the sizes, as close to squares as they get. */
export function squares<T>(items: { v: number; o: T }[], x: number, y: number, w: number, h: number): Cell<T>[] {
  const out: Cell<T>[] = [], total = items.reduce((a, i) => a + i.v, 0); if (!total) return out; const k = (w * h) / total; let list = items.map((i) => ({ a: i.v * k, o: i.o }));
  while (list.length) {
    const side = Math.min(w, h); let row = [list[0]], sum = list[0].a; const worst = (r: typeof list, s: number) => Math.max((side * side * r[0].a) / (s * s), (s * s) / (side * side * r[r.length - 1].a));
    let i = 1; for (; i < list.length; i++) { const n = [...row, list[i]], s = sum + list[i].a; if (worst(n, s) > worst(row, sum)) break; row = n; sum = s; }
    const t = sum / side; let at = 0; for (const c of row) { const l = c.a / t; if (w >= h) out.push({ x, y: y + at, w: t, h: l, o: c.o }); else out.push({ x: x + at, y, w: l, h: t, o: c.o }); at += l; }
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; } list = list.slice(row.length);
  }
  return out;
}
type V3 = [number, number, number];
const hex = (s: string): V3 => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as V3, RAMP = ["#ea5f2e", "#f58a52", "#fbb775", "#f7dca2", "#c4dcb6", "#7fcbb2", "#37ab9f"].map(hex), blend = (a: V3, b: V3, t: number): V3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as V3;
/** Teal went up, orange went down, and the further it moved the stronger it is. The dots and the map share it, and it runs through the same colors as the layers of a portfolio. */
export const moveColor = (v: number | null, full: number): V3 => { const p = v == null ? 3 : 3 + 3 * Math.sign(v) * Math.min(1, Math.abs(v) / full) ** 0.7, a = Math.min(5, Math.floor(p)); return blend(RAMP[a], RAMP[a + 1], p - a); };
const heat = (v: number | null, full: number) => `rgb(${moveColor(v, full).map((x) => Math.round(x * 255)).join(" ")})`;
export const FULL: Record<string, number> = { d5: 0.06, d21: 0.12, ytd: 0.4, y1: 0.5 };
/** Names for areas too narrow for the whole one. */
const SHORT: Record<string, string> = { Technology: "Tech", "Banks and insurance": "Banks", "Health care": "Health", Industrials: "Industry", "Retail and restaurants": "Retail", "Consumer goods": "Goods", "Consumer services": "Services", "Media and telecom": "Media" };
export function heatmap(el: HTMLElement, list: Row[], k: string, H: number, o: { group?: boolean } = {}): () => void {
  el.classList.add("map"); let W = 0;
  const draw = () => {
    const by = o.group === false ? [["", list] as const] : sectors.map((s) => [s, list.filter((r) => r.s === s)] as const).filter((x) => x[1].length), small = W < 640;
    const areas = squares(by.map((s) => ({ v: s[1].reduce((a, r) => a + r.cap!, 0), o: s })).sort((a, b) => b.v - a.v), 0, 0, W, H);
    el.style.height = `${H}px`;
    el.innerHTML = areas.map(({ x, y, w, h, o: [name, rs] }) => {
      const fits = (n: string) => n.length * 7.2 + 8 < w, label = fits(name) ? name : SHORT[name] && fits(SHORT[name]) ? SHORT[name] : "", head = label && h > 40 ? 18 : 0, cells = squares(rs.map((r) => ({ v: r.cap!, o: r })), 0, head, w - 3, h - 3 - head);
      return `<div class="area" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px">${head ? `<a class="area-name" href="#/screener?s=${encodeURIComponent(name)}" aria-label="${name}">${label}</a>` : ""}${cells.map((c) => { const v = val(c.o, k), s = Math.min(c.w / 3.4, c.h / 2.4, small ? 16 : 30), big = s >= 9; return `<a href="#/c/${c.o.t}" data-tip="${esc(c.o.n)}, ${mil(c.o.cap)}, ${chg(v)}" class="${dir(v)}" style="left:${c.x.toFixed(1)}px;top:${c.y.toFixed(1)}px;width:${Math.max(1, c.w - 1.5).toFixed(1)}px;height:${Math.max(1, c.h - 1.5).toFixed(1)}px;background:${heat(v, FULL[k] ?? 0.2)}"${big ? "" : ` aria-label="${esc(c.o.n)}"`}>${big && c.w > 84 && c.h > 104 && LOGOS.has(c.o.t) ? `<img src="${logoUrl(c.o.t)}" alt="" decoding="async" style="--z:${Math.min(58, Math.min(c.w, c.h) * 0.26).toFixed(0)}px">` : ""}${big ? `<b style="font-size:${Math.max(10, s).toFixed(0)}px">${c.o.t}</b>${c.h > 38 && c.w > 40 ? `<small>${chg(v)}</small>` : ""}` : ""}</a>`; }).join("")}</div>`;
    }).join("");
  };
  const fit = () => { const w = el.clientWidth; if (w && Math.abs(w - W) > 1) { W = w; draw(); } }, ro = resized(fit); fit(); ro.observe(el); return () => ro.disconnect();
}
