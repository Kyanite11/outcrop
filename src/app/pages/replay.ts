import type { Page } from "../main";
import { accnUrl, find, num } from "../db";
import { PriceChart } from "../chart";
import { chg, dLong, dMonth, dShort, dYear, esc, mil, pct, plural, usd } from "../fmt";
import { $, Table, box, dialog, dir, icon, mark, move, out, seg, segPick, toast, who, type TCol, resized } from "../parts";
import { MONEY, buy, choices, co, fresh, fund, holds, keepRun, known, lastWeek, loadReplay, measure, open, others, pe, readRun, sell, step, weekDay, whyText, worth, type Buy, type Co, type Event, type Run, type Why } from "../replay";

const money = (v: number) => usd(v, 0), more = (v: number) => `${v < 0 ? "−" : "+"}${money(Math.abs(v))}`;
const whole = (v: number | null) => (v != null && Math.abs(v) < 0.005 ? "0%" : chg(v, 0));
/** Without a number of years, either there was no profit or the reports don’t give a share count that fits. */
const none = (x: Co, w: number) => ((known(x, w)[6] ?? 0) > 0 ? "–" : "no profit");
const shown = (k: "g" | "nm" | "pe", v: number | null) => (v == null ? "no profit" : k === "pe" ? `${v.toFixed(0)} years` : pct(v, 0));

