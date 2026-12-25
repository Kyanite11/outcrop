import type { Page } from "../main";
import { closeDay, rows, sectors, type Row } from "../db";
import { ask, askLink, limitWords, passes, type Asked, type Limits } from "../ask";
import { Field, settle, type Dot } from "../field";
import { partOf, split } from "../groups";
import { chg, count, dShort, esc, mil, mult, pct, plural } from "../fmt";
import { moveColor } from "../map";
import { METRICS, val } from "../metrics";
import { $, $$, icon, mark, seg, segPick, touch } from "../parts";

type V3 = [number, number, number];
const DIM: V3 = [0.56, 0.69, 0.675];
const FULL: Record<string, number> = { d21: 0.15, ytd: 0.5, y1: 0.6 };
/** A long label, and a short one for a phone. */
const two = (a: string, b: string) => `<span class="lg">${a}</span><span class="sm">${b}</span>`;
const WAYS: [string, string][] = [["kind", two("Kinds of business", "Kinds")], ["grow", two("Growth and profit", "Growth")], ["cost", two("What they cost", "Cost")], ["move", two("Who moved", "Moves")]];
const SAY: Record<string, string> = { kind: "Every dot is a company, and its size is what the whole company costs.", grow: "Further right, sales grow faster. Further up, more of each dollar is kept.", cost: "Further right, people pay more years of profit for it. Further up, sales grow faster.", move: "Further right, the price rose more. The tallest columns are where most companies ended up, and the large dots are the largest companies." };
const IDEAS = ["Profitable and growing over 20%", "Chip companies", "Cheap companies that pay dividends", "More cash than debt", "Losing money"];
const TAP = touch ? "Tap" : "Click";
/** How wide a name is, on one line or in the narrowest two. */
const pen = document.createElement("canvas").getContext("2d")!;
const wideOf = (n: string, lines: 1 | 2) => { const s = getComputedStyle(document.documentElement); pen.font = `600 ${s.getPropertyValue(lines === 2 ? "--s-mini" : "--s-small")} ${s.getPropertyValue("--text")}`; const w = n.split(" "), of = (l: string[]) => pen.measureText(l.join(" ")).width; return lines === 1 ? of(w) : Math.min(...w.map((_, i) => Math.max(of(w.slice(0, i + 1)), of(w.slice(i + 1))))); };
const soft = (v: number, k: number) => Math.asinh(v / k);

