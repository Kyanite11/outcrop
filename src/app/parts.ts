import { closeDay, type Row } from "./db";
import { chg, dShort, esc } from "./fmt";
import { metric, val } from "./metrics";
import { S, isWatched, save, toggleIn, listNow } from "./store";

export const $ = <E extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<E>(q)!;
export const $$ = <E extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll<E>(q)];

const P: Record<string, string> = {
  home: "M3.5 8.8 10 3.6l6.5 5.2v7a.9.9 0 0 1-.9.9h-3.4v-4.4H7.8v4.4H4.4a.9.9 0 0 1-.9-.9z", portfolio: "M10 3a7 7 0 1 0 7 7h-7zM12.8 3.3a7 7 0 0 1 3.9 3.9h-3.9z", lists: "M5.4 3.4h9.2v13.2L10 13.3l-4.6 3.3z",
  markets: "M3.4 3.4h7.4v6.4H3.4zM12.8 3.4h3.8v6.4h-3.8zM3.4 11.8h4.2v4.8H3.4zM9.6 11.8h7v4.8h-7z", screener: "M3 5.4h8.2M14.8 5.4H17M3 10h2.2M8.8 10H17M3 14.6h7.2M13.8 14.6H17M13 3.6a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM7 8.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM12 12.8a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z",
  minus: "M4.2 10h11.6", lists2: "M4 5h12M4 10h12M4 15h8", bullets: "M8 5.5h8.4M8 10h8.4M8 14.5h8.4M4.2 5.5h.01M4.2 10h.01M4.2 14.5h.01", numbered: "M8.6 5.5h7.8M8.6 10h7.8M8.6 14.5h7.8M3.4 4.4l1.2-.7v4M3.2 12.6c.3-.9 2.2-.9 2.2.3 0 .9-2.2 1.6-2.2 2.7h2.4", checks: "m3.2 5.6 1.3 1.3 2.3-2.6M3.2 12.8l1.3 1.3 2.3-2.6M9.8 5.8h6.8M9.8 13h6.8", at: "M12.9 10a2.9 2.9 0 1 1-5.8 0 2.9 2.9 0 0 1 5.8 0zM12.9 7.2v3.6c0 2.6 4 2.2 4-1A6.9 6.9 0 1 0 14 15.6", picture: "M3.4 4.2h13.2v11.6H3.4zM3.6 13.6l4-4 3.2 3.2 2-2 3.6 3.4M12.8 7.6h.01",
  blank: "", news: "M3.4 4.4h10.4v11.2H4.8a1.4 1.4 0 0 1-1.4-1.4zM13.8 8h2.8v6.2a1.4 1.4 0 0 1-2.8 0M6 7.4h5.2M6 10h5.2M6 12.6h3.4", history: "M4.4 6A7 7 0 1 1 3 10.4M4 2.8V6.4h3.6M10 6.6v3.8l2.6 1.5",
  layout: "M4 4h7v5H4zM13 4h3v5h-3zM4 11h3v5H4zM9 11h7v5H9z", grip: "M7.5 5v.1M12.5 5v.1M7.5 10v.1M12.5 10v.1M7.5 15v.1M12.5 15v.1", copy: "M7.5 7.5V5A1.5 1.5 0 0 1 9 3.5h6A1.5 1.5 0 0 1 16.5 5v6a1.5 1.5 0 0 1-1.5 1.5h-2.5M5 7.5h6A1.5 1.5 0 0 1 12.5 9v6a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V9A1.5 1.5 0 0 1 5 7.5z",
  explore: "M7.4 4.2a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM14.2 9.2a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM8 13.2a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM14.4 3.8a1 1 0 1 1 0 2 1 1 0 0 1 0-2z", help: "M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM7.9 8.1a2.1 2.1 0 1 1 3.2 1.8c-.7.4-1.1.8-1.1 1.6M10 13.8v.1", play2: "M5 7.4h10a2.6 2.6 0 0 1 2.6 2.6v1.4a2.6 2.6 0 0 1-4.7 1.5l-.5-.7H7.6l-.5.7a2.6 2.6 0 0 1-4.7-1.5V10A2.6 2.6 0 0 1 5 7.4zM6.6 9v2.2M5.5 10.1h2.2M13.6 10.1h.01",
  calendar: "M3.6 5h12.8v11.4H3.6zM3.6 8.6h12.8M6.8 3v3M13.2 3v3", filings: "M5.2 2.9h6.6l3 3v11.2H5.2zM11.6 3v3.2h3.2M7.6 9.6h4.8M7.6 12.8h4.8", compare: "M3.4 16.6V9.4h3.4v7.2zM8.3 16.6V3.4h3.4v13.2zM13.2 16.6V7h3.4v9.6z", learn: "M10 5.4C8.4 4 5.8 3.7 3.2 4v11.4c2.6-.3 5.2 0 6.8 1.4 1.6-1.4 4.2-1.7 6.8-1.4V4C14.2 3.7 11.6 4 10 5.4zM10 5.4v11.2",
  settings: "M10 7.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM10 2.8v2M10 15.2v2M4.9 4.9l1.4 1.4M13.7 13.7l1.4 1.4M2.8 10h2M15.2 10h2M4.9 15.1l1.4-1.4M13.7 6.3l1.4-1.4", system: "M3.4 3.4h5.4v5.4H3.4zM11.2 3.4h5.4v5.4h-5.4zM3.4 11.2h5.4v5.4H3.4zM13.9 11.2l2.8 5.4h-5.6z",
  replay: "M4.4 6A7 7 0 1 1 3 10.4M4 2.8V6.4h3.6M10 6.6v3.8l2.6 1.5", play: "M6.4 4.2 15.6 10l-9.2 5.8z", pause: "M6.8 4.6v10.8M13.2 4.6v10.8",
  bell: "M10 3a4.6 4.6 0 0 0-4.6 4.6c0 4-1.6 5.4-1.6 5.4h12.4s-1.6-1.4-1.6-5.4A4.6 4.6 0 0 0 10 3zM8.4 15.6a1.7 1.7 0 0 0 3.2 0", sun: "M10 6.8a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM10 2.6v1.6M10 15.8v1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M2.6 10h1.6M15.8 10h1.6M4.8 15.2l1.1-1.1M14.1 5.9l1.1-1.1", moon: "M16.4 11.6A6.8 6.8 0 0 1 8.4 3.6a6.8 6.8 0 1 0 8 8z",
  plus: "M10 4.2v11.6M4.2 10h11.6", search: "M9 14.8A5.8 5.8 0 1 0 9 3.2a5.8 5.8 0 0 0 0 11.6zM13.2 13.2 17 17", close: "m5.2 5.2 9.6 9.6M14.8 5.2l-9.6 9.6", panel: "M3.2 4.2h13.6v11.6H3.2zM12.4 4.2v11.6", nav: "M3.2 4.2h13.6v11.6H3.2zM7.6 4.2v11.6", down: "m5.6 8 4.4 4.4L14.4 8", up: "M5.6 12 10 7.6l4.4 4.4", right: "m8 5.6 4.4 4.4L8 14.4", left: "M12 5.6 7.6 10l4.4 4.4",
  star: "m10 3.2 2.1 4.3 4.7.6-3.5 3.2.9 4.7-4.2-2.3L5.8 16l.9-4.7-3.5-3.2 4.7-.6z", trash: "M4 5.6h12M8 5.4V3.6h4v1.8M5.4 5.8l.7 10.8h7.8l.7-10.8M8.4 8.6v5M11.6 8.6v5", edit: "M4 16l.7-3.4 8.6-8.6 2.7 2.7-8.6 8.6zM11.6 5.7l2.7 2.7", get: "M10 3.2v9.2M6.2 8.8 10 12.6l3.8-3.8M3.8 16.4h12.4", put: "M10 12.8V3.6M6.2 7.2 10 3.4l3.8 3.8M3.8 16.4h12.4",
  check: "m4.6 10.4 3.6 3.6 7.2-8", info: "M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 9.2v4.4M10 6.4v.4", out: "M7.4 4.6h8v8M15.2 4.8 5 15", note: "M4 4h12v8.6L12.6 16H4zM12.4 16v-3.6H16M7 7.6h6M7 10.6h3.4", target: "M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 6.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8zM10 10h.01", more: "M4.6 10h.01M10 10h.01M15.4 10h.01", menu: "M3.4 6h13.2M3.4 10h13.2M3.4 14h13.2", swap: "M6.4 4 3.4 7l3 3M3.6 7h11M13.6 10l3 3-3 3M16.4 13h-11", broken: "M10 3.2 17.4 16.4H2.6zM10 8.2v3.8M10 14.2v.1", clock: "M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 6v4.2l2.8 1.6",
};
export const ICONS = Object.keys(P).filter((k) => k !== "blank");
export const icon = (k: string) => `<svg class="i i-${k}" viewBox="0 0 20 20" aria-hidden="true"><path d="${P[k]}"/></svg>`;
export const key = (k: string) => `<kbd>${k}</kbd>`;
export const out = (href: string, text: string, cls = "") => `<a class="out ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${text}${icon("out")}</a>`;

