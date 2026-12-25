import type { Page } from "../main";
import { addDays, find, today, type Row } from "../db";
import { chg, count, dDay, dShort, dYear, date, esc, plural, usd } from "../fmt";
import { tradeBox } from "../forms";
import { openSearch } from "../search";
import { $, dir, empty, icon, mark, seg, segPick, toast } from "../parts";
import { N, aboutOf, textOf, titleOf } from "../notes";
import { S, claimText, factor, on, save, type Trade } from "../store";
import { sampleBar, saveFile } from "./money";

/** Everything a person did in the app, newest first. Trades stand on the day they were made, the rest on the day it was written down. */
type Kind = "trades" | "plans" | "notes" | "lists";
export interface Act { at: string; kind: Kind; ic: string; r?: Row; title: string; sub: string; val?: string; valSub?: string; href?: string; trade?: Trade }
const local = (iso: string) => { if (iso.length === 10) return iso; const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const signed = (v: number) => `${v < 0 ? "−" : "+"}${usd(Math.abs(v), 0)}`;
/** What every sale made against the average price paid, the way the portfolio counts it. */
function sales() {
  const have = new Map<string, { n: number; c: number }>(), made = new Map<string, number>();
  for (const x of [...S.trades].sort((a, b) => (a.date < b.date ? -1 : 1))) { const h = have.get(x.t) ?? { n: 0, c: 0 }; have.set(x.t, h); const n = x.shares * factor(x.t, x.date), sum = x.shares * x.price; if (x.side === "buy") { h.n += n; h.c += sum; } else { const p = Math.min(1, h.n ? n / h.n : 0), c = h.c * p; made.set(x.id, sum - c); h.c -= c; h.n = Math.max(0, h.n - n); } } return made;
}
export function acts(): Act[] {
  const made = sales(), out: Act[] = [];
  for (const x of S.trades) { const r = find(x.t), sum = x.shares * x.price, now = r?.p == null ? null : r.p * x.shares * factor(x.t, x.date) - sum, g = x.side === "buy" ? now : made.get(x.id) ?? null; out.push({ at: x.date, kind: "trades", ic: x.side === "buy" ? "plus" : "swap", r, title: `${x.side === "buy" ? "Bought" : "Sold"} ${plural(x.shares, "share")} of ${r?.n ?? x.t}`, sub: `${usd(x.price)} each`, val: usd(sum, 0), valSub: g == null ? "" : `<span class="${dir(g)}">${signed(g)}</span> ${x.side === "buy" ? "since then" : "made"}`, href: `#/c/${x.t}`, trade: x }); }
  for (const x of S.reasons) { const r = find(x.t); if (r) out.push({ at: x.made, kind: "plans", ic: "target", r, title: `Wrote down a reason to own ${r.n}`, sub: claimText(x), href: `#/c/${x.t}` }); }
  for (const x of S.alerts) { const r = find(x.t); if (r) out.push({ at: x.made, kind: "plans", ic: "bell", r, title: `Set a price alert for ${r.n}`, sub: `When it’s ${x.op === ">" ? "above" : "below"} ${usd(x.v)}`, href: `#/c/${x.t}` }); }
  for (const n of N) out.push({ at: n.made, kind: "notes", ic: "note", r: aboutOf(n)[0], title: `Wrote “${titleOf(n)}”`, sub: n.title.trim() ? textOf(n).slice(0, 120) : "", href: `#/notes/${n.id}` });
  for (const x of S.log) { const r = find(x.t); out.push({ at: x.at, kind: x.k, ic: x.k === "lists" ? "lists" : x.k === "notes" ? "note" : x.gone ? "trash" : "edit", r, title: x.title, sub: x.sub ?? "", href: r ? `#/c/${r.t}` : x.k === "lists" ? "#/lists" : undefined }); }
  const t = (a: Act) => (a.at.length === 10 ? `${a.at}T00` : new Date(a.at).toISOString().replace(/^.{10}/, local(a.at))); return out.sort((a, b) => (t(a) < t(b) ? 1 : -1));
}
export const actRow = (a: Act, tools = false) => { const d = local(a.at); return `<li><${a.href ? `a href="${a.href}"` : "div"} class="act"><time datetime="${d}"><b>${dShort(d)}</b><small>${dDay(d)}</small></time>${a.r ? `<span class="act-ic">${mark(a.r, 34)}<i>${icon(a.ic)}</i></span>` : `<span class="act-ic alone">${icon(a.ic)}</span>`}<span class="act-t"><b>${esc(a.title)}</b>${a.sub ? `<small>${esc(a.sub)}</small>` : ""}</span>${a.val ? `<span class="act-v"><b>${a.val}</b><small>${a.valSub}</small></span>` : ""}</${a.href ? "a" : "div"}>${tools && a.trade ? `<span class="act-do"><button type="button" class="icon" data-edit="${a.trade.id}" aria-label="Change this trade" data-tip="Change">${icon("edit")}</button><button type="button" class="icon" data-del="${a.trade.id}" aria-label="Remove this trade" data-tip="Remove">${icon("trash")}</button></span>` : ""}</li>`; };

export const history: Page = (root, c) => {
  let kind = c.params.get("v") ?? "all", max = 80; const only = () => find(c.now().get("t") ?? "");
  root.innerHTML = `${sampleBar()}<div class="page-head"><h1>History</h1><p>Everything you did in the app, newest first</p><div class="right"><button type="button" class="btn" data-csv>${icon("get")}Save as CSV</button><button type="button" class="btn main" data-new-trade>${icon("plus")}Add a trade</button></div></div>
    <div class="tabs-line">${seg("kind", [["all", "Everything"], ["trades", "Trades"], ["plans", "Reasons and alerts"], ["notes", "Notes"], ["lists", "Lists"]], kind, "What to show", "line")}<div class="right hs-co"></div></div><div class="hs"></div>`;
  const el = $(".hs", root);
  const draw = () => {
    const co = only(), l = acts().filter((a) => (kind === "all" || a.kind === kind) && (!co || a.r === co)), now = today(), year = now.slice(0, 4); $(".hs-co", root).innerHTML = co ? `<span class="chip on">${mark(co, 18)}<span>${esc(co.n)}</span><button type="button" class="x" data-any aria-label="Show every company">${icon("close")}</button></span>` : `<button type="button" class="small" data-one>One company</button>`;
    const groups: [string, Act[]][] = []; for (const a of l.slice(0, max)) { const d = local(a.at), g = d === now ? "Today" : d === addDays(now, -1) ? "Yesterday" : date(d, d.slice(0, 4) === year ? { month: "long" } : { month: "long", year: "numeric" }); if (groups.at(-1)?.[0] !== g) groups.push([g, []]); groups.at(-1)![1].push(a); }
    const tr = l.filter((a) => a.trade), sum = (s: string) => tr.reduce((x, a) => (a.trade!.side === s ? x + a.trade!.shares * a.trade!.price : x), 0), made = sales(), won = tr.reduce((x, a) => x + (made.get(a.trade!.id) ?? 0), 0);
    el.innerHTML = `${kind === "trades" && tr.length ? `<div class="facts">${[["Trades", count(tr.length), `since ${dYear(tr.at(-1)!.at)}`, ""], ["Spent on shares", usd(sum("buy"), 0), "", ""], ["Received for shares", usd(sum("sell"), 0), "", ""], ["Made on sales", tr.some((a) => a.trade!.side === "sell") ? signed(won) : "–", tr.some((a) => a.trade!.side === "sell") ? "against the average price paid" : "nothing sold yet", won ? dir(won) : ""]].map(([n, v, s, d]) => `<div class="fact"><span>${n}</span><b class="${d}">${v}</b><small>${s}</small></div>`).join("")}</div>` : ""}<section class="hs-g">${groups.map(([g, x]) => `<h2>${g}</h2><ul>${x.map((a) => actRow(a, true)).join("")}</ul>`).join("") || empty("history", co ? `Nothing about ${esc(co.n)} yet` : "Nothing here yet", { all: "Trades, reasons, alerts, notes and changes to your lists show up here by themselves.", trades: "Record shares you own, or pretend you bought some.", plans: "Reasons and price alerts are on every company’s page, on the right.", notes: "Notes you write show up here.", lists: "Companies you add to a list or take off it show up here." }[kind] ?? "", kind === "notes" ? `<a class="btn main" href="#/notes/new">${icon("plus")}New note</a>` : kind === "lists" || kind === "plans" ? "" : `<button type="button" class="btn main" data-new-trade>${icon("plus")}Add a trade</button>`)}</section>${l.length > max ? `<button type="button" class="btn wide" data-further>Show older</button>` : ""}`;
  };
  root.addEventListener("click", (e) => {
    const t = e.target as Element, v = segPick(e, "kind"), ed = t.closest<HTMLElement>("[data-edit]"), de = t.closest<HTMLElement>("[data-del]"); if (v) { kind = v; max = 80; c.keep({ v: v === "all" ? "" : v }); draw(); }
    if (ed) tradeBox(undefined, S.trades.find((x) => x.id === ed.dataset.edit)); if (de) { const x = S.trades.find((y) => y.id === de.dataset.del)!; S.trades = S.trades.filter((y) => y !== x); save("trades"); toast("Trade removed", () => { S.trades.push(x); save("trades"); }); }
    if (t.closest("[data-new-trade]")) tradeBox(only()); if (t.closest("[data-further]")) { max += 200; draw(); } if (t.closest("[data-any]")) { c.keep({ t: "" }); draw(); } if (t.closest("[data-one]")) openSearch({ hint: "Which company?", pick: (r) => { c.keep({ t: r.t }); draw(); } });
    if (t.closest("[data-csv]")) { const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`, co = only(), l = acts().filter((a) => (kind === "all" || a.kind === kind) && (!co || a.r === co)); saveFile("history.csv", ["Date,What,Details,Ticker,Shares,Price,Total", ...l.map((a) => [local(a.at), q(a.title), q(a.sub), a.r?.t ?? "", a.trade?.shares ?? "", a.trade?.price ?? "", a.trade ? (a.trade.shares * a.trade.price).toFixed(2) : ""].join(","))].join("\n")); }
  });
  draw(); const off = on((w) => { if (w !== "view" && w !== "theme" && w !== "home") draw(); }); return { title: "History", destroy: off, turn: (p) => { kind = p.get("v") ?? "all"; for (const b of root.querySelectorAll<HTMLElement>("[data-seg=kind]")) b.setAttribute("aria-checked", String(b.dataset.v === kind)); draw(); return true; } };
};
void chg;