/** Every week around a dial. The bars are your money, the line is the same money in a fund. */
class Dial {
  private W = 0; private at: number | null = null; private ro: ResizeObserver; private run!: Run; private all: number[] = []; private r0 = 0; private r1 = 0; private max = 1;
  constructor(private el: HTMLElement, private read: (w: number | null) => void, private unit: (v: number) => void) {
    el.tabIndex = 0; el.setAttribute("role", "img");
    this.W = Math.min(el.clientWidth, 500); this.ro = resized(() => { const w = Math.min(el.clientWidth, 500); if (w && w !== this.W) { this.W = w; this.draw(); } }); this.ro.observe(el);
    const go = (e: PointerEvent) => { const b = $("svg", el)?.getBoundingClientRect(); if (!b) return; const x = e.clientX - b.left - this.W / 2, y = e.clientY - b.top - this.W / 2, d = Math.hypot(x, y); if (d < this.r0 - 22 || d > this.r1 + 24) { this.show(null); return; } let a = (Math.atan2(y, x) * 180) / Math.PI - 135; if (a < -45) a += 360; this.show(Math.max(0, Math.min(this.run.w, Math.round((a / 270) * lastWeek())))); };
    el.addEventListener("pointermove", go); el.addEventListener("pointerdown", go); el.addEventListener("pointerleave", () => this.show(null)); el.addEventListener("blur", () => this.show(null));
    el.addEventListener("keydown", (e) => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const w = (this.at ?? this.run.w) + (e.key === "ArrowRight" ? 1 : -1); this.show(Math.max(0, Math.min(this.run.w, w))); });
  }
  private p(w: number, r: number) { const a = ((135 + (w / lastWeek()) * 270) * Math.PI) / 180, m = this.W / 2; return `${(m + Math.cos(a) * r).toFixed(1)} ${(m + Math.sin(a) * r).toFixed(1)}`; }
  private arc(r: number, a: number, b: number) { return `M${this.p(a, r)}A${r.toFixed(1)} ${r.toFixed(1)} 0 ${((b - a) / lastWeek()) * 270 > 180 ? 1 : 0} 1 ${this.p(b, r)}`; }
  set(run: Run) { this.run = run; this.all = Array.from({ length: run.w + 1 }, (_, w) => worth(run, w).all); this.at = null; this.draw(); }
  private draw() {
    const W = this.W, n = lastWeek(); if (!W || !this.run) return; const r1 = (this.r1 = W / 2 - 24), r0 = (this.r0 = r1 * 0.63), funds = this.all.map((_, w) => fund(w));
    const top = (this.max = Math.max(...this.all, ...funds) * 1.06), R = (v: number) => r0 + (v / top) * (r1 - r0), raw = top / 5, e = 10 ** Math.floor(Math.log10(raw)), unit = [1, 2.5, 5, 10].map((x) => x * e).find((x) => x >= raw)!;
    let bars = "", rest = "", dots = "", years = "", cuts = ""; const wide = Math.max(1.8, ((270 / n) * Math.PI * r0) / 180 - 1.4);
    this.all.forEach((v, w) => { bars += `<path data-w="${w}" class="${v >= funds[w] - 0.5 ? "over" : "under"}${w === this.run.w ? " new" : ""}" d="M${this.p(w, r0)}L${this.p(w, R(v))}"/>`; });
    for (let w = this.run.w + 1; w <= n; w++) rest += `M${this.p(w, r0)}L${this.p(w, r1)}`;
    for (let v = unit; v < top; v += unit) cuts += this.arc(R(v), -0.6, n + 0.6);
    const said = new Map<number, boolean>(); for (const b of this.run.buys) for (const r of co(b.t)!.r) if (r[0] > b.w && r[0] <= (b.sold?.w ?? this.run.w)) said.set(r[0], said.get(r[0]) || b.broke === r[0]);
    for (const [w, bad] of said) { const [x, y] = this.p(w, r0 - 9).split(" "); dots += `<circle cx="${x}" cy="${y}" r="${bad ? 3.6 : 2.2}" class="${bad ? "bad" : ""}"/>`; }
    for (const y of [2024, 2025, 2026]) { let w = 0; while (w < n && weekDay(w) < `${y}-01-01`) w++; const [x, yy] = this.p(w, r1 + 13).split(" "); const e = +x < W * 0.4, f = +x > W * 0.6; years += `<text x="${e ? Math.max(42, +x) : f ? Math.min(W - 42, +x) : x}" y="${+yy + 4}" text-anchor="${e ? "end" : f ? "start" : "middle"}">${y}</text>`; }
    this.el.innerHTML = `<svg width="${W}" height="${Math.round(W * 0.87)}" aria-hidden="true"><path class="rest" d="${rest}" style="stroke-width:${wide}"/><g class="weeks" style="stroke-width:${wide}">${bars}</g><path class="cuts" d="${cuts}"/>${this.run.w > 1 ? `<path class="fund" d="M${funds.map((v, w) => this.p(w, R(v))).join("L")}"/>` : ""}<g class="said">${dots}</g><g class="years">${years}</g><circle class="hand" r="5" hidden/></svg>`;
    this.el.parentElement!.style.setProperty("--d", `${W}px`); this.el.setAttribute("aria-label", `Week ${this.run.w + 1} of ${n + 1}. You have ${money(this.all[this.run.w])}, a fund would have ${money(funds[this.run.w])}. Arrow keys read earlier weeks.`);
    this.unit(unit);
  }
  show(w: number | null) {
    if (w === this.at) return; this.at = w; const h = $<SVGCircleElement>(".hand", this.el); if (!h) return; this.el.classList.toggle("reading", w != null); this.el.querySelector("path.on")?.classList.remove("on");
    if (w == null) h.setAttribute("hidden", ""); else { const [x, y] = this.p(w, this.r0 + (this.all[w] / this.max) * (this.r1 - this.r0)).split(" "); h.removeAttribute("hidden"); h.setAttribute("cx", x); h.setAttribute("cy", y); this.el.querySelector(`path[data-w="${w}"]`)?.classList.add("on"); }
    this.read(w);
  }
  destroy() { this.ro.disconnect(); }
}