/** Tells a drawing that its size changed. It waits for the next frame, so a drawing that gets taller can't set off another round. */
/** Draws again when the width changes. The first drawing never waits for it: every chart draws right away, or the page would jump. */
export const resized = (f: () => void) => new ResizeObserver(() => requestAnimationFrame(f));

/** A company's mark: its first letters on a color of its own. The colors of well-known companies are close to the ones people know. */
const KNOWN: Record<string, string> = { NVDA: "#6fae0c", AAPL: "#2b2c33", MSFT: "#1f7fd1", GOOGL: "#3f7ff0", AMZN: "#ec8a13", META: "#1c6bf2", TSLA: "#d6293a", COST: "#d92c3b", NFLX: "#c9121f", NKE: "#22232b", DIS: "#1b3fb0", LLY: "#c8281f", JPM: "#7a4a2b", V: "#1b2f9b", MA: "#e3541c", WMT: "#1667cf", KO: "#df1c2c", PEP: "#11509f", MCD: "#d99a06", SBUX: "#08734b", HD: "#ec6a12", AMD: "#1c1d22", INTC: "#0f6bc0", AVGO: "#c1121f", ORCL: "#c33624", CRM: "#139ad7", ADBE: "#de2a1b", UBER: "#17181c", ABNB: "#f04f5a", FIG: "#8a4bf0", SPOT: "#1ba34f", PLTR: "#26272e", BA: "#1b4ea6", F: "#17438f", GM: "#1f62d6", XOM: "#d3202f", CVX: "#1467a9", PFE: "#1f58c9", JNJ: "#cf2130", UNH: "#0d3f86", BAC: "#c21f33", WFC: "#c0212e", GS: "#5b84b8", T: "#1398d6", VZ: "#d3212d", TGT: "#c8102e", LOW: "#1c4a9a", UPS: "#5a3b1c", FDX: "#5a2a8c", IBM: "#1f5fe0", CSCO: "#1690b8", QCOM: "#3654d8", TXN: "#c62128", MU: "#1f6fb5", PYPL: "#1d4aa0", COIN: "#1652f0", HOOD: "#3c9a12", DUOL: "#4fae12", RDDT: "#f2521b", SNAP: "#cfae00", SHOP: "#5c9a37", PG: "#1c4fa8", CAT: "#c99a0b", DE: "#317a2f", GE: "#3a55c4", MMM: "#d8232a", LMT: "#1f4f86", BLK: "#1c1d22", "BRK-B": "#3b2f7a", CMG: "#8a2b14", LULU: "#c3202f", ROKU: "#6b2fb3", ZM: "#2d74ee", NOW: "#2f7d5c", PANW: "#e05a1c", CRWD: "#d92a2f", SNOW: "#1fa3d8", INTU: "#2f5fd8" };
const TONES = ["#4a45d8", "#8a3fc0", "#b83a8c", "#cf4a54", "#c9702a", "#a98411", "#3f8f4a", "#17877c", "#1f7fa8", "#3565c8", "#6a5a9c", "#7a5a48"];
export const toneOf = (r: Row) => KNOWN[r.t] ?? TONES[(r.c * 7) % TONES.length];
const letters = (r: Row) => { const w = r.n.replace(/[^A-Za-z0-9& ]/g, "").split(" ").filter(Boolean); return (w.length > 1 && w[0].length > 1 ? w[0][0] + w[1][0] : (w[0] ?? r.t).slice(0, 1)).toUpperCase(); };
/** Companies whose own logo is in public/logos. Everybody else gets their first letters. */
export const LOGOS = new Set<string>();
/** The ones drawn on white. In the light theme their tile takes the tone of the page. */
export const PALE = new Set<string>();
export const logoUrl = (t: string) => `${import.meta.env.BASE_URL}logos/${t}.webp`;
export const plural2 = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const mark = (r: Row, size = 32) => LOGOS.has(r.t) ? `<i class="mark logo${PALE.has(r.t) ? " pale" : ""}" style="--z:${size}px" aria-hidden="true"><img src="${logoUrl(r.t)}" alt="" width="${size}" height="${size}" decoding="async"></i>` : `<i class="mark" style="--c:${toneOf(r)};--z:${size}px" aria-hidden="true">${letters(r)}</i>`;
export const who = (r: Row, sub = r.t, size = 32) => `<span class="who">${mark(r, size)}<span><b>${esc(r.n)}</b><small>${esc(sub)}</small></span></span>`;

