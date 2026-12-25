import { closeDay, closeOn, detail, find, num, priceLine, splitSince, today, type Detail, type Row } from "./db";
import { dYear, esc, pct, usd } from "./fmt";
import { METRICS, metric } from "./metrics";
import { $, dialog, icon, seg, segPick, toast, who } from "./parts";
import { openSearch } from "./search";
import { CLAIMS, S, check, claimText, hold, id, save, splitsOf, type List, type Reason, type Trade } from "./store";

const foot = (label: string) => `<footer><p class="bad" role="alert"></p><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn main">${label}</button></footer>`;

/** Records a trade. The price fills itself in from the closing price of that day. */
export function tradeBox(r?: Row, old?: Trade) {
  if (!r && !old) { openSearch({ hint: "Which company?", pick: (x) => tradeBox(x) }); return; }
  let side: "buy" | "sell" = old?.side ?? "buy", d: Detail | null = null, typed = !!old, row = r ?? (old ? find(old.t) : undefined);
  const w = dialog(old ? "Change this trade" : "Add a trade", `<form novalidate><button type="button" class="choose">${row ? who(row) : `<span class="quiet">Choose a company</span>`}${icon("down")}</button>${seg("side", [["buy", "Bought"], ["sell", "Sold"]], side, "Bought or sold", "wide")}
    <div class="two"><label>Shares<input name="n" type="text" inputmode="decimal" autocomplete="off" value="${old?.shares ?? ""}" placeholder="10"></label><label>Date<input name="d" type="date" max="${today()}" value="${old?.date ?? closeDay ?? today()}"></label></div>
    <label>Price of one share<input name="p" type="text" inputmode="decimal" autocomplete="off" value="${old?.price ?? ""}" placeholder="0.00"></label><p class="hint"></p><div class="total"><span>Total</span><b>–</b></div>${foot(old ? "Save trade" : "Add trade")}</form>`, { cls: "form" });
  const f = $<HTMLFormElement>("form", w), inp = (k: string) => f.elements.namedItem(k) as HTMLInputElement, n = (k: string) => { const v = parseFloat(inp(k).value.replace(/[$,\s]/g, "")); return isFinite(v) ? v : null; }, bad = $(".bad", f);
  const total = () => { const a = n("n"), b = n("p"); $(".total b", f).textContent = a && b ? usd(a * b) : "–"; bad.textContent = ""; };
  const price = () => {
    const h = $(".hint", f); if (!row || !d) { h.textContent = ""; return; } const l = priceLine(d), day = inp("d").value, c = l && day ? closeOn(l, num(day)) : null;
    if (c == null) { h.textContent = "The price files have nothing for that day, so type the price you paid."; return; }
    const was = c * splitSince(d, day); if (!typed) inp("p").value = was.toFixed(2); h.textContent = `It closed at ${usd(was)} around then. Change the price if you paid something else.`; total();
  };
  const load = () => { if (row) { const x = row; void detail(x).then((y) => { if (x === row) { d = y; splitsOf.set(x.t, y.splits); price(); } }); } };
  f.addEventListener("click", (e) => { const s = segPick(e, "side"); if (s) side = s as "buy"; if ((e.target as Element).closest(".choose")) openSearch({ hint: "Which company?", pick: (x) => { row = x; d = null; typed = false; $(".choose", f).innerHTML = who(x) + icon("down"); load(); inp("n").focus(); } }); });
  inp("p").addEventListener("input", () => { typed = true; total(); }); inp("n").addEventListener("input", total); inp("d").addEventListener("change", price);
  f.addEventListener("submit", (e) => {
    e.preventDefault(); const shares = n("n"), p = n("p"), date = inp("d").value;
    const say = (t: string, k?: string) => { bad.textContent = t; if (k) inp(k).focus(); };
    if (!row) return say("Choose a company first."); if (!shares || shares <= 0) return say("Enter how many shares.", "n"); if (!date || date > today()) return say("Pick a day up to today.", "d"); if (!p || p <= 0) return say("Enter the price of one share.", "p");
    if (side === "sell" && !old && shares > (hold(row.t)?.shares ?? 0) + 1e-6) return say(`You have ${+(hold(row.t)?.shares ?? 0).toFixed(4)} shares to sell.`, "n");
    if (S.sample) { S.sample = false; S.trades = []; S.reasons = []; toast("The sample portfolio is gone. This one is yours."); }
    const t: Trade = { id: old?.id ?? id(), t: row.t, side, shares, price: p, date }; S.trades = old ? S.trades.map((x) => (x.id === old.id ? t : x)) : [...S.trades, t]; w.close(); save("trades"); toast(`${side === "buy" ? "Bought" : "Sold"} ${shares} ${row.t} recorded`);
  });
  load(); if (row) inp("n").focus();
}

