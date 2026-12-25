import { clearNotes, dumpNotes, restoreNotes } from "../notes";
import type { Page } from "../main";
import { shortcuts } from "../main";
import { builtDay, closeDay, find, rows, today } from "../db";
import { count, dYear, esc } from "../fmt";
import { METRICS } from "../metrics";
import { $, box, dialog, icon, key, mark, seg, segPick, toast, touch } from "../parts";
import { openSearch } from "../search";
import { S, replaceAll, reset, save } from "../store";
import { saveFile } from "./money";

const GROUPS: [string, string[]][] = [["The price", ["p", "cap", "d21", "off"]], ["What it costs for what you get", ["pe", "ps", "pf", "pb", "dy", "by"]], ["The business", ["rev", "g", "g3", "gm", "om", "nm", "net", "eps"]], ["How safe it is", ["free", "cash", "debt", "spare", "roe"]]];
export const learn: Page = (root, c) => {
  let r = find(S.recent[0]) ?? find("COST") ?? rows[0];
  const draw = () => {
    root.innerHTML = `<div class="page-head"><h1>What the words mean</h1><p>Each one explained with the numbers of <button type="button" class="swap">${mark(r, 20)}<b>${esc(r.n)}</b>${icon("down")}</button></p></div>${GROUPS.map(([t, ks]) => `<h2 class="group">${t}</h2><div class="words">${ks.map((k) => { const m = METRICS.find((x) => x.k === k)!, v = m.get(r), all = rows.map((x) => m.get(x)).filter((x): x is number => x != null).sort((a, b) => a - b), at = v == null ? null : all.filter((x) => x < v).length / all.length; return `<article id="w-${k}"${c.params.get("w") === k ? ' class="hit-word"' : ""}><h3>${m.name}</h3><p>${m.about}</p><div class="word-now"><b>${m.show(v)}</b>${at == null ? "" : `<span class="scale" data-tip="Higher than ${Math.round(at * 100)} of 100 companies"><i style="left:${at * 100}%"></i></span><small>higher than ${Math.round(at * 100)}% of companies</small>`}</div><a href="#/screener?by=${k}&dir=-1&x=${k}" class="small">See every company by this</a></article>`; }).join("")}</div>`).join("")}`;
    $(".swap", root).addEventListener("click", () => openSearch({ hint: "Explain with which company?", pick: (x) => { r = x; draw(); } }));
  };
  draw(); const w = c.params.get("w"); if (w) requestAnimationFrame(() => $(`#w-${w}`, root)?.scrollIntoView({ block: "center" }));
  return { title: "What the words mean" };
};
export const settings: Page = (root) => {
  root.innerHTML = `<div class="page-head"><h1>Settings</h1></div><div class="narrow">${box("Look", `<div class="set"><span>Light or dark</span>${seg("theme", [["light", "Light"], ["dark", "Dark"], ["auto", touch ? "Same as my device" : "Same as my computer"]], S.theme, "Light or dark")}</div>`)}
    ${box("Your data", `<p class="quiet">Trades, lists, reasons, notes and alerts are saved in this browser and nowhere else. If you clear your browser they’re gone, so save a copy now and then.</p><div class="set"><span>Save a copy</span><button type="button" class="btn" data-export>${icon("get")}Save file</button></div><div class="set"><span>Bring back a copy</span><label class="btn">${icon("put")}Choose file<input type="file" accept="application/json" class="hidden" data-import></label></div><div class="set"><span>${S.sample ? "The sample portfolio is on" : "Look around with a sample portfolio. Yours is kept"}</span>${S.sample ? `<button type="button" class="btn" data-clear-sample>${S.kept?.trades.length ? "Back to my own" : "Turn it off"}</button>` : `<button type="button" class="btn" data-show-sample>Show the sample</button>`}</div><div class="set"><span>Start over</span><button type="button" class="btn danger" data-reset>Delete everything</button></div>`)}
    ${touch ? "" : box("Keyboard", `<div class="set"><span>Every shortcut</span><button type="button" class="btn" data-keys>Show ${key("?")}</button></div>`)}
    ${box("Where the numbers come from", `<dl class="kv"><div><dt>Companies</dt><dd>${count(rows.length)}</dd></div><div><dt>Numbers renewed</dt><dd>${dYear(builtDay)}</dd></div><div><dt>Newest closing price</dt><dd>${closeDay ? dYear(closeDay) : "–"}</dd></div></dl><p class="quiet">Company numbers are the ones they file with the SEC, the US stock market regulator. Closing prices come from files the SEC publishes twice a month, so they are two to four weeks old. Live prices and headlines on company pages come from TradingView. Dates of coming reports are estimates from last year’s dates. Nothing here is advice to buy or sell.</p>`)}</div>`;
  root.addEventListener("click", (e) => { const t = e.target as Element, v = segPick(e, "theme"); if (v) { S.theme = v as "light"; save("theme"); } if (t.closest("[data-keys]")) shortcuts(); if (t.closest("[data-export]")) void dumpNotes().then((n) => saveFile(`outcrop-${today()}.json`, JSON.stringify({ ...S, kept_notes: n }, null, 1), "application/json"));
    if (t.closest("[data-reset]")) { const d = dialog("Delete everything?", `<p class="lead">This removes your trades, lists, reasons, notes and alerts from this browser. It can’t be undone unless you saved a copy.</p><footer><button type="button" class="btn" data-close>Keep them</button><button type="button" class="btn danger" data-yes>Delete everything</button></footer>`, { cls: "form" }); $("[data-yes]", d).addEventListener("click", () => { d.close(); reset(); void clearNotes().then(() => { location.hash = "#/"; location.reload(); }); }); } });
  $<HTMLInputElement>("[data-import]", root).addEventListener("change", async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; try { const j = JSON.parse(await f.text()); if (j?.v !== 2 || !Array.isArray(j.trades)) throw 0; const { kept_notes: n, ...rest } = j; replaceAll(rest); if (n) await restoreNotes(n); toast("Your copy is back"); } catch { toast("That file isn’t a copy made by this app"); } });
  return { title: "Settings" };
};