export const dir = (v: number | null | undefined) => (v == null || Math.abs(v) < 0.00005 ? "flat" : v > 0 ? "up" : "down");
export const move = (v: number | null | undefined, text = chg(v)) => `<span class="move ${dir(v)}">${text}</span>`;
export const pill = (v: number | null | undefined, text = chg(v)) => `<span class="pill ${dir(v)}">${text}</span>`;

export function spark(r: Row, w = 88, h = 28, plain = false) {
  const s = r.spark; if (!s) return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"></svg>`;
  const v = [...s].map((c) => c.charCodeAt(0) - 48), n = v.length - 1, up = v[n] >= v[0];
  const pts = v.map((y, i) => `${((i / n) * (w - 4) + 2).toFixed(1)} ${(h - 3 - (y / 74) * (h - 6)).toFixed(1)}`);
  return `<svg class="spark ${plain ? "plain" : up ? "up" : "down"}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path class="fill" d="M${pts.join("L")}L${w - 2} ${h}L2 ${h}z"/><path d="M${pts.join("L")}"/></svg>`;
}
export const star = (r: Row) => `<button type="button" class="icon star" data-star="${r.t}" aria-pressed="${isWatched(r.t)}" aria-label="Watch ${esc(r.n)}" data-tip="${isWatched(r.t) ? "Stop watching" : "Watch"}">${icon("star")}</button>`;
export const info = (k: string) => `<button type="button" class="q" data-term="${k}" aria-label="What is ${esc(metric(k).name.toLowerCase())}?">${icon("info")}</button>`;
export const seg = (name: string, options: [string, string][], value: string, label: string, cls = "") => `<div class="seg ${cls}" role="radiogroup" aria-label="${label}">${options.map(([v, t]) => `<button type="button" role="radio" data-seg="${name}" data-v="${v}" aria-checked="${v === value}" tabindex="${v === value ? 0 : -1}">${t}</button>`).join("")}</div>`;
export const box = (title: string, body: string, o: { note?: string; right?: string; cls?: string; id?: string } = {}) => `<section class="box ${o.cls ?? ""}"${o.id ? ` id="${o.id}"` : ""}><header><h2>${title}</h2>${o.note ? `<p>${o.note}</p>` : ""}${o.right ? `<div class="right">${o.right}</div>` : ""}</header>${body}</section>`;
export const empty = (ic: string, title: string, text: string, act = "") => `<div class="empty">${icon(ic)}<h3>${title}</h3><p>${text}</p>${act}</div>`;
/** True on a phone or tablet, where nothing can hover. */
export const touch = matchMedia("(hover: none)").matches;
/** The same sentence for a mouse and for a finger. */
export const tapped = (s: string) => (touch ? s.replace(/ A right click on a card works too\./g, "").replace(/\bClick\b/g, "Tap").replace(/\bclick\b/g, "tap").replace(/\bPoint at\b/g, "Touch").replace(/\bpoint at\b/g, "touch").replace(/\bbrowser’s back button\b/g, "back button") : s);
export const closeNote = () => (closeDay ? `Closing prices of ${dShort(closeDay)}` : "");