export const reasonsHtml = (list: Reason[], co = false) => `<ul class="reasons">${list.map((x) => { const r = find(x.t)!, ok = check(x), m = metric(x.k), v = m.get(r); return `<li class="${ok == null ? "none" : ok ? "ok" : "broke"}">${icon(ok == null ? "info" : ok ? "check" : "close")}<span><b>${esc(claimText(x))}</b><small>${co ? `<a href="#/c/${r.t}">${esc(r.n)}</a>` : ""}${v == null ? "The reports don’t say" : `${m.kind === "share" && Math.abs(v - x.v) < 0.0005 ? pct(v, 2) : m.show(v)} now`}</small></span><button type="button" class="icon" data-dropreason="${x.id}" aria-label="Remove this reason">${icon("close")}</button></li>`; }).join("")}</ul>`;
/** What a person could say about this company, with limits a little below where it stands today. */
export function claimsFor(r: Row) {
  const near = (c: (typeof CLAIMS)[number]) => { const now = metric(c.k).get(r); if (now == null) return null; if (c.k === "spare" || c.k === "free") return c.v; const kind = metric(c.k).kind, s = c.op === ">" ? 0.7 : 1.3, x = now * s; return kind === "share" ? Math.max(0, Math.round(x * 100) / 100) : kind === "times" ? Math.max(5, Math.round(x)) : x; };
  return CLAIMS.map((c) => ({ ...c, v: near(c) })).filter((c): c is typeof c & { v: number } => c.v != null);
}
export function addReason(r: Row, k: string, op: ">" | "<", v: number) { const x: Reason = { id: id(), t: r.t, k, op, v, made: today(), was: metric(k).get(r) }; S.reasons.push(x); save("reasons"); toast(`Reason added for ${r.n}`, () => { S.reasons = S.reasons.filter((y) => y !== x); save("reasons"); }); }
export function reasonBox(r: Row) {
  if (!r) return; let k = "g", op: ">" | "<" = ">", v = 0; const list = claimsFor(r), own = !!hold(r.t);
  const w = dialog(own ? `Why did you buy ${esc(r.n)}?` : `What would make you buy ${esc(r.n)}?`, `<form novalidate><p class="lead">Pick what matters most to you. The app looks the number up again after every new report, and tells you on Home if it isn’t true anymore.</p><div class="claims">${list.map((c, i) => `<button type="button" data-c="${i}"><b>${c.text}</b><small>${claimText({ ...c, id: "", t: r.t, made: "", was: null })}</small><i>${metric(c.k).show(metric(c.k).get(r))} now</i></button>`).join("")}</div>
    <fieldset class="own"><legend>Or set your own</legend><select name="k" aria-label="Measure">${METRICS.filter((m) => m.get(r) != null && !["p", "d5", "d21", "ytd", "y1", "off", "cash", "debt"].includes(m.k)).map((m) => `<option value="${m.k}">${m.name}</option>`).join("")}</select><select name="op" aria-label="Above or below"><option value=">">stays above</option><option value="<">stays below</option></select><span class="unit"><input name="v" type="text" inputmode="decimal" aria-label="Limit" autocomplete="off"><i></i></span></fieldset>${foot("Add reason")}</form>`, { cls: "form mid" });
  const f = $<HTMLFormElement>("form", w), el = (n: string) => f.elements.namedItem(n) as HTMLInputElement;
  const show = () => { const m = metric(k); el("k").value = k; el("op").value = op; el("v").value = String(+(v * m.unit).toFixed(2)); $(".unit i", f).textContent = m.suffix; f.querySelectorAll<HTMLElement>("[data-c]").forEach((b) => { const c = list[+b.dataset.c!]; b.setAttribute("aria-pressed", String(c.k === k && c.op === op && Math.abs(c.v - v) < 1e-9)); }); };
  if (list[0]) ({ k, op, v } = list[0]); show();
  f.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-c]"); if (b) { ({ k, op, v } = list[+b.dataset.c!]); show(); } });
  el("k").addEventListener("change", () => { k = el("k").value; v = (metric(k).get(r) ?? 0) * 0.8; if (metric(k).kind === "share") v = Math.round(v * 100) / 100; show(); }); el("op").addEventListener("change", () => { op = el("op").value as ">"; show(); });
  f.addEventListener("submit", (e) => { e.preventDefault(); const x = parseFloat(el("v").value.replace(/[$,%\s]/g, "").replace("−", "-")); if (!isFinite(x)) { $(".bad", f).textContent = "Enter a number for the limit."; el("v").focus(); return; } const m = metric(k); w.close(); addReason(r, k, op, x / m.unit); });
}
export function alertBox(r: Row) {
  if (!r) return; const w = dialog(`Price alert for ${esc(r.n)}`, `<form novalidate><p class="lead">${r.p == null ? "There’s no price for this company in the files." : `It closed at ${usd(r.p)} on ${dYear(closeDay!)}.`} The app checks when you open it and the prices have been renewed. It can’t reach you while it’s closed.</p><div class="two"><label>Tell me when it’s<select name="op"><option value="<">below</option><option value=">">above</option></select></label><label>Price<input name="v" type="text" inputmode="decimal" autocomplete="off" value="${r.p ? (r.p * 0.9).toFixed(r.p > 50 ? 0 : 2) : ""}"></label></div><div class="quick">${[-0.2, -0.1, 0.1, 0.2].map((x) => `<button type="button" class="btn" data-x="${x}">${x < 0 ? "−" : "+"}${Math.abs(x * 100)}%</button>`).join("")}</div>${foot("Set alert")}</form>`, { cls: "form" });
  const f = $<HTMLFormElement>("form", w), el = (n: string) => f.elements.namedItem(n) as HTMLInputElement; el("v").select();
  f.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-x]"); if (b && r.p) { const x = +b.dataset.x!; el("op").value = x < 0 ? "<" : ">"; el("v").value = (r.p * (1 + x)).toFixed(2); } });
  f.addEventListener("submit", (e) => { e.preventDefault(); const v = parseFloat(el("v").value.replace(/[$,\s]/g, "")); if (!v || v <= 0) { $(".bad", f).textContent = "Enter a price."; return; } S.alerts.push({ id: id(), t: r.t, op: el("op").value as ">", v, made: today() }); w.close(); save("alerts"); toast(`Alert set for ${r.n}`); });
}
/** Writes on the right panel when it's open, and on the notes page when it isn't. */
export function openNote(r?: Row) {
  const f = r && document.querySelector<HTMLElement>(`.side [data-jot="${CSS.escape(r.t)}"]`); if (f && f.offsetParent && f.getBoundingClientRect().left < innerWidth - 40) { f.click(); return; } location.hash = `#/notes/new${r ? `?co=${r.t}` : ""}`;
}
export function listBox(l?: List) {
  const w = dialog(l ? "Rename this list" : "New watchlist", `<form novalidate><label>Name<input name="n" type="text" maxlength="40" autocomplete="off" value="${l ? esc(l.name) : ""}" placeholder="Companies I use every day"></label>${foot(l ? "Save name" : "Create list")}</form>`, { cls: "form" }), f = $<HTMLFormElement>("form", w), i = f.elements.namedItem("n") as HTMLInputElement; i.focus();
  f.addEventListener("submit", (e) => { e.preventDefault(); const v = i.value.trim(); if (!v) { $(".bad", f).textContent = "Give the list a name."; return; } if (l) l.name = v; else { const n = { id: id(), name: v, items: [] }; S.lists.push(n); S.list = n.id; } w.close(); save("lists"); if (!l) location.hash = `#/lists/${S.list}`; });
}