interface Disc { n: string; x: number; y: number; r: number }
type Group = { n: string; list: Row[]; at: { x: number; y: number }[]; R: number };
type Placed = [Row, number, number, number];
const whole = (all: Row[]) => sectors.map((n) => [n, all.filter((r) => r.s === n)] as [string, Row[]]).filter((x) => x[1].length >= 25);
/** A circle of companies keeps its shape at every width, so it's worked out once. */
const kept = new Map<string, { at: { x: number; y: number }[]; R: number }>();
const packed = (list: Row[], size: (r: Row) => number, per: string) => { const last = size(list[list.length - 1]), k = [per, list.length, list[0].t, list[list.length - 1].t, size(list[0]).toFixed(1), last.toFixed(1)].join(); let p = kept.get(k); if (!p) kept.set(k, (p = settle(list.map((r) => size(r) * 1.07 + last * 0.12), list.map((r) => val(r, per) ?? 0)))); return p; };
/** One round group for every kind of business, or for every part of one. `size` turns a company into the radius of its dot. */
function kinds(groups: [string, Row[]][], size: (r: Row) => number, per: string, W: number, H: number, T: number, B: number, small: boolean): { dots: Placed[]; axis: string; discs: Disc[] } {
  const cs: Group[] = groups.map(([n, list]) => { const p = packed(list, size, per); return { n, list, at: p.at, R: p.R }; }).sort((x, y) => y.R - x.R), lab = small ? 40 : 34, w0 = W - 32, h0 = H - T - B, air = Math.min(small ? 22 : 26, h0 * 0.045);
  // The circles of a row stand on one line, with their names in a straight line below.
  // A name needs room too, so a small circle takes at least as much width as its name.
  // `air` is what stays free under every row and beside every circle, however tight it gets.
  const names = new Map(cs.map((o) => [o.n, wideOf(o.n, small ? 2 : 1) + (small ? 20 : 22)])), word = (n: string) => names.get(n)!, wide = (o: Group, k: number) => Math.max(o.R * 2 * k + (small ? 10 : 10 + air * 0.5), word(o.n)), sum = (l: Group[], k: number) => l.reduce((q, o) => q + wide(o, k), 0), high = (l: Group[], k: number) => Math.max(0, ...l.map((o) => o.R * 2 * k)) + lab;
  // One, two or no large circles on the left, the others in rows beside them: whatever lets the dots be largest.
  let best = { k: 0, big: [] as Group[], rows: [] as Group[][] }; for (let b = 0; b <= (small ? 0 : 2); b++) for (let n = 1; n <= 8; n++) for (const near of [false, true]) {
    const big = cs.slice(0, b), rest = cs.slice(b); if (!rest.length && b !== cs.length) continue; const out: Group[][] = Array.from({ length: n }, () => []), w = out.map(() => 0);
    // Either every row gets a large one, or circles of about the same size share a row.
    if (near) { const all = rest.reduce((q, x) => q + x.R ** 0.6, 0); let sofar = 0; for (const x of rest) { out[Math.min(n - 1, Math.floor(((sofar + x.R ** 0.3) / all) * n))].push(x); sofar += x.R ** 0.6; } } else for (const x of rest) { const m = w.indexOf(Math.min(...w)); out[m].push(x); w[m] += x.R * 2 + word(x.n) / 4; }
    const fits = (k: number) => sum(big, k) + Math.max(...out.map((l) => sum(l, k))) <= w0 && out.reduce((q, l) => q + (l.length ? high(l, k) + air : 0), 0) <= h0 && (!b || high(big, k) <= h0); let lo = 0, hi = 8; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } if (lo > best.k * (b ? 1.2 : 1)) best = { k: lo, big, rows: out.filter((l) => l.length) }; }
  const { k, big, rows: lines } = best, spots: { x: number; y: number; o: Group }[] = [], bw = sum(big, k), rw = Math.max(0, ...lines.map((q) => sum(q, k))), gap = Math.min(40, (w0 - bw - rw) / (big.length + Math.max(1, ...lines.map((q) => q.length)) + 1)), most = Math.max(1, ...lines.map((q) => q.length)), x0 = (W - bw - rw - gap * (big.length + most - 1)) / 2; let x = x0;
  for (const o of big) { const w = wide(o, k); spots.push({ x: x + w / 2, y: T + (h0 - lab) / 2, o }); x += w + gap; } const left = x, tall = lines.map((q) => high(q, k)), vg = Math.max(0, (h0 - tall.reduce((p, q) => p + q, 0)) / (lines.length + 1)); let y = T + vg;
  lines.forEach((q, i) => { const all = sum(q, k), room = W - x0 - left, g = Math.min(60, (room - all) / Math.max(1, q.length)); let at = left + (room - all - g * (q.length - 1)) / 2; for (const o of q) { const w = wide(o, k); spots.push({ x: at + w / 2, y: y + tall[i] - lab - o.R * k, o }); at += w + g; } y += tall[i] + vg; });
  return { dots: spots.flatMap(({ x, y, o }) => o.list.map((r, i) => [r, x + o.at[i].x * k, y + o.at[i].y * k, Math.max(0.9, size(r) * k)] as Placed)), discs: spots.map(({ x, y, o }) => ({ n: o.n, x, y, r: o.R * k })), axis: spots.map(({ x, y, o }) => `<button type="button" class="ex-kind" data-kind="${esc(o.n)}" style="left:${x.toFixed(1)}px;top:${(y + o.R * k + 8).toFixed(1)}px;max-width:${small ? Math.floor(wide(o, k) - 11) : 300}px">${esc(o.n)}</button>`).join("") };
}
const rootCap = (least: number) => (r: Row) => Math.max(least, Math.sqrt(r.cap!));
/** Words that would sit on top of each other: the later one goes. */
export function tidy(el: HTMLElement) { const kept: DOMRect[] = [], all = el.getBoundingClientRect(); for (const x of $$("span,button", el)) { x.style.marginLeft = ""; const c = x.getBoundingClientRect(), off = Math.max(0, all.left + 8 - c.left) - Math.max(0, c.right - all.right + 8); if (off) x.style.marginLeft = `${off}px`; const b = x.getBoundingClientRect(), hit = kept.some((k) => b.left < k.right + 5 && b.right > k.left - 5 && b.top < k.bottom && b.bottom > k.top); x.classList.toggle("gone", hit); if (!hit) kept.push(b); } }
/** A small one for Home and the welcome: the dots gather once and lead to the page. */
export function teaser(el: HTMLElement) {
  const all = rows.filter((r) => r.cap && r.cap > 300).sort((a, b) => b.cap! - a.cap!); el.innerHTML = `<section class="window tz"><div class="ex-field" role="img" aria-label="Every big company as a dot, in groups by kind of business"></div><div class="ex-axis" aria-hidden="true"></div><div class="tz-top"><h2>Every company, one dot each</h2><a class="btn glassy" href="#/explore">Explore</a></div><p class="tz-say">Size is what the whole company costs. Teal went up in the last year, orange went down.</p></section>`;
  const f: Field = new Field($(".ex-field", el), { tags: 40, note: (r) => chg(val(r, "y1"), 0), layout: () => { const { dots, axis } = kinds(whole(all), rootCap(f.W < 520 ? 30 : 17), "y1", f.W, f.H, 62, $(".tz-say", el).offsetHeight + 34, f.W < 520); f.set(dots.map(([r, x, y, s]) => ({ r, x, y, s, c: moveColor(val(r, "y1"), FULL.y1), a: 0.96 }))); $(".ex-axis", el).innerHTML = axis.replaceAll("<button type=\"button\"", "<span").replaceAll("</button>", "</span>"); tidy($(".ex-axis", el)); }, pick: (r) => { location.hash = `#/c/${r.t}`; }, hover: (d) => { $(".tz-say", el).innerHTML = d ? `<b>${esc(d.r.n)}</b> costs ${mil(d.r.cap)}, price ${chg(val(d.r, "y1"))} in a year` : "Size is what the whole company costs. Teal went up in the last year, orange went down."; } });
  return () => f.destroy();
}
/** Only the dots, for behind the welcome: a wide cloud with the largest in the middle. */
export function teaserBack(el: HTMLElement) {
  const all = rows.filter((r) => r.cap && r.cap > 400).sort((a, b) => b.cap! - a.cap!), p = settle(all.map((r) => Math.max(16, Math.sqrt(r.cap!)) + 3), all.map((r) => val(r, "y1") ?? 0));
  const f: Field = new Field(el, { tags: 60, layout: () => { const wide = f.W > 560, k = (wide ? f.H * 0.62 : f.W * 0.56) / p.R, x = wide ? f.W * 0.56 + f.H * 0.62 : f.W / 2, y = wide ? f.H * 0.52 : f.H * 0.38 - f.W * 0.56; f.set(all.map((r, i) => ({ r, x: x + p.at[i].x * k, y: y + p.at[i].y * k, s: Math.max(1, Math.max(16, Math.sqrt(r.cap!)) * k), c: moveColor(val(r, "y1"), FULL.y1), a: 0.95 })), 1600); } }); return () => f.destroy();
}
export const explore: Page = (root, c) => {
  let way = "kind", per = "y1", f: Limits = {}, s: string[] = [], ind = "", q = "", inside: string[] = []; const every = rows.filter((r) => r.cap && r.cap > 20 && r.s !== "Shell companies").sort((a, b) => b.cap! - a.cap!); let all = every;
  const read = (pr: URLSearchParams) => { way = pr.get("w") ?? "kind"; per = pr.get("p") ?? "y1"; q = pr.get("q") ?? ""; ind = pr.get("i") ?? ""; s = pr.get("s")?.split("|") ?? []; f = {}; for (const [k, v] of pr) if (METRICS.some((m) => m.k === k) && v.includes("~")) { const [a, b] = v.split("~"); f[k] = [a ? +a : null, b ? +b : null]; } inside = pr.get("in")?.split("|").slice(0, 2) ?? []; if (!sectors.includes(inside[0])) inside = []; if (!inside.length && s.length === 1 && pr.get("in") == null) { inside = [s[0]]; s = []; } all = inside.length ? every.filter((r) => r.s === inside[0] && (!inside[1] || partOf(r) === inside[1])) : every; if (inside[1] && !all.length) { inside = [inside[0]]; all = every.filter((r) => r.s === inside[0]); } };
  read(c.params);
  root.innerHTML = `<div class="page-head ex-head"><h1>Explore</h1><p>${count(every.length)} companies in one picture${closeDay ? `, closing prices of ${dShort(closeDay)}` : ""}</p></div>
    <section class="window ex" data-way="${way}"><div class="ex-discs" aria-hidden="true"></div><div class="ex-field" tabindex="0" role="img"></div><div class="ex-axis"></div>
    <div class="ex-top"><form class="ex-ask">${icon("search")}<input type="text" aria-label="Ask for companies" placeholder="${innerWidth < 370 ? "Ask" : innerWidth < 640 ? "Ask for companies" : "Ask, like “software growing over 30%”"}" autocomplete="off" spellcheck="false" value="${esc(q)}"><button type="button" class="icon" data-clear aria-label="Clear" hidden>${icon("close")}</button></form>${seg("per", [["d21", "1M"], ["ytd", "YTD"], ["y1", "1Y"]], per, "Color shows the price over", "glass")}<nav class="ex-path" aria-label="Where you are" hidden></nav></div>
    <div class="ex-card" hidden></div><div class="ex-end">${seg("way", WAYS, way, "How they are arranged", "glass")}<p class="ex-say" aria-live="polite"></p></div></section><div class="chips ex-ideas"><span class="quiet">Ask for</span>${IDEAS.map((x) => `<button type="button" class="chip" data-idea="${x}">${x}</button>`).join("")}</div>`;
  const win = $(".ex", root), el = $(".ex-field", root), card = $(".ex-card", root), axis = $(".ex-axis", root), say = $(".ex-say", root), input = $<HTMLInputElement>(".ex-ask input", root), topBar = $(".ex-top", root), endBar = $(".ex-end", root), path = $(".ex-path", root), disc = $(".ex-discs", root), ways = $(".ex-end .seg", root); let discs: Disc[] = [], tm2 = 0;
  const asked = () => !!(Object.keys(f).length || s.length || ind);
  // ---- Where the dots go. The controls say how much room they took, so nothing can end up under them.
  const place = (W: number, H: number): { dots: Placed[]; axis: string; discs: Disc[] } => {
    const small = W < 620; if (small !== (ways.parentElement === topBar)) { if (small) topBar.insertBefore(ways, path); else endBar.prepend(ways); } const T = topBar.offsetTop + topBar.offsetHeight + 8, B = H - endBar.offsetTop + 10;
    if (way === "kind") {
      if (!inside.length) return kinds(whole(all), rootCap(small ? 30 : 17), per, W, H, T, B, small);
      // Inside a group the small ones are drawn larger than their share, so they can be told apart.
      const p = kinds(inside[1] ? [[inside[1], all]] : split(all), (r) => Math.max(5, r.cap! ** 0.3), per, W, H, T - (inside[1] ? 20 : 0), B, small); return inside[1] ? { ...p, axis: "" } : p;
    }
    const L = small ? 12 : 26, R = small ? 14 : 26, room = Math.max(1, Math.min(2.4, (every.length / Math.max(1, all.length)) ** 0.3)), k = ((small ? 17 : 26) / Math.sqrt(every[0].cap!)) * (inside.length ? 1.25 : 1), rad = (r: Row) => Math.max(1.7 * room, (inside.length ? (r.cap! / all[0].cap!) ** 0.36 * (small ? 22 : 34) : Math.sqrt(r.cap!) * k)), low = B + 40, X = (p: number) => L + 36 + p * (W - L - R - 62), top = small && way === "grow" ? 50 : 26, Y = (p: number) => H - low - 8 - p * (H - T - low - top);
    const at = (v: number, a: number, b: number, z: number) => (soft(Math.max(a, Math.min(b, v)), z) - soft(a, z)) / (soft(b, z) - soft(a, z)), tick = (x: number, y: number, t: string, cls = "") => `<span class="${cls}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${t}</span>`, name = (l: string, r: string) => tick(L, H - B - 18, l, "ax") + tick(W - R, H - B - 18, r, "ax far");
    if (way === "move") {
      // Neat columns, each for one range. The largest companies stand at the bottom and are as wide as the column, everybody else fills it row by row.
      const base = H - low, lo = per === "d21" ? -0.6 : -0.9, hi = per === "d21" ? 0.8 : 3, z = per === "d21" ? 0.12 : 0.45, n = small ? 15 : Math.max(15, Math.min(24, Math.round(W / 44))), x0 = X(0), cw = (X(1) - x0) / n, inner = cw * (small ? 0.84 : 0.8), cols: Row[][] = Array.from({ length: n }, () => []), out: Placed[] = [];
      for (const r of all) { const v = val(r, per); if (v != null && v >= lo && v <= hi) cols[Math.min(n - 1, Math.floor(at(v, lo, hi, z) * n))].push(r); }
      const large = inside.length ? all[0].cap! * 0.12 : 2.5e5, big = cols.map((l) => l.filter((r) => r.cap! >= large).length), need = (m: number) => Math.max(...cols.map((l, i) => big[i] * inner * 1.05 + (Math.ceil((l.length - big[i]) / m) * inner) / m)); let m = small ? 2 : 3; while (m < 14 && need(m) > base - T - 6) m++;
      cols.forEach((l, i) => { const left = x0 + i * cw + (cw - inner) / 2, g = inner / m; let y = base; l.forEach((r, k) => { if (k < big[i]) { out.push([r, left + inner / 2, y - inner / 2, inner / 2]); y -= inner * 1.05; } else { const q = k - big[i]; out.push([r, left + ((q % m) + 0.5) * g, y - (Math.floor(q / m) + 0.5) * g, g * 0.42]); } }); });
      return { dots: out, discs: [], axis: [0, ...(per === "d21" ? [-0.2, 0.2, -0.4, 0.5, -0.1, 0.1] : [-0.5, 1, -0.8, 2, 0.5, -0.25, 0.25])].map((v) => tick(X(at(v, lo, hi, z)), base + 4, v === 0 ? "No change" : chg(v, 0), "x")).join("") + name("Price fell", "Price rose") };
    }
    const cost = way === "cost", put = all.flatMap((r) => { const g = r.g, m = cost ? val(r, "pe") : r.nm; if (g == null || m == null || g < -0.35 || g > 1.5 || (cost ? m < 4 || m > 150 : m < -0.6 || m > 0.7)) return []; return [[r, cost ? X((Math.log(Math.max(4, Math.min(150, m))) - Math.log(4)) / Math.log(150 / 4)) : X(at(g, -0.35, 1.5, 0.2)), cost ? Y(at(g, -0.35, 1.5, 0.2)) : Y(at(m, -0.6, 0.7, 0.25)), rad(r)] as Placed]; });
    const plain = (v: number) => chg(v, 0).replace("+0%", "0%"), gx = [0, 0.25, 1, -0.2, 0.1, 0.5], ticks = cost ? [20, 80, 5, 40, 10].map((v) => tick(X((Math.log(v) - Math.log(4)) / Math.log(150 / 4)), H - low + 4, small ? String(v) : `${v} years`, "x")).join("") + gx.map((v) => tick(L, Y(at(v, -0.35, 1.5, 0.2)), plain(v), "y")).join("") : gx.map((v) => tick(X(at(v, -0.35, 1.5, 0.2)), H - low + 4, plain(v), "x")).join("") + [0, 0.4, -0.4, 0.2, -0.2].map((v) => tick(L, Y(at(v, -0.6, 0.7, 0.25)), pct(v, 0), "y")).join("");
    const zx = X(at(0, -0.35, 1.5, 0.2)), zy = Y(at(0, -0.6, 0.7, 0.25)); return { dots: put, discs: [], axis: (cost ? "" : `<i style="left:${zx}px;top:${T}px;width:${W - R + 10 - zx}px;height:${zy - T}px"></i>`) + ticks + (cost ? name("Cheap", "Expensive") : name("Sales shrink", "Sales grow") + (small ? tick(W - R + 2, T + 8, "Growing and profitable", "far") : tick(zx + 12, T + 8, "Growing and profitable"))) };
  };
  /** The other two periods are worked out while nothing else happens, one group at a time, so choosing one is instant. */
  let warm = 0; const later = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 60)), ahead = () => { const list = ["d21", "ytd", "y1"].flatMap((p) => whole(every).map(([, l]) => [p, l] as const)); let i = 0; const next = () => { if (warm < 0 || i >= list.length) return; const [p, l] = list[i++]; packed(l, rootCap(field.W < 620 ? 30 : 17), p); later(next); }; later(next); };
  const crumbs = () => { const l = ["All companies", ...inside]; path.hidden = !inside.length; path.innerHTML = l.map((n, i) => (i === l.length - 1 ? `<b>${esc(n)}</b>` : `<button type="button" data-up="${i}">${i ? "" : icon("left")}${esc(n)}</button>`)).join(""); };
  const draw = (from?: { x: number; y: number; z: number }) => {
    const W = field.W, H = field.H; if (!W) return; if (!warm) { warm = 1; setTimeout(ahead, 1500); } const on = asked(), full = FULL[per]; crumbs(); let n = 0; const hits: Row[] = []; for (const r of all) if (!on || passes(r, f, s, ind)) { n++; hits.push(r); }
    const words = [ind, ...s, ...Object.entries(f).map(([k, v]) => limitWords(k, v))].filter(Boolean).map((w) => esc(w[0].toLowerCase() + w.slice(1))).join(", "), list = `<a href="${askLink({ f, s: inside.length ? [inside[0]] : s, i: ind, known: true })}">See them as a list</a>`;
    const text = (lost: number) => on ? `<b>${plural(n, "company", "companies")}</b> ${n === 1 ? "fits" : "fit"}: ${words}. ${list}` : way === "kind" ? (inside.length ? `${plural(all.length, "company", "companies")}, and bigger ones have bigger dots. ${inside[1] ? "" : `${TAP} a name to go closer. `}${inside[1] ? "" : list}` : `Every dot is a company. The ones that rose are on top, the ones that fell below. ${TAP} a group to open it.`) : `${SAY[way]}${lost > 20 ? ` <span class="dim">${count(lost)} are missing: they lack a number or sit far outside.</span>` : ""}`;
    say.innerHTML = text(0); let p = place(W, H); const lost = all.length - p.dots.length; if (lost > 20 && !on && way !== "kind") { const h = endBar.offsetHeight; say.innerHTML = text(lost); if (endBar.offsetHeight !== h) p = place(W, H); }
    // The largest are drawn first, so a small company is never hidden behind a big one.
    const dots: Dot[] = p.dots.map(([r, x, y, z]) => { const ok = !on || passes(r, f, s, ind); return { r, x, y, s: on && ok ? Math.max(z, 2.6) : z, c: ok ? moveColor(val(r, per), full) : DIM, a: ok ? (way === "kind" || way === "move" ? 0.97 : 0.86) : 0.16 }; });
    // Opening a group moves the whole picture closer, so the others travel outwards and leave.
    if (from) { const now = new Set(dots.map((d) => d.r)); for (const r of every) { if (now.has(r)) continue; const d = field.at(r); if (d && d.a > 0) dots.push({ ...d, x: W / 2 + (d.x - from.x) * from.z, y: H / 2 + (d.y - from.y) * from.z, s: d.s * Math.sqrt(from.z), a: 0 }); } }
    dots.sort((p, o) => p.a - o.a || o.s - p.s); field.most = inside.length ? 150 : 0; field.set(dots); discs = p.discs;
    clearTimeout(tm2); axis.classList.add("off"); disc.classList.add("off"); tm2 = window.setTimeout(() => { axis.innerHTML = p.axis; tidy(axis); disc.innerHTML = inside[1] ? "" : discs.map((d) => `<i style="left:${d.x.toFixed(1)}px;top:${d.y.toFixed(1)}px;--rad:${(d.r + 5).toFixed(1)}px"></i>`).join(""); axis.classList.remove("off"); disc.classList.remove("off"); }, field.still ? 0 : 420);
    $("[data-clear]", root).hidden = !on && !input.value; el.setAttribute("aria-label", `${say.textContent} Arrow keys go through the companies, Enter opens one.`);
  };
  const query = () => { const p: Record<string, string> = { w: way === "kind" ? "" : way, p: per === "y1" ? "" : per, q, s: s.join("|"), i: ind, in: inside.join("|") }; for (const m of METRICS) p[m.k] = f[m.k] ? `${f[m.k][0] ?? ""}~${f[m.k][1] ?? ""}` : ""; return p; };
  const redraw = () => { c.keep(query()); draw(); };
  /** Going into a group and out again are steps of their own, so the browser's back button undoes them. */
  const enter = (to: string[], at?: Disc) => { inside = to; c.step(query()); read(c.now()); draw(at ? { x: at.x, y: at.y, z: Math.min(5, (Math.min(field.W, field.H) * 0.46) / Math.max(20, at.r)) } : undefined); };
  const under = (x: number, y: number) => (inside[1] || way !== "kind" ? null : discs.find((d) => Math.hypot(d.x - x, d.y - y) < d.r + 4) ?? null), openDisc = (d: Disc) => { if (inside.length && d.n === "Others") return; enter(inside.length ? [inside[0], d.n] : [d.n], d); };
  /** A circle and its name light up together. */
  const light = (i: number) => { $$("i", disc).forEach((x, j) => x.classList.toggle("on", j === i)); $$("[data-kind]", axis).forEach((x) => x.classList.toggle("on", x.dataset.kind === discs[i]?.n)); };
  const field = new Field(el, { layout: () => draw(), note: (r) => chg(val(r, per), 0), pick: (r, d) => {
    // A finger can't be as exact as a mouse. Among the circles it opens the circle, and among loose dots it first says which company it hit.
    const g = touch && !inside.length ? under(d.x, d.y) : d.s < (touch ? 15 : 6) ? under(d.x, d.y) : null; if (touch && !g) { field.show(d, true); return; }
    if (g && !(inside.length && g.n === "Others")) openDisc(g); else c.go(`#/c/${r.t}`); }, blank: (x, y) => { const d = under(x, y); if (d) openDisc(d); else field.show(null); }, hover: (d) => {
    card.hidden = !d; if (!d) return; const { r } = d; card.innerHTML = `<div class="who">${mark(r, 36)}<span><b>${esc(r.n)}</b><small>${esc(r.i || r.s)}</small></span></div><dl>${([["Costs", mil(r.cap)], ["Sales growth", chg(r.g, 0)], ["Kept of each dollar", pct(r.nm, 0)], ["Years of profit", mult(val(r, "pe"))], [per === "y1" ? "Price in a year" : per === "ytd" ? "Price this year" : "Price in a month", chg(val(r, per))]] as const).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>${touch ? `<a class="btn main" href="#/c/${r.t}">Open ${esc(r.n)}</a>` : ""}`;
    const w = card.offsetWidth, h = card.offsetHeight, x = d.x + d.s + 14 + w > field.W ? d.x - d.s - 14 - w : d.x + d.s + 14; card.style.transform = `translate(${Math.round(Math.max(8, Math.min(field.W - w - 8, x)))}px,${Math.round(Math.max(8, Math.min(field.H - h - 8, d.y - h / 2)))}px)`;
  } });
  el.addEventListener("pointermove", (e) => { const b = el.getBoundingClientRect(), d = under(e.clientX - b.left, e.clientY - b.top), i = d ? discs.indexOf(d) : -1; light(i); if (d && !el.style.cursor) el.style.cursor = "pointer"; }); el.addEventListener("pointerleave", () => light(-1)); axis.addEventListener("pointerover", (e) => light(discs.findIndex((d) => d.n === (e.target as Element).closest<HTMLElement>("[data-kind]")?.dataset.kind))); axis.addEventListener("pointerleave", () => light(-1));
  const take = (a: Asked | null) => { f = a?.f ?? {}; s = a?.s ?? []; ind = a?.i ?? ""; if (inside.length && s.length && !s.includes(inside[0])) { inside = []; all = every; } if (inside.length) s = []; redraw(); };
  const find = () => { q = input.value.trim(); if (!q) { take(null); return; } const a = ask(q); if (!a.known || !(Object.keys(a.f).length || a.s.length || a.i)) { say.textContent = "There’s nothing in that to look for. Try words like growing, cheap, dividend, profitable, software, or “P/E under 15”."; return; } take(a); };
  $("form", root).addEventListener("submit", (e) => { e.preventDefault(); find(); }); let tm = 0; input.addEventListener("input", () => { clearTimeout(tm); tm = window.setTimeout(() => { if (!input.value.trim() || ask(input.value).known) find(); }, 420); });
  root.addEventListener("click", (e) => { const t = e.target as Element, w = segPick(e, "way"), p = segPick(e, "per"), i = t.closest<HTMLElement>("[data-idea]"), k = t.closest<HTMLElement>("[data-kind]"), up = t.closest<HTMLElement>("[data-up]"); if (w) { way = w; win.dataset.way = way; redraw(); } if (p) { per = p; redraw(); } if (i) { input.value = i.dataset.idea!; find(); win.scrollIntoView({ block: "nearest", behavior: "smooth" }); } if (k) { const d = discs.find((x) => x.n === k.dataset.kind); if (d && !inside[1]) openDisc(d); } if (up) enter(inside.slice(0, +up.dataset.up!)); if (t.closest("[data-clear]")) { input.value = q = ""; take(null); input.focus(); } });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && inside.length && !(e.target as Element).closest("input")) { e.stopPropagation(); enter(inside.slice(0, -1)); } });
  return { title: "Explore", turn: (pr) => { read(pr); input.value = q; for (const [n, v] of [["way", way], ["per", per]]) for (const b of $$<HTMLElement>(`[data-seg="${n}"]`, root)) b.setAttribute("aria-checked", String(b.dataset.v === v)); win.dataset.way = way; draw(); return true; }, destroy: () => { warm = -1; clearTimeout(tm); clearTimeout(tm2); field.destroy(); } };
};