// ---- A table that sorts, and draws rows as they come into view
export interface TCol<R> { k: string; name: string; cell: (r: R) => string; sort?: (r: R) => number | string | null; left?: boolean; cls?: string; term?: string; w?: string }
export class Table<R> {
  private shown = 0; private seen: IntersectionObserver;
  constructor(private el: HTMLElement, public cols: TCol<R>[], private rows: R[], public by: string, public down: boolean, private o: { href?: (r: R) => string; step?: number; onSort?: (by: string, down: boolean) => void; foot?: string; key?: (r: R) => string } = {}) {
    this.seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) this.more(); }, { root: el.closest(".stage"), rootMargin: "100000px 0px 700px" });
    el.addEventListener("click", (e) => { const t = e.target as Element, th = t.closest<HTMLElement>("th button[data-by]"); if (th) { const k = th.dataset.by!; if (k === this.by) this.down = !this.down; else { this.by = k; this.down = !this.cols.find((c) => c.k === k)?.left; } this.o.onSort?.(this.by, this.down); this.draw(); } });
    this.draw();
  }
  set(rows: R[], cols = this.cols) { this.rows = rows; this.cols = cols; this.draw(); }
  sorted() {
    const f = this.cols.find((c) => c.k === this.by)?.sort; if (!f) return this.rows;
    const s = this.down ? -1 : 1;
    return this.rows.map((r) => [f(r), r] as const).sort(([a], [b]) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : a < b ? -s : a > b ? s : 0)).map((x) => x[1]);
  }
  private list: R[] = [];
  draw() {
    this.list = this.sorted(); this.shown = 0; this.seen.disconnect();
    this.el.innerHTML = `<table><thead><tr>${this.cols.map((c) => `<th class="c-${c.k} ${c.left ? "l" : ""} ${c.cls ?? ""}"${c.w ? ` style="width:${c.w}"` : ""}${c.k === this.by ? ` aria-sort="${this.down ? "descending" : "ascending"}"` : ""}>${c.sort ? `<button type="button" data-by="${c.k}"${c.term ? ` data-term-hover="${c.term}"` : ""}>${c.name}${c.k === this.by ? icon(this.down ? "down" : "up") : ""}</button>` : c.name}</th>`).join("")}</tr></thead><tbody></tbody></table><div class="tail"></div>`;
    this.more(); this.seen.observe(this.el.querySelector(".tail")!);
  }
  private more() {
    const n = this.o.step ?? 60, part = this.list.slice(this.shown, this.shown + n); if (!part.length) return;
    this.el.querySelector("tbody")!.insertAdjacentHTML("beforeend", part.map((r) => `<tr${this.o.href ? ` data-href="${this.o.href(r)}"` : ""}${this.o.key ? ` data-key="${this.o.key(r)}"` : ""}>${this.cols.map((c, i) => `<td class="c-${c.k} ${c.left ? "l" : ""} ${c.cls ?? ""}">${i === 0 && this.o.href ? `<a href="${this.o.href(r)}">${c.cell(r)}</a>` : c.cell(r)}</td>`).join("")}</tr>`).join(""));
    this.shown += part.length;
    if (this.shown < this.list.length) { const t = this.el.querySelector(".tail")!; this.seen.unobserve(t); this.seen.observe(t); }
  }
  destroy() { this.seen.disconnect(); }
}
export const mcol = (k: string, name = metric(k).short): TCol<Row> => ({ k, name, term: k, sort: (r) => val(r, k), cell: (r) => { const m = metric(k), v = m.get(r); return m.move ? move(v, m.show(v)) : m.show(v); } });
export const nameCol: TCol<Row> = { k: "n", name: "Company", left: true, sort: (r) => r.n.toLowerCase(), cell: (r) => who(r) };
export const starCol: TCol<Row> = { k: "star", name: "", cell: star, cls: "tight" };
export const sparkCol: TCol<Row> = { k: "spark", name: "Six months", cell: (r) => spark(r), cls: "sp" };

