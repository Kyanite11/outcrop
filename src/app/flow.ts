import { type Row, type Tab } from "./db";
import { mil, pct } from "./fmt";
import { $, resized } from "./parts";

/** One period, split so that what came in equals what went out. In millions. */
export interface Split { rev: number; cost: number; research: number; admin: number; other: number; tax: number; net: number; extra: number }
export function splitOf(t: Tab, i: number): Split | null {
  const g = (k: string) => t[k]?.[i] ?? null, rev = g("revenue"), net = g("net"); if (rev == null || net == null || rev <= 0) return null;
  const cost = Math.max(0, g("cost") ?? 0), research = Math.max(0, g("research") ?? 0), admin = Math.max(0, g("admin") ?? 0), tax = g("tax") ?? 0; let other = rev - cost - research - admin - tax - net, extra = 0;
  if (other < 0) { extra = -other; other = 0; } return { rev, cost, research, admin, other, tax, net, extra };
}
const SHORT: Record<string, string> = { cost: "Cost of sales", admin: "Sales and admin", other: "Other costs" };
const OUT = [["cost", "Cost of what it sold", "--l5"], ["research", "Research", "--l4"], ["admin", "Sales and administration", "--l3"], ["other", "Other costs and interest", "--l6"], ["tax", "Tax", "--l2"], ["net", "Profit", "--l1"]] as const;
/** Where a year of sales went. Drag along the years and the streams change width with them. */
export function flow(el: HTMLElement, r: Row, t: Tab): () => void {
  const all = t.end.map((e, i) => ({ e, s: splitOf(t, i) })).filter((x): x is { e: string; s: Split } => !!x.s).slice(-12); if (!all.length) { el.innerHTML = `<p class="quiet pad">The reports of ${r.n} don’t give sales and profit in a form the app can split.</p>`; return () => {}; }
  let at = all.length - 1, now: Split = all[at].s, W = 0, raf = 0;
  el.classList.add("flow"); el.innerHTML = `<p class="flow-line" aria-live="polite"></p><div class="flow-plot"></div><div class="flow-years" role="slider" tabindex="0" aria-label="Year" aria-valuemin="0" aria-valuemax="${all.length - 1}">${all.map((x, i) => `<button type="button" tabindex="-1" data-i="${i}"><i style="height:${Math.max(3, (x.s.rev / Math.max(...all.map((y) => y.s.rev))) * 44)}px"><u style="height:${Math.max(0, Math.min(100, (x.s.net / x.s.rev) * 100))}%"></u></i><span class="lg">${x.e.slice(0, 4)}</span><span class="sm">’${x.e.slice(2, 4)}</span></button>`).join("")}</div>`;
  const plot = $(".flow-plot", el), line = $(".flow-line", el), years = $(".flow-years", el);
  const draw = () => {
    if (!W) return; const s = now, small = W < 560, H = small ? 330 : 340, total = Math.max(s.rev + s.extra, s.cost + s.research + s.admin + s.other + Math.max(0, s.tax) + Math.max(0, s.net)), use = H - (small ? 96 : 84), k = use / total, x0 = small ? 68 : 150, x1 = W - (small ? 154 : 220), mid = x0 + (x1 - x0) * 0.42;
    const parts = OUT.map(([key, n, c]) => ({ key, n, c, v: key === "net" || key === "tax" ? Math.max(0, s[key]) : s[key] })).filter((p) => p.v > total * 0.0015), gap = parts.length > 1 ? (H - 14 - parts.reduce((a, p) => a + p.v * k, 0)) / (parts.length - 1) : 0;
    let ya = (H - use) / 2, yb = 7, g = "", lab = ""; const tops: number[] = []; const y0 = ya, busy = s.extra > total * 0.002;
    g += `<rect x="${x0 - 8}" y="${ya}" width="8" height="${(s.rev * k).toFixed(1)}" rx="2" class="from"/>`; if (busy) g += `<rect x="${x0 - 8}" y="${(ya + s.rev * k + 2).toFixed(1)}" width="8" height="${Math.max(2, s.extra * k - 2).toFixed(1)}" rx="2" class="from loss"/>`;
    for (const p of parts) { const h = p.v * k, a0 = ya, a1 = ya + h, b0 = yb, b1 = yb + h; g += `<g data-k="${p.key}"><path d="M${x0} ${a0.toFixed(1)}C${mid} ${a0.toFixed(1)} ${mid} ${b0.toFixed(1)} ${x1} ${b0.toFixed(1)}V${b1.toFixed(1)}C${mid} ${b1.toFixed(1)} ${mid} ${a1.toFixed(1)} ${x0} ${a1.toFixed(1)}z" style="fill:url(#f-${p.key})"/><rect x="${x1}" y="${b0.toFixed(1)}" width="6" height="${Math.max(1.5, h).toFixed(1)}" rx="2" style="fill:var(${p.c})"/></g>`; tops.push(b0 + h / 2 - 17); lab += `<div class="flow-name" data-k="${p.key}" style="left:${x1 + (small ? 14 : 16)}px;top:@${tops.length - 1}@px"><b>${mil(p.v)}</b><small>${(small && SHORT[p.key]) || p.n}, ${pct(p.v / s.rev, 0)}</small></div>`; ya += h; yb = b1 + gap; }
    // Labels keep 36 px between them, from the bottom up and then from the top down.
    for (let i = tops.length - 1, lim = H - 34; i >= 0; i--) { tops[i] = Math.min(tops[i], lim); lim = tops[i] - 36; } for (let i = 0, lim = 0; i < tops.length; i++) { tops[i] = Math.max(tops[i], lim); lim = tops[i] + 36; } lab = lab.replace(/@(\d+)@/g, (_, i) => tops[+i].toFixed(1));
    plot.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><defs>${OUT.map(([key, , c]) => `<linearGradient id="f-${key}" x1="0" x2="1"><stop offset="0" style="stop-color:var(${c});stop-opacity:.34"/><stop offset="1" style="stop-color:var(${c});stop-opacity:.88"/></linearGradient>`).join("")}</defs>${g}</svg><div class="flow-in" style="top:${(y0 + (s.rev * k) / 2 - 18).toFixed(1)}px;width:${x0 - 20}px"><b>${mil(s.rev)}</b><small>Sales</small></div>${busy ? `<div class="flow-in" style="top:${Math.min(H - 36, y0 + (s.rev + s.extra) * k + 4).toFixed(1)}px;width:${x0 - 8}px"><b>${mil(s.extra)}</b><small>${s.net < 0 ? "Money it lost" : "Other income"}</small></div>` : ""}${lab}`;
  };
  const words = () => { const { e, s } = all[at], was = all[at - 1]?.s; line.innerHTML = `In the year to ${new Date(e).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })} ${r.n} sold <b>${mil(s.rev)}</b> and ${s.net < 0 ? `lost <b>${mil(-s.net)}</b>` : `kept <b>${Math.round((s.net / s.rev) * 100)} cents</b> of every dollar`}${was && was.net > 0 && s.net > 0 ? Math.round((was.net / was.rev) * 100) === Math.round((s.net / s.rev) * 100) ? ", the same as the year before" : `, against ${Math.round((was.net / was.rev) * 100)} the year before` : ""}.`; years.querySelectorAll("button").forEach((b, i) => b.classList.toggle("on", i === at)); years.setAttribute("aria-valuenow", String(at)); years.setAttribute("aria-valuetext", line.textContent!); };
  const to = (i: number) => {
    if (i === at) return; at = i; words(); const a = { ...now }, b = all[i].s, t0 = performance.now(), still = matchMedia("(prefers-reduced-motion: reduce)").matches; cancelAnimationFrame(raf);
    const step = (t: number) => { const u = still ? 1 : Math.min(1, Math.max(0, t - t0) / 300), q = 1 - (1 - u) ** 4; for (const k of Object.keys(b) as (keyof Split)[]) now[k] = a[k] + (b[k] - a[k]) * q; draw(); if (u < 1) raf = requestAnimationFrame(step); }; now = { ...a }; step(still ? t0 : performance.now());
  };
  let down = false; const pick = (e: PointerEvent) => { const b = years.getBoundingClientRect(); to(Math.max(0, Math.min(all.length - 1, Math.floor(((e.clientX - b.left) / b.width) * all.length)))); };
  years.addEventListener("pointerdown", (e) => { down = true; years.setPointerCapture(e.pointerId); pick(e); }); years.addEventListener("pointermove", (e) => { if (down) pick(e); }); years.addEventListener("pointerup", () => { down = false; }); years.addEventListener("pointercancel", () => { down = false; });
  years.addEventListener("keydown", (e) => { const n = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[e.key]; if (n !== undefined) { e.preventDefault(); to(Math.max(0, Math.min(all.length - 1, n))); } });
  plot.addEventListener("pointerover", (e) => { const k = (e.target as Element).closest<HTMLElement>("[data-k]")?.dataset.k; plot.querySelectorAll<HTMLElement>("[data-k]").forEach((x) => x.classList.toggle("dim", !!k && x.dataset.k !== k)); }); plot.addEventListener("pointerleave", () => plot.querySelectorAll(".dim").forEach((x) => x.classList.remove("dim")));
  now = { ...now }; words(); const fit = () => { const w = plot.clientWidth; if (w && w !== W) { W = w; draw(); } }, ro = resized(fit); fit(); ro.observe(plot); return () => { ro.disconnect(); cancelAnimationFrame(raf); };
}