export const replay: Page = (root, c) => {
  let run: Run, dead = false, timer = 0, dial: Dial | null = null, table: Table<Co> | null = null, news: Event[] = [], pc: PriceChart | null = null; const letters = new Map<string, string>();
  root.innerHTML = `<div class="skeleton tall"></div>`;
  const hidden = () => !!run.blind && run.w < lastWeek(), row = (t: string) => find(t)!;
  // With the names hidden, a company is its line of business and a number, so nobody can buy with hindsight.
  const name = (t: string) => (hidden() ? letters.get(t)! : esc(row(t).n)), badge = (t: string, z = 32) => (hidden() ? `<i class="mark blank" style="--z:${z}px" aria-hidden="true">${letters.get(t)!.split(" ").at(-1)}</i>` : mark(row(t), z));
  const person = (t: string, sub: string, z = 32) => (hidden() ? `<span class="who">${badge(t, z)}<span><b>${name(t)}</b><small>${esc(sub)}</small></span></span>` : who(row(t), sub, z));

  const words = (w: number | null) => {
    const k = w ?? run.w, v = worth(run, k), f = fund(k), d = v.all - f, on = run.buys.some((b) => b.w <= k);
    $(".rp-mid", root).innerHTML = `<p class="when">${dYear(weekDay(k))}</p><p class="sum">${money(v.all)}</p><p class="than">${on ? `<b class="${dir(Math.abs(d) < 0.5 ? 0 : d)}">${Math.abs(d) < 0.5 ? "Level with" : `${money(Math.abs(d))} ${d > 0 ? "ahead of" : "behind"}`}</b> an S&amp;P 500 fund` : `In an S&amp;P 500 fund it would be ${money(f)}`}</p>`;
  };
  const reasonLine = (b: Buy, w = run.w) => { if (!b.why) return `<small>No reason given</small>`; const ok = holds(b, w); return `<small class="${b.broke != null ? "down" : ok ? "up" : ""}">${icon(b.broke != null ? "close" : "check")}${whyText(b.why)}${b.broke != null ? `. Not true since ${dMonth(weekDay(b.broke))}` : ""}</small>`; };
  const mineHtml = () => {
    const v = worth(run, run.w), by = new Map<string, Buy[]>(); for (const b of open(run)) by.set(b.t, [...(by.get(b.t) ?? []), b]);
    return `<section class="rp-mine"><header><h2>What you hold</h2></header>${by.size ? `<ul>${[...by].map(([t, l]) => { const now = l.reduce((a, b) => a + b.shares * co(t)!.p[run.w], 0), paid = l.reduce((a, b) => a + b.shares * b.price, 0), why = l.find((b) => b.broke != null) ?? l.find((b) => b.why) ?? l[0]; return `<li><button type="button" class="hold" data-co="${t}">${badge(t, 34)}<span class="t"><b>${name(t)}</b>${reasonLine(why)}</span><span class="val"><b>${money(now)}</b>${move(now / paid - 1)}</span></button></li>`; }).join("")}</ul>` : `<p class="quiet pad">Nothing yet. Pick a company from the list and give a reason for it.</p>`}<dl class="kv pad"><div><dt>Money left</dt><dd>${money(v.cash)}</dd></div><div><dt>In companies</dt><dd>${money(v.inv)}</dd></div></dl></section>`;
  };
  const repText = (e: Extract<Event, { kind: "report" }>) => { const [, end, , rev, qg, , nm] = e.rep; return `Sales in the quarter to ${dMonth(end)} were ${mil(rev)}${qg == null ? "" : `, ${pct(Math.abs(qg), 0)} ${qg < 0 ? "less" : "more"} than a year before`}.${nm == null ? "" : ` It ${nm < 0 ? `loses ${pct(-nm, 0)}` : `keeps ${pct(nm, 0)}`} of each dollar over 12 months.`}`; };
  const card = (e: Event) => {
    if (e.kind === "fall") return `<article class="ev hit">${person(e.t, "Price")}<p>The price fell ${pct(-e.by, 0)} in a week. No new report came out with it.</p><div class="do"><button type="button" class="btn" data-co="${e.t}">Look at it</button></div></article>`;
    const l = open(run).filter((b) => b.t === e.t && b.why && b.why.k !== "pe"), b = e.broke ?? l[0], now = b?.why ? measure(co(e.t)!, run.w, b.why.k) : null;
    return `<article class="ev ${e.broke ? "hit" : ""}">${person(e.t, `Reported on ${dShort(e.rep[2])}`)}<p>${repText(e)}</p>${b?.why ? `<p class="why ${e.broke ? "down" : "up"}">${icon(e.broke ? "close" : "check")}<span>${e.broke ? "Your reason isn’t true anymore" : b.broke != null ? "This stopped being true earlier" : "Your reason is still true"}: ${whyText(b.why).toLowerCase()}. Now ${b.why.k !== "pe" && now != null && Math.abs(now - b.why.v) < 0.01 ? pct(now, 1) : shown(b.why.k, now)}.</span></p>` : ""}<div class="do">${e.broke ? `<button type="button" class="btn main" data-sell="${e.t}">Sell it</button><button type="button" class="btn" data-keep>Keep it</button>` : ""}${hidden() ? "" : out(accnUrl(row(e.t), e.rep[8]), "Read the report", "small")}</div></article>`;
  };
  const result = () => {
    const v = worth(run, run.w).all, f = fund(run.w), withWhy = run.buys.filter((b) => b.why), broke = withWhy.filter((b) => b.broke != null), after = broke.map((b) => { const p = co(b.t)!.p; return p[run.w] / p[b.broke!] - 1; }), avg = after.length ? after.reduce((a, x) => a + x, 0) / after.length : null, best = [...run.buys].map((b) => ({ b, g: (b.sold?.price ?? co(b.t)!.p[run.w]) / b.price - 1 })).sort((a, b) => b.g - a.g);
    return `<h2>${run.buys.length ? (v >= f ? `You beat the S&P 500 by ${money(v - f)}` : `The S&P 500 beat you by ${money(f - v)}`) : "Three years passed without a purchase"}</h2><p>Your ${money(MONEY)} became ${money(v)}. In an S&P 500 fund it would be ${money(f)}.</p>${best.length ? `<ul class="says"><li>${icon("check")}<p>Best purchase: <b>${name(best[0].b.t)}</b>, ${chg(best[0].g, 0)}.${best.length > 1 ? ` Worst: <b>${name(best.at(-1)!.b.t)}</b>, ${chg(best.at(-1)!.g, 0)}.` : ""}</p></li>${withWhy.length ? `<li>${icon("target")}<p>${withWhy.length - broke.length} of your ${plural(withWhy.length, "reason")} stayed true.${avg == null ? "" : after.length === 1 ? ` The other one was for ${name(broke[0].t)}, and its price changed by ${chg(avg, 0)} after that.` : ` After a reason stopped being true, the price changed by ${chg(avg, 0)} on average.`}</p></li>` : ""}</ul>` : ""}<div class="do"><button type="button" class="btn main" data-again>Play again</button></div>`;
  };
  const nowHtml = () => {
    if (run.w >= lastWeek()) return result();
    if (!run.w && !run.buys.length) return `<h2>It’s ${dLong(weekDay(0))}</h2><p>You have ${money(MONEY)} of pretend money and the next three years ahead of you. The prices and reports are the ones that happened, and you only see what was out by then.</p><ol class="rp-steps"><li><b>Buy a few companies</b><span>Pick them from the list below, and choose a reason for each one.</span></li><li><b>Let time run</b><span>New reports come in when they did back then. If one says your reason isn’t true anymore, the game stops and asks what you want to do.</span></li><li><b>See how you did</b><span>In November 2026 you find out if you have more than an S&P 500 fund would have, and which reasons lasted.</span></li></ol><label class="tick"><input type="checkbox" data-blind${run.blind ? " checked" : ""}><span><b>Hide the company names</b><small>You’d judge the business by its numbers, without knowing how the story went.</small></span></label>`;
    const o = others(run, news.length > 1 ? 2 : 4), h = news.length ? news.map(card).join("") : "";
    return `<h2>${news.some((e) => e.kind === "report" && e.broke) ? "A reason isn’t true anymore" : news.length ? "News about what you hold" : open(run).length ? "A quiet week for your companies" : "You don’t own anything yet"}</h2>${h}${o.length ? `<h3>${news.length ? "Others that reported" : "Reported this week"}</h3><ul class="others">${o.map(({ c: x, x: r }) => `<li><button type="button" data-co="${x.t}">${badge(x.t, 28)}<span class="t">${name(x.t)}</span><span class="quiet">Sales</span>${move(r[4], whole(r[4]))}</button></li>`).join("")}</ul>` : ""}`;
  };
  const side = () => c.panel(mineHtml());
  const draw = () => {
    dial!.set(run); words(null); $(".rp-now", root).innerHTML = nowHtml(); $(".rp-small", root).innerHTML = mineHtml(); side();
    const end = run.w >= lastWeek(); for (const b of root.querySelectorAll<HTMLButtonElement>(".rp-go button")) b.disabled = end; $("[data-again]", root).hidden = !run.w && !run.buys.length; $(".rp-key", root).innerHTML = `<span><i class="over"></i>Your money, ahead</span><span><i class="under"></i>Behind</span><span><i class="line"></i>In the S&P 500</span><span class="unit"></span>`; tile(); list();
  };
  const list = () => {
    const w = run.w, cols: TCol<Co>[] = [
      { k: "n", name: "Company", left: true, sort: (x) => name(x.t), cell: (x) => person(x.t, hidden() ? row(x.t).s : row(x.t).i || row(x.t).s) },
      { k: "rev", name: "Quarter’s sales", sort: (x) => known(x, w)[3], cell: (x) => mil(known(x, w)[3]) }, { k: "g", name: "Growth", sort: (x) => known(x, w)[5], cell: (x) => move(known(x, w)[5], whole(known(x, w)[5])) }, { k: "nm", name: "Kept", sort: (x) => known(x, w)[6], cell: (x) => pct(known(x, w)[6], 0) },
      { k: "pe", name: "Years of profit", sort: (x) => pe(x, w), cell: (x) => { const v = pe(x, w); return v == null ? `<span class="quiet">${none(x, w)}</span>` : v.toFixed(0); } }, { k: "m", name: "3 months", sort: (x) => (w > 0 ? x.p[w] / x.p[Math.max(0, w - 13)] - 1 : 0), cell: (x) => (w > 0 ? move(x.p[w] / x.p[Math.max(0, w - 13)] - 1, whole(x.p[w] / x.p[Math.max(0, w - 13)] - 1)) : "–") }, { k: "p", name: "Price", sort: (x) => x.p[w], cell: (x) => usd(x.p[w]) }];
    const q = $<HTMLInputElement>(".rp-find input", root).value.trim().toLowerCase(), s = $<HTMLSelectElement>(".rp-find select", root).value, by = table?.by ?? "rev", down = table?.down ?? true; table?.destroy(); const el = $(".rp-list", root); el.innerHTML = "";
    const l = cos.filter((x) => (!s || row(x.t).s === s) && (!q || (hidden() ? letters.get(x.t)!.toLowerCase().includes(q) : row(x.t).n.toLowerCase().includes(q) || x.t.toLowerCase().startsWith(q))));
    const holder = document.createElement("div"); holder.className = "tbl"; el.append(holder); table = new Table(holder, cols, l, by, down, { key: (x) => x.t, step: 25 });
  };
  let cos: Co[] = [], unit = 0; const tile = () => { const u = root.querySelector(".rp-key .unit"); if (u && unit) u.textContent = `One tile is ${money(unit)}`; };

  const go = () => { news = step(run); draw(); return news.some((e) => e.kind === "fall" || e.broke) || run.w >= lastWeek(); };
  const stop = () => { clearInterval(timer); timer = 0; const b = root.querySelector("[data-play]"); if (b) b.innerHTML = `${icon("play")}Let time run`; };
  const play = () => { if (timer) { stop(); return; } $("[data-play]", root).innerHTML = `${icon("pause")}Stop`; timer = window.setInterval(() => { if (document.hidden || document.querySelector("dialog[open]")) return; if (go()) stop(); }, 420); };

  const sheet = (t: string) => {
    stop(); const x = co(t)!, w = run.w, l = choices(x, w), r = known(x, w), v = pe(x, w), mine = open(run).filter((b) => b.t === t), have = worth(run, w).cash, end = w >= lastWeek(); let pick: Why = l[0].why, part = Math.min(have, 2500);
    const d = dialog(name(t), `<p class="lead">${hidden() ? esc(row(t).s) : esc(row(t).i || row(t).s)}, as it looked on ${dLong(weekDay(w))}.</p>${w > 2 ? `<div class="rp-chart"></div>` : ""}<dl class="rp-facts"><div><dt>Price</dt><dd>${usd(x.p[w])}</dd></div><div><dt>Sales growth</dt><dd>${chg(r[5], 0)}</dd></div><div><dt>Kept of each dollar</dt><dd>${pct(r[6], 0)}</dd></div><div><dt>Years of profit</dt><dd>${v == null ? none(x, w) : v.toFixed(0)}</dd></div></dl><p class="fine">From the report filed on ${dYear(r[2])}.${w > 0 ? ` The price is ${chg(x.p[w] / x.p[0] - 1, 0)} since ${dMonth(weekDay(0))}.` : ""}</p>
      ${mine.length ? `<div class="rp-have"><span>You hold <b>${money(mine.reduce((a, b) => a + b.shares * x.p[w], 0))}</b></span>${end ? "" : `<button type="button" class="btn" data-sellnow>Sell it all</button>`}</div>` : ""}
      ${end ? "" : have < 1 ? `<p class="quiet">There’s no money left. Sell something first.</p>` : `<h3>Why buy it?</h3><div class="claims one">${l.map((o, i) => `<button type="button" data-y="${i}" aria-pressed="${!i}"><b>${whyText(o.why)}</b><small>${o.why ? `It’s ${shown(o.why.k, o.now)} now` : "Nothing gets checked"}</small></button>`).join("")}</div><h3>How much?</h3>${seg("amt", [1000, 2500, 5000].filter((a) => a < have).map((a) => [String(a), money(a)] as [string, string]).concat([[String(have), `All ${money(have)}`]]), String(part), "Amount", "wide")}<footer><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn main" data-buy>Buy for ${money(part)}</button></footer>`}`, { cls: "mid rp-sheet", onClose: () => { pc?.destroy(); pc = null; } });
    if (w > 2) { pc = new PriceChart($(".rp-chart", d), undefined, 170); pc.set([{ l: { d: Array.from({ length: w + 1 }, (_, i) => num(weekDay(i))), p: x.p.slice(0, w + 1) }, name: name(t), color: "var(--accent)" }], { flags: x.r.filter((y) => y[0] > 0 && y[0] <= w).map((y) => ({ day: num(weekDay(y[0])), text: `Reported on ${dYear(y[2])}`, kind: "report" as const })) }); }
    d.addEventListener("click", (e) => {
      const el = e.target as Element, y = el.closest<HTMLElement>("[data-y]"), a = segPick(e, "amt"); if (y) { pick = l[+y.dataset.y!].why; d.querySelectorAll("[data-y]").forEach((b) => b.setAttribute("aria-pressed", String(b === y))); } if (a) { part = +a; $("[data-buy]", d).textContent = `Buy for ${money(part)}`; }
      if (el.closest("[data-buy]")) { buy(run, t, part, pick); d.close(); draw(); toast(`Bought ${money(part)} of ${hidden() ? name(t) : row(t).n}`); } if (el.closest("[data-sellnow]")) { d.close(); sold(t); }
    });
  };
  const sold = (t: string) => { const mine = open(run).filter((b) => b.t === t), got = mine.reduce((a, b) => a + b.shares * co(t)!.p[run.w], 0), paid = mine.reduce((a, b) => a + b.shares * b.price, 0); sell(run, t); news = news.filter((e) => e.t !== t); draw(); toast(`Sold for ${money(got)}, ${more(got - paid)}`); };

  void loadReplay().then((d) => {
    if (dead) return; cos = d.cos.filter((x) => find(x.t)); run = readRun(); const seen = new Map<string, number>(); for (const x of [...cos].sort((a, b) => (a.t < b.t ? -1 : 1))) { const k = row(x.t).i || row(x.t).s, n = (seen.get(k) ?? 0) + 1; seen.set(k, n); letters.set(x.t, `${esc(k)} ${n}`); }
    root.innerHTML = `<div class="page-head"><h1>The longer game</h1><p>Three years, one week at a time, with pretend money</p><div class="right"><button type="button" class="btn" data-again hidden>Start over</button><button type="button" class="btn" data-how>How it works</button></div></div>
      <div class="rp"><section class="rp-left window"><div class="rp-dial"></div><div class="rp-mid" aria-live="polite"></div><div class="rp-go"><button type="button" class="btn" data-week>${icon("right")}One week</button><button type="button" class="btn main" data-play>${icon("play")}Let time run</button></div><p class="rp-key"></p></section><section class="rp-now"></section></div><div class="rp-small"></div>
      <div class="rp-find"><h2>Companies you can buy</h2><label class="find">${icon("search")}<input type="text" placeholder="Name or ticker" aria-label="Find a company" autocomplete="off" spellcheck="false"></label><select aria-label="Kind of business"><option value="">Every kind of business</option>${[...new Set(cos.map((x) => row(x.t).s))].sort().map((s) => `<option>${esc(s)}</option>`).join("")}</select></div><div class="rp-list"></div>`;
    dial = new Dial($(".rp-dial", root), (w) => words(w), (v) => { unit = v; tile(); }); $(".rp-find input", root).addEventListener("input", list); $(".rp-find select", root).addEventListener("change", list); draw();
  }).catch(() => { root.innerHTML = box("The replay didn’t load", `<p class="quiet">Its prices and reports couldn’t be fetched. Check the connection and open the page again.</p>`); });

  const click = (e: MouseEvent) => {
    const t = e.target as Element, q = (s: string) => t.closest<HTMLElement>(s); if (!run) return;
    if (q("[data-week]")) { stop(); go(); } if (q("[data-play]")) play(); if (q("[data-sell]")) sold(q("[data-sell]")!.dataset.sell!); if (q("[data-keep]")) { news = news.filter((x) => !(x.kind === "report" && x.broke)); draw(); play(); }
    if (q("[data-co]")) sheet(q("[data-co]")!.dataset.co!); const tr = q(".rp-list tr[data-key]"); if (tr) sheet(tr.dataset.key!);
    if (q("[data-again]")) { stop(); const old = run; run = { ...fresh(), blind: old.blind }; keepRun(run); news = []; draw(); toast("Back to November 2023", () => { run = old; keepRun(run); draw(); }); }
    if (q("[data-how]")) dialog("How it works", `<div class="rp-how"><p><b>Prices</b> are closing prices at the end of each week, from the SEC’s files, adjusted for share splits. Dividends, fees and taxes are left out, for you and for the S&P 500 fund.</p><p><b>Reports</b> show up in the week they were filed. The amounts are the ones companies give today, so a number that was corrected later shows the corrected value.</p><p><b>Companies</b> are ${cos.length} of the 520 largest today. Companies that shrank or disappeared since 2023 are missing, so it’s easier to beat the S&P 500 here than it was.</p><p><b>Names</b> can be hidden at the start. Then you only see the kind of business and its numbers until the end.</p><p>Nothing here is advice, and nothing is bought. It’s all kept in this browser.</p></div>`, { cls: "mid" });
  };
  const change = (e: globalThis.Event) => { const b = (e.target as Element).closest<HTMLInputElement>("[data-blind]"); if (b) { run.blind = b.checked; keepRun(run); draw(); } };
  root.addEventListener("click", click); root.addEventListener("change", change); const sideEl = $(".side"); sideEl.addEventListener("click", click);
  return { title: "The longer game", solo: true, destroy: () => { dead = true; clearInterval(timer); dial?.destroy(); table?.destroy(); pc?.destroy(); sideEl.removeEventListener("click", click); } };
};