// ---- Messages that go away by themselves
const toasts = document.createElement("div"); toasts.className = "toasts"; toasts.setAttribute("role", "status"); document.body.append(toasts);
export function toast(text: string, undo?: () => void) {
  const t = document.createElement("div"); t.className = "toast"; t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button">Undo</button>` : ""}`;
  const end = () => { t.classList.add("bye"); setTimeout(() => t.remove(), 160); };
  t.querySelector("button")?.addEventListener("click", () => { undo!(); end(); });
  toasts.append(t); while (toasts.children.length > 3) toasts.firstElementChild!.remove(); setTimeout(end, undo ? 6000 : 3200);
}

// ---- A window on top, and small menus
export function dialog(title: string, body: string, o: { cls?: string; onClose?: () => void } = {}): HTMLDialogElement {
  const d = document.createElement("dialog"); d.className = `sheet ${o.cls ?? ""}`; d.setAttribute("aria-label", title);
  d.innerHTML = `<header><h2>${title}</h2><button type="button" class="icon" data-close aria-label="Close">${icon("close")}</button></header>${body}`;
  d.addEventListener("click", (e) => { if (e.target === d || (e.target as Element).closest("[data-close]")) d.close(); });
  d.addEventListener("close", () => { o.onClose?.(); setTimeout(() => d.remove(), 240); }); document.body.append(d); d.autofocus = true; d.showModal(); return d;
}
let open: HTMLElement | null = null, opener: Element | null = null;
export function closeMenu() { const was = open; if (was) { was.classList.add("bye"); was.inert = true; setTimeout(() => was.remove(), 150); } opener?.setAttribute("aria-expanded", "false"); open = opener = null; }
export const menuOpen = () => !!open;
export function menu(on: Element | { x: number; y: number }, html: string, o: { cls?: string; end?: boolean } = {}): HTMLElement | null {
  const at = on instanceof Element ? on : null; if (at && opener === at) { closeMenu(); return null; }
  closeMenu(); const m = document.createElement("div"); m.className = `menu ${o.cls ?? ""}`; m.innerHTML = html; (at?.closest("dialog") ?? document.body).append(m);
  const r = at ? at.getBoundingClientRect() : new DOMRect((on as DOMPoint).x, (on as DOMPoint).y - 4, 0, 0), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, o.end ? r.right - w : r.left))}px`;
  m.style.top = `${r.bottom + 6 + h > innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : Math.min(r.bottom + 6, Math.max(8, innerHeight - h - 8))}px`;
  m.style.setProperty("--ox", `${r.left + r.width / 2 - parseFloat(m.style.left)}px`); m.style.setProperty("--oy", parseFloat(m.style.top) < r.top ? "100%" : "0%"); open = m; opener = at; at?.setAttribute("aria-expanded", "true"); return m;
}
document.addEventListener("pointerdown", (e) => { const t = e.target as Element; if (open && !open.contains(t) && !opener?.contains(t)) closeMenu(); }, true);
// Arrow keys walk through a menu.
document.addEventListener("keydown", (e) => { if (!open || !/^Arrow(Up|Down)$/.test(e.key) || (e.target as Element).closest("input,textarea")) return; const l = $$<HTMLElement>("button", open); if (!l.length) return; e.preventDefault(); e.stopPropagation(); const i = l.indexOf(document.activeElement as HTMLElement); l[i < 0 ? (e.key === "ArrowDown" ? 0 : l.length - 1) : (i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { const o = opener as HTMLElement; closeMenu(); o?.focus(); e.stopPropagation(); } }, true);

// ---- What a word means, on hover or click
const tip = document.createElement("div"); tip.className = "tip off"; tip.setAttribute("role", "tooltip"); document.body.append(tip);
let wait = 0, gone = 0;
const place = (at: Element, html: string, wide: boolean) => { clearTimeout(gone); const home = at.closest("dialog[open]") ?? document.body; if (tip.parentNode !== home) home.append(tip); tip.className = `tip ${wide ? "wide" : ""}`; tip.innerHTML = html; const r = at.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; tip.style.top = `${r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8}px`; };
export const hideTip = () => { clearTimeout(wait); tip.classList.add("off"); };
const tipFor = (t: Element | null): [Element, string, boolean] | null => {
  const a = t?.closest<HTMLElement>("[data-term],[data-term-hover],[data-tip]"); if (!a) return null;
  const k = a.dataset.term ?? a.dataset.termHover; if (k) { const m = metric(k); return m ? [a, `<b>${m.name}</b><p>${m.about}</p>`, true] : null; }
  if (a.closest(".nav") && a.dataset.page != null && !document.body.classList.contains("no-nav")) return null; // The name is already next to the icon.
  return [a, esc(a.dataset.tip!) + (a.dataset.key && !a.closest(".nav") ? key(a.dataset.key) : ""), false];
};
let tipAt: Element | null = null;
document.addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const x = tipFor(e.target as Element); if (x?.[0] === tipAt) return; tipAt = x?.[0] ?? null; hideTip(); if (x) wait = window.setTimeout(() => { if (x[0].isConnected) place(...x); }, x[2] ? 260 : 380); });
document.addEventListener("focusin", (e) => { const t = e.target as Element; if (!t.matches(":focus-visible")) return; const x = tipFor(t); hideTip(); if (x) place(...x); });
document.addEventListener("focusout", hideTip); document.addEventListener("pointerdown", hideTip); document.addEventListener("scroll", hideTip, true);
document.addEventListener("click", (e) => {
  const t = e.target as Element, q = t.closest("[data-term]"); if (q) { e.preventDefault(); e.stopPropagation(); const x = tipFor(q); if (x) place(...x); return; }
  const s = t.closest<HTMLElement>("[data-star]");
  if (s) { e.preventDefault(); e.stopPropagation(); const tk = s.dataset.star!, was = isWatched(tk), l = listNow(); if (was) for (const x of S.lists) x.items = x.items.filter((i) => i !== tk); else l.items = [tk, ...l.items]; save("lists"); for (const b of $$<HTMLElement>(`[data-star="${CSS.escape(tk)}"]`)) { b.setAttribute("aria-pressed", String(!was)); b.dataset.tip = was ? "Watch" : "Stop watching"; } toast(was ? `Not watching ${tk} any more` : `${tk} is on “${l.name}”`, () => { toggleIn(l, tk); }); }
}, true);
// Arrow keys move through a set of choices.
document.addEventListener("keydown", (e) => { const b = (e.target as Element).closest?.<HTMLElement>("[data-seg]"); if (!b || !/^Arrow(Left|Right)$/.test(e.key)) return; const all = $$<HTMLElement>("[data-seg]", b.parentElement!), n = all[(all.indexOf(b) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length]; e.preventDefault(); n.focus(); n.click(); });
/** The mark under a choice slides over from the one before. */
export function glide(from: DOMRect, to: HTMLElement) { const r = to.getBoundingClientRect(); if (matchMedia("(prefers-reduced-motion: reduce)").matches || !r.width || Math.abs(r.top - from.top) > 4) return; requestAnimationFrame(() => to.animate([{ transform: `translateX(${from.left - r.left}px) scaleX(${from.width / r.width})` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.32,.72,0,1)", pseudoElement: "::before" })); }
/** Marks the pressed choice and says which one it is. */
export const segPick = (e: Event, name: string): string | null => { const b = (e.target as Element).closest<HTMLElement>(`[data-seg="${name}"]`); if (!b) return null; const old = $<HTMLElement>("[aria-checked=true]", b.parentElement!); if (old && old !== b) glide(old.getBoundingClientRect(), b); for (const x of $$<HTMLElement>("[data-seg]", b.parentElement!)) { x.setAttribute("aria-checked", String(x === b)); x.tabIndex = x === b ? 0 : -1; } return b.dataset.v!; };
