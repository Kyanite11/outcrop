import type { Page } from "../main";
import { addDays, between, closeDay, dayOf, find, num, rows, today, type Row } from "../db";
import { chg, count, dLong, dShort, dYear, esc, pct, plural, usd } from "../fmt";
import { Range, layerColor, loadFolio, myPart, track, type Track } from "../folio";
import { reasonsHtml, tradeBox } from "../forms";
import { RANGES } from "../chart";
import { $, Table, box, dir, empty, icon, move, seg, segPick, spark, who, type TCol } from "../parts";
import { val } from "../metrics";
import { S, check, holdings, mine, type Holding } from "../store";
import { heatmap } from "../map";

export const sampleBar = () => (S.sample && S.trades.length ? `<div class="sample">${icon("info")}<p>This is a sample portfolio with made-up trades, so you can look around. The prices and company numbers in it are the reported ones.</p><button type="button" class="btn" data-clear-sample>${S.kept?.trades.length ? "Back to my own" : "Start my own"}</button></div>` : "");
/** The big picture on top of Home and Portfolio. */
export function hero(el: HTMLElement, tall: boolean) {
  let r = sessionStorage.getItem("range") ?? "1y", t: Track, mode = "value";
  el.innerHTML = `<div class="sky"><div class="hero-top"><div><p class="hero-name">${S.sample ? "Sample portfolio" : "Your portfolio"}</p><p class="hero-sum"><b></b></p><p class="hero-chg"></p></div><div class="hero-right">${seg("range", RANGES.filter((x) => x[0] !== "1w").map((x) => [x[0], x[1]]), r, "Period", "glass")}</div></div><div class="hero-range" aria-label="What the portfolio was worth, one layer for every company"></div><div class="hero-days"></div></div>`;
  const plot = $(".hero-range", el), sum = $(".hero-sum b", el), note = $(".hero-chg", el); void mode;
  const rg = new Range(plot, (s) => show(s?.i ?? null, s?.layer ?? null), tall ? 300 : 250);
  const show = (i: number | null, l: number | null) => {
    const n = t.days.length - 1, k = i ?? n; if (n < 0) return; const p = l != null ? rg.parts[l] : null;
    sum.textContent = usd(p ? p.v[k] : t.total[k], p && p.v[k] < 1000 ? 2 : 0);
    if (p) { note.innerHTML = `<span class="on-sky">${esc(p.r.n)}, ${pct(p.v[k] / t.total[k], 0)} of everything on ${dShort(dayOf(t.days[k]))}</span>`; return; }
    const g = t.total[k] - t.total[0] - (t.put[k] - t.put[0]), base = t.total[0] + Math.max(0, t.put[k] - t.put[0]);
    note.innerHTML = `<span class="sky-pill ${dir(g)}">${g < 0 ? "−" : "+"}${usd(Math.abs(g), 0)}${base > 0 ? ` (${chg(g / base)})` : ""}</span><span class="on-sky">${i == null ? `in this period, up to ${dShort(dayOf(t.days[n]))}` : `by ${dYear(dayOf(t.days[k]))}`}</span>`;
  };
  const load = () => { const last = num(closeDay!), d = RANGES.find((x) => x[0] === r)![2], from = d < 0 ? num(`${Math.floor(last / 1e4) - 1}-12-27`) : num(addDays(dayOf(last), -d)); t = track(from); rg.set(t); show(null, null); if (t.days.length === 1) $(".hero-days", el).innerHTML = `<span>From ${dYear(dayOf(t.days[0]))}. The layers start to move with the next price.</span>`; else if (t.days.length) $(".hero-days", el).innerHTML = `<span>${dYear(dayOf(t.days[0]))}</span><span>${dYear(dayOf(t.days[t.days.length - 1]))}</span>`; };
  el.addEventListener("click", (e) => { const v = segPick(e, "range"); if (v) { r = v; sessionStorage.setItem("range", v); load(); } });
  load(); return { range: rg, destroy: () => rg.destroy() };
}
export const portfolio: Page = (root, c) => {
  let stop: (() => void)[] = [], dead = false, tab = c.params.get("v") ?? "holdings"; const hs = holdings();
  if (!S.trades.length) { root.innerHTML = `<div class="page-head"><h1>Portfolio</h1></div>${empty("portfolio", "No trades yet", "Record shares you own, or pretend you bought some. The price fills itself in from the closing price of that day, and everything stays in this browser.", `<button type="button" class="btn main" data-first>Add your first trade</button><button type="button" class="btn" data-show-sample>Show the sample portfolio</button>`)}`; $("[data-first]", root).addEventListener("click", () => tradeBox()); return { title: "Portfolio" }; }
  root.innerHTML = `${sampleBar()}<div class="hero"></div><div class="facts"></div><div class="tabs-line">${seg("tab", [["holdings", "Holdings"], ["split", "How it’s spread"], ["reasons", "Reasons"]], tab, "Part of the portfolio", "line")}<div class="right"><a class="btn" href="#/history?v=trades">${icon("history")}All trades</a><button type="button" class="btn" data-csv>${icon("get")}Save as CSV</button></div></div><div class="tab-body"></div>`;
  const cost = hs.reduce((a, h) => a + h.cost, 0), worth = hs.reduce((a, h) => a + (h.value ?? 0), 0); let rg: Range | null = null, t: Track | null = null;
  const facts = () => { const part = myPart(), b = t?.bench.at(-1), made = hs.reduce((a, h) => a + h.made, 0), pe = part.net > 0 ? worth / part.net : null; $(".facts", root).innerHTML = [["Paid in", usd(cost, 0), ""], ["Gain", `${worth - cost < 0 ? "−" : "+"}${usd(Math.abs(worth - cost), 0)}`, chg((worth - cost) / cost), dir(worth - cost)], ["In an S&P 500 fund", b != null ? usd(b, 0) : "–", b != null ? `${worth >= b ? "You’re ahead by" : "You’re behind by"} ${usd(Math.abs(worth - b), 0)}` : ""], ["Kept for you", usd(part.net, 0), pe ? `You pay ${pe.toFixed(1)} years of profit` : ""], ["Dividends in a year", usd(part.div, 0), pct(part.div / worth, 2)], ...(made ? [["From shares you sold", `${made < 0 ? "−" : "+"}${usd(Math.abs(made), 0)}`, ""]] : [])].map(([n, v, s, d]) => `<div class="fact"><span>${n}</span><b class="${d ?? ""}">${v}</b><small>${s}</small></div>`).join(""); };
  const cols: TCol<Holding>[] = [
    { k: "n", name: "Company", left: true, sort: (h) => h.r.n, cell: (h) => `<i class="layer" style="background:${layerColor(Math.max(0, hs.indexOf(h)), hs.length)}"></i>${who(h.r)}` }, { k: "shares", name: "Shares", sort: (h) => h.shares, cell: (h) => count(+h.shares.toFixed(2)) }, { k: "p", name: "Price", sort: (h) => h.r.p, cell: (h) => usd(h.r.p) },
    { k: "value", name: "Worth", sort: (h) => h.value, cell: (h) => `<b>${usd(h.value, 0)}</b><small>${pct((h.value ?? 0) / worth, 0)}</small>`, cls: "two" }, { k: "gain", name: "Gain", sort: (h) => h.gain, cell: (h) => `<span class="${dir(h.gain)}">${h.gain == null ? "–" : `${h.gain < 0 ? "−" : "+"}${usd(Math.abs(h.gain), 0)}`}</span><small>${chg(h.gain == null ? null : h.gain / h.cost)}</small>`, cls: "two" }, { k: "d21", name: "1 month", term: "d21", sort: (h) => h.r.d21, cell: (h) => move(h.r.d21) }, { k: "spark", name: "Six months", cell: (h) => spark(h.r), cls: "sp" },
    { k: "why", name: "Reasons", sort: (h) => S.reasons.filter((x) => x.t === h.r.t && check(x) === false).length, cell: (h) => { const l = S.reasons.filter((x) => x.t === h.r.t), ok = l.filter((x) => check(x)).length; return l.length ? `<span class="tag ${ok === l.length ? "up" : "down"}">${l.length === 1 ? (ok ? "True" : "Not true anymore") : `${ok} of ${l.length} true`}</span>` : `<button type="button" class="small" data-reason="${h.r.t}">Add one</button>`; } }, { k: "do", name: "", cls: "tight", cell: (h) => `<button type="button" class="icon" data-trade="${h.r.t}" aria-label="Add a trade" data-tip="Add a trade">${icon("plus")}</button>` }];
  const body = $(".tab-body", root), clear = () => { stop.forEach((f) => f()); stop = []; };
  const draw = () => {
    clear(); body.innerHTML = "";
    if (tab === "holdings") { const el = document.createElement("div"); el.className = "tbl holdings"; body.append(el); const tb = new Table(el, cols, hs, "value", true, { href: (h) => `#/c/${h.r.t}` }); stop.push(() => tb.destroy()); el.addEventListener("pointerover", (e) => { const tr = (e.target as Element).closest<HTMLElement>("tr[data-href]"); if (tr) rg?.point(rg.parts.findIndex((p) => `#/c/${p.r.t}` === tr.dataset.href)); }); el.addEventListener("pointerleave", () => rg?.point(null)); }
    else if (tab === "split") {
      const by = new Map<string, number>(); for (const h of hs) by.set(h.r.s, (by.get(h.r.s) ?? 0) + (h.value ?? 0)); const l = [...by].sort((a, b) => b[1] - a[1]), top = hs[0], mkt = rows.reduce((a, r) => a + (r.cap ?? 0), 0);
      body.innerHTML = `<div class="grid even">${box("By kind of business", `<ul class="spread">${l.map(([n, v], i) => { const m = rows.reduce((a, r) => a + (r.s === n ? r.cap ?? 0 : 0), 0) / mkt; return `<li><span>${n}</span><b>${pct(v / worth, 0)}</b><i><u style="width:${(v / worth) * 100}%;background:${layerColor(i, l.length)}"></u><em style="left:${m * 100}%" data-tip="${pct(m, 0)} of all US companies in the app"></em></i></li>`; }).join("")}</ul><p class="quiet">The small line shows how much of the whole US market that kind of business is.</p>`)}${box("By company", `<div class="map folio"></div>`, { note: "Color is the last month" })}</div>${box("What stands out", `<ul class="says"><li>${icon("info")}<p><b>${esc(top.r.n)}</b> is ${pct((top.value ?? 0) / worth, 0)} of the portfolio. If its price fell by half, everything together would fall ${pct((top.value ?? 0) / worth / 2, 0)}.</p></li><li>${icon("info")}<p>${plural(hs.filter((h) => (val(h.r, "spare") ?? 1) < 0).length, "company", "companies")} of ${hs.length} ${hs.filter((h) => (val(h.r, "spare") ?? 1) < 0).length === 1 ? "has" : "have"} more debt than cash.</p></li><li>${icon("info")}<p>${plural(hs.filter((h) => (h.r.net ?? 0) > 0).length, "company", "companies")} of ${hs.length} made a profit in the last 12 months.</p></li></ul>`)}`;
      stop.push(heatmap($(".map", body), hs.map((h) => ({ ...h.r, cap: h.value })).filter((r) => r.cap), "d21", 300, { group: false }));
    } else if (tab === "reasons") { const ts = [...new Set(S.reasons.map((x) => x.t))].map(find).filter((r): r is Row => !!r); body.innerHTML = ts.length ? `<div class="cards">${ts.map((r) => { const l = S.reasons.filter((x) => x.t === r.t); return `<section class="box">${`<header><a href="#/c/${r.t}">${who(r)}</a><div class="right"><button type="button" class="small" data-reason="${r.t}">Add</button></div></header>`}${reasonsHtml(l)}</section>`; }).join("")}</div>` : empty("target", "No reasons yet", "A reason is something that has to stay true for you to keep a company, like “sales grow more than 10% a year”. Open a company and press R to add one."); }
  };
  root.addEventListener("click", (e) => {
    const v = segPick(e, "tab"); if (v) { tab = v; c.keep({ v: v === "holdings" ? "" : v }); draw(); } const t2 = e.target as Element;
    if (t2.closest("[data-csv]")) saveFile("portfolio.csv", ["Company,Ticker,Shares,Paid,Price,Worth,Gain", ...hs.map((h) => [`"${h.r.n}"`, h.r.t, h.shares, h.cost.toFixed(2), h.r.p, h.value?.toFixed(2), h.gain?.toFixed(2)].join(","))].join("\n"));
  });
  void loadFolio().then(() => { if (dead) return; const h = hero($(".hero", root), true); rg = h.range; t = track(); facts(); draw(); });
  return { title: "Portfolio", destroy: () => { dead = true; clear(); rg?.destroy(); } };
};
export function saveFile(name: string, text: string, type = "text/csv") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
void [between, dLong, mine, today];
