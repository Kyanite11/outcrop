import { find, rankOf, rows, type Row } from "./db";
import { ask, askLink, filter, limitWords } from "./ask";
import { count, esc, mil } from "./fmt";
import { METRICS } from "./metrics";
import { $, $$, icon, key, mark, move, spark } from "./parts";
import { S, mine } from "./store";
import { findNotes, textOf, titleOf } from "./notes";

const PLACES: [string, string, string, string][] = [["Home", "", "home", ""], ["Portfolio", "portfolio", "portfolio", "holdings shares"], ["History", "history", "history", "trades transactions activity log"], ["Notes", "notes", "note", "write journal"], ["Watchlists", "lists", "lists", "following"], ["Explore", "explore", "explore", "every company dots picture"], ["Markets", "markets", "markets", "map heatmap gainers losers sectors"], ["Screener", "screener", "screener", "filter find"], ["Calendar", "calendar", "calendar", "earnings reports dates"], ["Filings", "filings", "filings", "news 10-k 10-q 8-k"], ["Compare", "compare", "compare", "versus"], ["What the words mean", "learn", "learn", "glossary help"], ["Settings", "settings", "settings", "backup export theme dark"], ["Design system", "system", "system", "colors type"]];
interface Hit { html: string; go: () => void }
/** Companies whose ticker or name starts with what was typed, the biggest first. */
export function match(q: string, n = 8): Row[] {
  const s = q.trim().toLowerCase(); if (!s) return []; const out: [number, Row][] = [];
  for (const r of rows) { const t = r.t.toLowerCase(), nm = r.n.toLowerCase(); let v = -1; if (t === s) v = 0; else if (nm === s) v = 0.5; else if (nm.startsWith(s)) v = 1; else if (t.startsWith(s)) v = 1.6; else if (nm.includes(` ${s}`)) v = 2; else if (s.length > 2 && nm.includes(s)) v = 3; if (v >= 0) out.push([v * 900 + rankOf(r), r]); }
  return out.sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
}
interface Options { pick?: (r: Row) => void; hint?: string }
/** Fills a list with what fits the text in a field. Keys and the mouse choose from it. Returns what fills it again. */
function finder(input: HTMLInputElement, box: HTMLElement, o: Options, done: () => void): () => void {
  let hits: Hit[] = [], at = 0, px = 0, py = 0;
  const to = (h: string) => { location.hash = h; }, co = (r: Row): Hit => ({ html: `${mark(r, 30)}<span class="t"><b>${esc(r.n)}</b><small>${r.t}<i>${esc(r.s)}</i></small></span>${spark(r, 60, 24)}<span class="n"><b>${mil(r.cap)}</b>${move(r.d21)}</span>`, go: () => (o.pick ? o.pick(r) : to(`#/c/${r.t}`)) });
  const fill = () => {
    const q = input.value.trim(), groups: [string, Hit[]][] = [];
    if (!q) { const rec = S.recent.map(find).filter((r): r is Row => !!r).slice(0, 5); if (rec.length) groups.push(["Looked at lately", rec.map(co)]); const l = mine().filter((r) => !rec.includes(r)).slice(0, o.pick ? 8 : 5); if (l.length) groups.push(["You follow", l.map(co)]); if (!o.pick) groups.push(["Pages", PLACES.slice(1, 9).map((p) => ({ html: `${icon(p[2])}<span class="t"><b>${p[0]}</b></span>`, go: () => to(`#/${p[1]}`) }))]); }
    else {
      const vs = o.pick ? null : /^(.+?)\s+(?:vs\.?|versus|against|or|and)\s+(.+)$/i.exec(q); if (vs) { const a = match(vs[1], 1)[0], b = match(vs[2], 1)[0]; if (a && b && a !== b) groups.push(["Compare", [{ html: `${mark(a, 30)}${mark(b, 30)}<span class="t"><b>${esc(a.n)} and ${esc(b.n)}</b><small>Side by side</small></span>`, go: () => to(`#/compare/${a.t},${b.t}`) }]]); }
      const cos = match(q, o.pick ? 12 : 7), exact = cos.length && (cos[0].t.toLowerCase() === q.toLowerCase() || cos[0].n.toLowerCase().startsWith(q.toLowerCase()));
      const a = o.pick ? null : ask(q), scr: Hit[] = []; if (a?.known && (q.includes(" ") || !exact)) { const words = [a.i, ...a.s, ...Object.entries(a.f).map(([k, v]) => limitWords(k, v))].filter(Boolean); scr.push({ html: `${icon("screener")}<span class="t"><b>${words.map((w) => esc(w[0].toUpperCase() + w.slice(1))).join(", ") || "All companies"}</b><small>Show in the screener</small></span><span class="n"><b>${count(filter(a.f, a.s, a.i).length)}</b><small>companies</small></span>`, go: () => to(askLink(a)) }); }
      if (scr.length && !exact) groups.push(["Companies that fit", scr]); if (cos.length) groups.push(["Companies", cos.map(co)]); if (scr.length && exact) groups.push(["Companies that fit", scr]);
      if (!o.pick) { const s = q.toLowerCase(), pl = PLACES.filter((p) => `${p[0]} ${p[3]}`.toLowerCase().includes(s)), w = METRICS.filter((m) => `${m.name} ${m.short}`.toLowerCase().includes(s)).slice(0, 3); const nt = s.length > 1 ? findNotes(s).slice(0, 4) : []; if (nt.length) groups.push(["Your notes", nt.map((n) => ({ html: `${icon("note")}<span class="t"><b>${esc(titleOf(n))}</b><small>${esc(textOf(n).slice(0, 90))}</small></span>`, go: () => to(`#/notes/${n.id}`) }))]); if (pl.length) groups.push(["Pages", pl.map((p) => ({ html: `${icon(p[2])}<span class="t"><b>${p[0]}</b></span>`, go: () => to(`#/${p[1]}`) }))]); if (w.length) groups.push(["Words", w.map((m) => ({ html: `${icon("learn")}<span class="t"><b>${m.name}</b><small>${m.about}</small></span>`, go: () => to(`#/learn?w=${m.k}`) }))]); }
    }
    hits = groups.flatMap((g) => g[1]); at = 0; let i = 0;
    box.innerHTML = groups.map(([t, h]) => `<h3>${t}</h3>${h.map((x) => `<div class="hit" role="option" id="${box.id}-${i}" data-i="${i++}">${x.html}</div>`).join("")}`).join("") || `<p class="quiet pad">Nothing called “${esc(q)}”. The app has companies that file with the SEC and trade in the US.</p>`; box.scrollTop = 0; sel();
  };
  const sel = () => { $$(".hit", box).forEach((x, i) => { x.setAttribute("aria-selected", String(i === at)); if (i === at) { x.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", x.id); } }); };
  const run = (i: number) => { const h = hits[i]; if (!h) return; done(); h.go(); };
  input.addEventListener("input", fill);
  input.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(1, hits.length); sel(); } else if (e.key === "Enter") { e.preventDefault(); run(at); } });
  box.addEventListener("pointermove", (e) => { if (e.clientX === px && e.clientY === py) return; px = e.clientX; py = e.clientY; const h = (e.target as Element).closest<HTMLElement>(".hit"); if (h && +h.dataset.i! !== at) { at = +h.dataset.i!; $$(".hit", box).forEach((x, i) => x.setAttribute("aria-selected", String(i === at))); } });
  box.addEventListener("click", (e) => { const h = (e.target as Element).closest<HTMLElement>(".hit"); if (h) run(+h.dataset.i!); });
  return fill;
}
const feet = (pick: boolean) => `<footer><span>${key("↑")}${key("↓")} to move</span><span>${key("↵")} to open</span>${pick ? "" : `<span>Try “nike vs lululemon”</span>`}</footer>`;
/** The field in the top bar. You type where you clicked, and the results open under it. Returns what puts the cursor there. */
export function searchField(el: HTMLElement) {
  const input = $<HTMLInputElement>("input", el), drop = $(".drop", el); drop.innerHTML = `<div class="hits" id="drop-hits" role="listbox"></div>${feet(false)}`;
  const shut = () => { drop.classList.add("off"); input.setAttribute("aria-expanded", "false"); }, fill = finder(input, $(".hits", drop), {}, () => { input.value = ""; shut(); input.blur(); });
  const show = () => { if (!drop.classList.contains("off")) return; fill(); drop.classList.remove("off"); input.setAttribute("aria-expanded", "true"); room(); };
  // On a phone the keyboard takes half the screen, so the list ends above it.
  const room = () => { const v = visualViewport; if (v) drop.style.setProperty("--room", `${Math.round(v.offsetTop + v.height - el.getBoundingClientRect().bottom - 20)}px`); }; visualViewport?.addEventListener("resize", room);
  $("[data-shut]", el).addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); input.value = ""; input.blur(); });
  input.addEventListener("focus", show); input.addEventListener("input", show); input.addEventListener("blur", shut); input.addEventListener("click", show);
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); input.value = ""; input.blur(); } });
  drop.addEventListener("pointerdown", (e) => e.preventDefault()); el.addEventListener("pointerdown", (e) => { if (e.target !== input && !drop.contains(e.target as Node)) { e.preventDefault(); input.focus(); } });
  return () => { input.focus(); input.select(); };
}
/** A window to choose a company in, for forms and lists. */
export function openSearch(o: Options = {}) {
  if (document.querySelector("dialog.search[open]")) return;
  const d = document.createElement("dialog"); d.className = "search"; d.setAttribute("aria-label", "Search");
  d.innerHTML = `<div class="line">${icon("search")}<input type="text" placeholder="${o.hint ?? "Name or ticker of a company"}" aria-label="Search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="hits">${key("Esc")}</div><div class="hits" id="hits" role="listbox"></div>${feet(!!o.pick)}`;
  document.body.append(d); d.showModal(); const input = $<HTMLInputElement>("input", d); finder(input, $(".hits", d), o, () => d.close())(); input.focus();
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); d.addEventListener("close", () => setTimeout(() => d.remove(), 240));
}
