import "@fontsource-variable/saira/wdth.css";
import "@fontsource-variable/hanken-grotesk";
import "./app.css";
import { MARK, NAME } from "../brand";
import { addDays, between, builtDay, closeDay, details, find, num, closeOn, priceLine, start, today, type Row } from "./db";
import { dShort, dYear, esc, mil, plural, usd } from "./fmt";
import { val } from "./metrics";
import { $, $$, closeMenu, dialog, dir, hideTip, icon, key, LOGOS, PALE, mark, menu, menuOpen, move, pill, spark, star, tapped, toast, who } from "./parts";
import { S, bell, check, claimText, clearSample, wantSample, hold, id, isWatched, listNow, mine, on, rowsOf, save, seed, toggleIn, unread, visit, type News } from "./store";
import { hello, openHelp } from "./help";
import { N, newNote, notesOn, putNote, startNotes, textOf, titleOf } from "./notes";
import { when } from "./pages/notes";
import { openSearch, searchField } from "./search";
import { alertBox, listBox, openNote, reasonBox, reasonsHtml, tradeBox } from "./forms";
import { PAGES } from "./pages";
import { contextMenus } from "./context";
import { EARLY, SHUT } from "./days";

export interface Ctx { path: string[]; params: URLSearchParams; keep: (p: Record<string, string>) => void; /** Like keep, but the browser’s back button undoes it. */ step: (p: Record<string, string>) => void; /** Gives the place you are at another address, without a step in the history. */ swap: (h: string) => void; /** What the address says now. */ now: () => URLSearchParams; go: (h: string) => void; panel: (html: string | null) => void }
export interface View { title: string; /** The page fills the right panel alone. */ solo?: boolean; /** The page has no use for the right panel. */ wide?: boolean; row?: Row; /** Goes to another state of the same page without building it again. */ turn?: (p: URLSearchParams) => boolean; destroy?: () => void }
export type Page = (root: HTMLElement, c: Ctx) => View;

const mac = /Mac|iPhone|iPad/.test(navigator.platform), app = $("#app"), dark = matchMedia("(prefers-color-scheme: dark)");
export const isDark = () => S.theme === "dark" || (S.theme === "auto" && dark.matches);
const paint = () => { document.documentElement.dataset.theme = isDark() ? "dark" : "light"; $("meta[name=theme-color]").setAttribute("content", isDark() ? "#0a1517" : "#e8ecea"); };
paint(); dark.addEventListener("change", () => { paint(); save("theme"); });
const NAV: [string, string, string, string][][] = [[["", "Home", "home", "H"], ["portfolio", "Portfolio", "portfolio", "P"], ["history", "History", "history", "Y"], ["lists", "Watchlists", "lists", "W"], ["play", "Play", "play2", "R"]], [["explore", "Explore", "explore", "E"], ["markets", "Markets", "markets", "M"], ["screener", "Screener", "screener", "S"], ["calendar", "Calendar", "calendar", "C"], ["filings", "Filings", "filings", "F"], ["compare", "Compare", "compare", "V"]]];
const link = ([p, n, i, k]: [string, string, string, string]) => `<a href="#/${p}" data-page="${p}" data-tip="${n}" data-key="G ${k}">${icon(i)}<span>${n}</span></a>`;

app.innerHTML = `<a class="skip" href="#page">Skip to the page</a>
<aside class="nav" aria-label="Main">
  <a class="brand" href="#/">${MARK}<span>${NAME}</span></a>
  <i class="here" hidden></i><nav aria-label="Pages">${NAV.map((g, i) => `${i ? `<h2>Find companies</h2>` : ""}${g.map(link).join("")}`).join("")}</nav>
  <div class="nav-lists"><h2>Lists<button type="button" class="icon" data-newlist aria-label="New list" data-tip="New list">${icon("plus")}</button></h2><ul class="nl"></ul><h2>Notes<a class="icon" href="#/notes/new" aria-label="New note" data-tip="New note">${icon("plus")}</a></h2><ul class="nn"></ul></div>
  <div class="nav-end"><a href="#/learn" data-page="learn">${icon("learn")}<span>What the words mean</span></a><a href="#/settings" data-page="settings">${icon("settings")}<span>Settings</span></a></div>
</aside>
<header class="top">
  <button type="button" class="icon" data-nav aria-label="Show or hide the left panel" data-tip="Left panel" data-key="[">${icon("nav")}</button>
  <div class="find" role="search">${icon("search")}<input type="text" placeholder="${innerWidth < 640 ? "Search" : "Search companies, pages and words"}" aria-label="Search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="drop-hits">${key(mac ? "⌘ K" : "Ctrl K")}<button type="button" class="icon find-x" data-shut aria-label="Close the search">${icon("close")}</button><div class="drop off"></div></div>
  <div class="clock" data-tip="US stock exchanges, 9:30 am to 4 pm in New York"></div>
  <div class="top-end">
    <button type="button" class="btn main" data-add>${icon("plus")}<span>Add</span></button>
    <button type="button" class="icon" data-help aria-label="Help" aria-expanded="false" data-tip="Help" data-key="?">${icon("help")}</button>
    <button type="button" class="icon" data-bell aria-label="What’s new" data-tip="What’s new">${icon("bell")}<i class="badge" hidden></i></button>
    <button type="button" class="icon" data-theme-switch aria-label="Light or dark" data-tip="Light or dark"></button>
    <button type="button" class="icon" data-panel aria-label="Show or hide the right panel" data-tip="Right panel" data-key="]">${icon("panel")}</button>
  </div>
</header>
<div class="stage"><main id="page" tabindex="-1"></main></div>
<aside class="side" aria-label="Side panel"></aside>
<div class="scrim"></div>
<nav class="tabs" aria-label="Pages">${[NAV[0][0], NAV[0][1]].map(link).join("")}<button type="button" data-search>${icon("search")}<span>Search</span></button>${[NAV[1][0]].map(link).join("")}<button type="button" data-more>${icon("menu")}<span>More</span></button></nav>`;
const focusSearch = searchField($(".top .find", app));
const stage = $(".stage", app), side = $(".side", app);
let main = $("main", app), view: View | null = null, shown = "", panelHtml: string | null = null;
// Every place in the browser's history has a number, and the app remembers how far down each one was scrolled. It survives a reload.
let place = 0, places: Record<number, number> = {}; try { places = JSON.parse(sessionStorage.getItem("places") ?? "{}"); } catch { /* start fresh */ }
const newPlace = () => { place = Math.max(0, ...Object.keys(places).map(Number), place) + 1; places[place] = 0; history.replaceState({ place }, ""); };
const leave = () => { places[place] = stage.scrollTop; const k = Object.keys(places); if (k.length > 200) delete places[+k[0]]; try { sessionStorage.setItem("places", JSON.stringify(places)); } catch { /* then a reload starts at the top */ } };
let settle: (() => void) | null = null;
/** Goes back to where the page was left. Parts that load late can make it longer or shorter, so it holds the spot until the reader moves. */
function goTo(y: number) {
  settle?.(); stage.scrollTop = y; if (!y) return; const m = main; m.style.minHeight = `${y + stage.clientHeight}px`; stage.scrollTop = y;
  const again = () => { stage.scrollTop = y; }, ro = new ResizeObserver(again), stop = () => { ro.disconnect(); clearTimeout(tm); for (const e of ["wheel", "touchmove", "pointerdown", "keydown"]) removeEventListener(e, stop, true); m.style.minHeight = ""; settle = null; }, tm = setTimeout(stop, 4000); settle = stop;
  for (const e of m.children) ro.observe(e); new MutationObserver((_, o) => { if (settle !== stop) { o.disconnect(); return; } for (const e of m.children) ro.observe(e); again(); }).observe(m, { childList: true, subtree: true }); for (const e of ["wheel", "touchmove", "pointerdown", "keydown"]) addEventListener(e, stop, { capture: true, passive: true });
}

/** Rows and tables that go on to the side get a soft edge there. */
const SIDEWAYS = ".tbl,.ready,.tray,.nt-bar,.co-tabs,.tabs-line .seg,.ds-nav,.ds-nav>*";
const edge = (e: Element) => { e.toggleAttribute("data-goes", e.scrollWidth - e.clientWidth - e.scrollLeft > 6); e.toggleAttribute("data-came", e.scrollLeft > 6); };
const edges = () => requestAnimationFrame(() => main.querySelectorAll(SIDEWAYS).forEach(edge)), wide2 = new ResizeObserver(edges);
document.addEventListener("scroll", (e) => { const x = e.target; if (x instanceof Element && x.matches(SIDEWAYS)) edge(x); }, { capture: true, passive: true });

const parse = () => { const [p, q] = location.hash.replace(/^#\/?/, "").split("?"); return { path: decodeURIComponent(p).split("/"), params: new URLSearchParams(q) }; };
const go = (h: string) => { location.hash = h; };
const withParams = (p: Record<string, string>) => { const { path, params } = parse(); for (const [k, v] of Object.entries(p)) if (v) params.set(k, v); else params.delete(k); const q = params.toString(); return `#/${path.map(encodeURIComponent).join("/")}${q ? `?${q}` : ""}`; };
const keep = (p: Record<string, string>) => { const h = withParams(p); if (h !== location.hash) history.replaceState(history.state, "", h); shown = location.hash; };
const swap = (h: string) => { history.replaceState(history.state, "", h); shown = location.hash; };
const step = (p: Record<string, string>) => { const h = withParams(p); if (h === location.hash) return; const y = stage.scrollTop; leave(); history.pushState(null, "", h); newPlace(); places[place] = y; shown = location.hash; };
function render(again = false) {
  const { path, params } = parse(), was = shown, seen = history.state?.place as number | undefined, y = again ? stage.scrollTop : seen != null ? places[seen] ?? 0 : 0; if (!again) { if (view) leave(); if (seen != null) place = seen; else newPlace(); } shown = location.hash;
  const from = was.replace(/^#\/?/, "").split(/[/?]/)[0];
  if (!again && view?.turn && from === path[0]) { closeMenu(); hideTip(); if (view.turn(params)) { stage.scrollTop = y || stage.scrollTop; return; } }
  settle?.(); closeMenu(); hideTip(); view?.destroy?.(); panelHtml = null;
  const same = path[0] === "c" && was.startsWith(`#/c/${path[1]}`) && !main.querySelector(".boot"), fresh = document.createElement("main"); fresh.id = "page"; fresh.tabIndex = -1; fresh.className = `p-${path[0] || "home"}${same || again ? " same" : ""}`; main.replaceWith(fresh); main = fresh;
  document.body.classList.remove("nav-open", "side-open");
  view = (PAGES[path[0]] ?? PAGES[""])(main, { path, params, keep, step, swap, now: () => parse().params, go, panel: (h) => { panelHtml = h; fillSide(); } });
  document.title = `${view.title} – ${NAME}`; if (view.row) visit(view.row.t);
  goTo(y); wide2.disconnect(); wide2.observe(main); edges();
  for (const a of $$<HTMLAnchorElement>("[data-page]", app)) if (a.dataset.page === (path[0] === "replay" ? "play" : path[0])) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  frame(); fillSide(); markLists(); pill2();
}

// ---- Left panel
/** One mark slides to the page you open. */
function pill2() { const m = $(".here", app), a = $$<HTMLElement>(".nav a[aria-current]", app).at(-1); if (!a) { m.hidden = true; return; } if (m.hidden) { m.hidden = false; m.style.transition = "none"; requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transition = ""; })); } m.style.transform = `translateY(${a.offsetTop}px)`; }
function markLists() { const { path } = parse(); for (const a of $$<HTMLAnchorElement>(".nav-lists a", app)) if (path[0] === "lists" && (path[1] ?? S.list) === a.dataset.list) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
const fillLists = () => { $(".nl", app).innerHTML = S.lists.map((l) => `<li><a href="#/lists/${l.id}" data-list="${l.id}"><span class="stack">${rowsOf(l).slice(0, 3).map((r) => mark(r, 18)).join("")}</span><span>${esc(l.name)}</span><small>${l.items.length}</small></a></li>`).join(""); markLists(); };

const fillNotes = () => { $(".nn", app).innerHTML = N.slice(0, 3).map((n) => `<li><a href="#/notes/${n.id}" data-note-id="${n.id}">${icon("note")}<span>${esc(titleOf(n))}</span></a></li>`).join("") + `<li><a href="#/notes${N.length ? "" : "/new"}" data-page="notes">${icon(N.length ? "lists2" : "note")}<span>${N.length ? "All notes" : "Write your first note"}</span>${N.length ? `<small>${N.length}</small>` : ""}</a></li>`; const { path } = parse(); if (path[0] === "notes") $("[data-page=notes]", app).setAttribute("aria-current", "page"); };

// ---- Right panel. On a company it's about you and that company, anywhere else it's the list you watch.
const PERIODS: [string, string][] = [["d5", "1W"], ["d21", "1M"], ["ytd", "YTD"], ["y1", "1Y"]];
function fillSide() {
  const r = view?.row;
  side.innerHTML = view?.solo ? panelHtml ?? "" : (panelHtml ?? "") + (r ? companySide(r) : watchSide());
}
function watchSide() {
  const l = listNow(), list = rowsOf(l), soon = mine().filter((r) => r.next && r.next >= today()).sort((a, b) => (a.next! < b.next! ? -1 : 1)).slice(0, 5);
  return `<section class="watch"><header><button type="button" class="pick" data-lists aria-haspopup="menu">${esc(l.name)}${icon("down")}</button><button type="button" class="small" data-period data-tip="${tapped("Click for another period")}">${PERIODS.find((x) => x[0] === S.period)![1]}</button><button type="button" class="icon" data-tolist aria-label="Add a company to this list" data-tip="Add a company">${icon("plus")}</button></header>
  ${list.length ? `<ul class="rows">${list.map((r) => `<li draggable="true" data-t="${r.t}"><a href="#/c/${r.t}"><span class="who">${mark(r, 30)}<span><b>${r.t}</b><small>${esc(r.n)}</small></span></span>${spark(r, 62, 26, true)}<span class="val"><b>${usd(r.p)}</b>${move(val(r, S.period))}</span></a></li>`).join("")}</ul>` : `<p class="quiet pad">Nothing on this list yet. Press the plus and add a company.</p>`}</section>
  <section><header><h2>Next reports</h2><a href="#/calendar" class="small">Calendar</a></header>${soon.length ? `<ul class="rows slim">${soon.map((r) => `<li><a href="#/c/${r.t}">${who(r, `Around ${dShort(r.next!)}`, 26)}<small class="in">${between(today(), r.next!) === 0 ? "today" : `in ${plural(between(today(), r.next!), "day")}`}</small></a></li>`).join("")}</ul>` : `<p class="quiet pad">No dates for the companies you follow.</p>`}</section>
  <p class="fine">${closeDay ? `Prices are closes of ${dShort(closeDay)}, from the SEC’s files.` : "Prices are being added."}</p>`;
}
function companySide(r: Row) {
  const h = hold(r.t), jots = notesOn(r), al = S.alerts.filter((x) => x.t === r.t), rs = S.reasons.filter((x) => x.t === r.t), ok = rs.filter((x) => check(x)).length;
  return `<section class="mine"><header><h2>Your shares</h2>${h ? `<button type="button" class="small" data-trade="${r.t}">Add a trade</button>` : ""}</header>
  ${h ? `<div class="pos"><b class="big">${usd(h.value, 0)}</b>${h.gain == null ? "" : pill(h.gain / h.cost, `${h.gain < 0 ? "−" : "+"}${usd(Math.abs(h.gain), 0)}`)}<dl><div><dt>Shares</dt><dd>${+h.shares.toFixed(4)}</dd></div><div><dt>Average price paid</dt><dd>${usd(h.cost / h.shares)}</dd></div><div><dt>Return</dt><dd>${move(h.gain == null ? null : h.gain / h.cost)}</dd></div>${r.sh && r.net != null ? `<div><dt>Your part of a year’s profit</dt><dd>${usd((r.net / r.sh) * h.shares, 0)}</dd></div>` : ""}</dl><a class="small" href="#/history?t=${r.t}">Everything you did with it</a></div>` : `<div class="cta"><p>Record shares you own, or pretend you bought some, and follow how they do.</p><button type="button" class="btn main wide" data-trade="${r.t}">Add shares</button></div>`}</section>
  <section class="why"><header><h2>Why ${h ? "you own it" : "own it"}</h2><button type="button" class="small" data-reason="${r.t}">Add a reason</button></header>${rs.length ? `<p class="sum ${ok === rs.length ? "up" : "down"}">${ok === rs.length ? (rs.length === 1 ? "Your reason is still true" : rs.length === 2 ? "Both are still true" : `All ${rs.length} are still true`) : rs.length === 1 ? "Your reason isn’t true anymore" : `${ok} of ${rs.length} are still true`}</p>${reasonsHtml(rs)}` : `<p class="quiet">Write down what has to stay true. ${NAME} checks it against every new report and tells you when it breaks.</p>`}</section>
  <section><header><h2>Price alerts</h2><button type="button" class="small" data-alert="${r.t}">Add</button></header>${al.length ? `<ul class="plain">${al.map((a) => `<li>${icon("bell")}<span>${a.op === ">" ? "Above" : "Below"} ${usd(a.v)}</span><button type="button" class="icon" data-dropalert="${a.id}" aria-label="Remove">${icon("close")}</button></li>`).join("")}</ul>` : `<p class="quiet">None set.</p>`}</section>
  <section class="jots"><header><h2>Notes</h2>${N.length ? `<a class="small" href="#/notes">All notes</a>` : ""}</header>${jots.length ? `<ul class="nt-mini">${jots.slice(0, 5).map((n) => `<li><a href="#/notes/${n.id}" data-note-id="${n.id}"><b>${esc(titleOf(n))}</b>${n.title.trim() && textOf(n) ? `<p>${esc(textOf(n).slice(0, 220))}</p>` : ""}<small>${when(n.at)}</small></a></li>`).join("")}</ul>` : ""}<button type="button" class="jot" data-jot="${r.t}">${icon("plus")}Add a note</button></section>
  <section><header><h2>Dates</h2></header><dl class="kv">${r.last ? `<div><dt>Last results</dt><dd>${dYear(r.last)}</dd></div>` : ""}${r.next ? `<div><dt>Next results, estimated</dt><dd>${dYear(r.next)}</dd></div>` : ""}<div><dt>Numbers up to</dt><dd>${dYear(r.end)}</dd></div></dl></section>`;
}

// ---- Top bar
function clock() {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()), g = (k: string) => p.find((x) => x.type === k)!.value;
  const wd = g("weekday"), m = (+g("hour") % 24) * 60 + +g("minute"), d = `${g("year")}-${g("month")}-${g("day")}`;
  const end = EARLY.has(d) ? 780 : 960;
  const openDay = !/Sat|Sun/.test(wd) && !SHUT.has(d), isOpen = openDay && m >= 570 && m < end, left = isOpen ? end - m : openDay && m < 570 ? 570 - m : null;
  const h = left == null ? "" : `${left >= 60 ? `${Math.floor(left / 60)} h ` : ""}${left % 60} min`;
  $(".clock", app).innerHTML = `<i class="${isOpen ? "open" : ""}"></i><span>${isOpen ? `Markets open, close in ${h}` : left != null ? `Markets open in ${h}` : "Markets closed"}</span>`;
}
const themeIcon = () => { $("[data-theme-switch]", app).innerHTML = icon(isDark() ? "sun" : "moon"); };
const badge = () => { const n = unread().length, b = $(".badge", app); b.hidden = !n; b.textContent = n > 9 ? "9+" : String(n); };
const NEWS: Record<News["kind"], string> = { broke: "broken", price: "bell", report: "filings", soon: "clock" };
export const newsHtml = (x: News) => `<li class="${x.kind}${S.seen.includes(x.id) ? "" : " new"}"><a href="#/c/${x.r.t}">${mark(x.r, 30)}<span><b>${esc(x.title)}</b><small>${esc(x.text)}</small></span><i class="k">${icon(NEWS[x.kind])}</i></a></li>`;
function openBell(at: Element) {
  const list = bell(), m = menu(at, `<header><h2>What’s new</h2><button type="button" class="small" data-seen>Mark all as read</button></header>${list.length ? `<ul class="news">${list.slice(0, 30).map(newsHtml).join("")}</ul>` : `<p class="quiet pad">Nothing new about the companies you follow.</p>`}`, { cls: "bell", end: true });
  m?.addEventListener("click", (e) => { const t = e.target as Element; if (t.closest("[data-seen]")) { S.seen = [...new Set([...S.seen, ...list.map((x) => x.id)])].slice(-400); save("view"); closeMenu(); badge(); } else if (t.closest("a")) { const i = $$("li", m).indexOf(t.closest("li") as HTMLElement); S.seen.push(list[i].id); save("view"); badge(); closeMenu(); } });
}
function openAdd(at: Element) {
  const r = view?.row; const m = menu(at, `<button type="button" data-a="trade">${icon("portfolio")}<span>A trade</span>${key("T")}</button><button type="button" data-a="reason">${icon("target")}<span>A reason to own a company</span></button><button type="button" data-a="alert">${icon("bell")}<span>A price alert</span></button><button type="button" data-a="note">${icon("note")}<span>A note</span>${key("N")}</button><button type="button" data-a="list">${icon("lists")}<span>A watchlist</span></button>`, { end: true });
  m?.addEventListener("click", (e) => { const a = (e.target as Element).closest<HTMLElement>("[data-a]")?.dataset.a; if (!a) return; closeMenu(); add(a, r); });
}
function add(a: string, r?: Row) {
  if (a === "list") return listBox();
  if (a === "note") return openNote(r); const f = a === "trade" ? tradeBox : a === "reason" ? reasonBox : alertBox;
  if (r || a === "trade") f(r as Row); else openSearch({ pick: (x) => f(x), hint: "Which company?" });
}

app.addEventListener("click", (e) => {
  const t = e.target as HTMLElement, q = (s: string) => t.closest<HTMLElement>(s);
  if (q("[data-help]")) openHelp();
  if (q("[data-search]")) focusSearch(); if (q(".skip")) { e.preventDefault(); main.focus(); }
  if (q("[data-theme-switch]")) { S.theme = isDark() ? "light" : "dark"; paint(); save("theme"); }
  // Only a press folds the sides with a movement. A page that opens takes its width at once.
  if (q("[data-panel],[data-nav]")) { document.body.classList.add("folding"); clearTimeout(foldT); foldT = window.setTimeout(() => document.body.classList.remove("folding"), 400); }
  if (q("[data-panel]")) { if (innerWidth <= 1040) document.body.classList.toggle("side-open"); else { S.panel = !S.panel; save("view"); } }
  if (q("[data-nav]")) { if (innerWidth <= 900) document.body.classList.toggle("nav-open"); else if (tight.matches) { wide = !wide; frame(); } else { S.nav = !S.nav; save("view"); } }
  if (q("[data-more]")) { document.body.classList.toggle("nav-open"); }
  if (q("[data-bell]")) openBell(q("[data-bell]")!); if (q("[data-add]")) openAdd(q("[data-add]")!); if (q("[data-newlist]")) listBox();
  const tr = q("[data-trade]"); if (tr) tradeBox(find(tr.dataset.trade)); const re = q("[data-reason]"); if (re) reasonBox(find(re.dataset.reason)!); const al = q("[data-alert]"); if (al) alertBox(find(al.dataset.alert)!); const jo = q("[data-jot]"); if (jo) jot(jo, find(jo.dataset.jot)!);
  const da = q("[data-dropalert]"); if (da) { const x = S.alerts.find((a) => a.id === da.dataset.dropalert)!; S.alerts = S.alerts.filter((a) => a !== x); save("alerts"); toast("Alert removed", () => { S.alerts.push(x); save("alerts"); }); }
  const dr = q("[data-dropreason]"); if (dr) { e.preventDefault(); const x = S.reasons.find((a) => a.id === dr.dataset.dropreason)!; S.reasons = S.reasons.filter((a) => a !== x); save("reasons"); toast("Reason removed", () => { S.reasons.push(x); save("reasons"); }); }
  if (q("[data-clear-sample]")) { clearSample(); toast(S.trades.length ? "Your own trades are back" : "The sample is gone. Everything you add from now on is yours."); }
  if (q("[data-show-sample]")) { wantSample(); void fillSample().then(() => { location.hash = "#/"; toast("This is the sample portfolio. Your own trades are kept"); }); }
  if (q("[data-period]")) { S.period = PERIODS[(PERIODS.findIndex((x) => x[0] === S.period) + 1) % PERIODS.length][0]; save("view"); fillSide(); }
  if (q("[data-tolist]")) { const l = listNow(); openSearch({ pick: (r) => { if (!l.items.includes(r.t)) toggleIn(l, r.t); toast(`${r.n} is on “${l.name}”`); }, hint: `Add to “${l.name}”` }); }
  const ls = q("[data-lists]"); if (ls) menu(ls, S.lists.map((l) => `<button type="button" data-l="${l.id}" aria-pressed="${l.id === S.list}">${l.id === S.list ? icon("check") : `<i class="i"></i>`}<span>${esc(l.name)}</span><small>${l.items.length}</small></button>`).join("") + `<hr><button type="button" data-l="">${icon("plus")}<span>New list</span></button>`)?.addEventListener("click", (ev) => { const b = (ev.target as Element).closest<HTMLElement>("[data-l]"); if (!b) return; closeMenu(); if (b.dataset.l) { S.list = b.dataset.l; save("view"); fillSide(); } else listBox(); });
  // A click anywhere on a row opens it.
  const row = t.closest<HTMLElement>("tr[data-href]"); if (row && !t.closest("a,button,input") && !getSelection()?.toString()) { if (e.ctrlKey || e.metaKey) open(row.dataset.href); else go(row.dataset.href!); }
  if (t.closest(".scrim")) document.body.classList.remove("nav-open", "side-open");
  if (document.body.classList.contains("nav-open") && (t.closest(".nav a") || t === app)) document.body.classList.remove("nav-open");
  if (document.body.classList.contains("side-open") && t.closest(".side a")) document.body.classList.remove("side-open");
});
// Rows of the watched list can be dragged into another order.
let held: string | null = null;
side.addEventListener("dragstart", (e) => { held = (e.target as Element).closest<HTMLElement>("li[data-t]")?.dataset.t ?? null; });
side.addEventListener("dragover", (e) => { const o = (e.target as Element).closest<HTMLElement>("li[data-t]"); if (!held || !o) return; e.preventDefault(); const l = $(`li[data-t="${held}"]`, side); if (o === l) return; const r = o.getBoundingClientRect(); o.parentElement!.insertBefore(l, e.clientY > r.top + r.height / 2 ? o.nextSibling : o); });
side.addEventListener("dragend", () => { if (held) { listNow().items = $$("li[data-t]", side).map((x) => x.dataset.t!); held = null; save("lists"); } });

/** A few words on a company, written right where you are. They're saved when you click away. */
function jot(b: HTMLElement, r: Row) {
  const f = document.createElement("div"), html = (v: string) => v.trim().split(/\n+/).map((x) => `<p>${esc(x)}</p>`).join(""); f.className = "jotting"; f.innerHTML = `<textarea rows="3" aria-label="Note on ${esc(r.n)}" placeholder="What do you think of ${esc(r.n)}?"></textarea><footer><span>${tapped("Saved when you click away")}</span><button type="button" class="icon" data-large aria-label="Open as a page" data-tip="Open as a page, with pictures and formatting">${icon("out")}</button></footer>`; b.replaceWith(f); const t = $<HTMLTextAreaElement>("textarea", f); t.focus(); f.scrollIntoView({ block: "nearest" }); let over = false;
  const end = (large = false) => { if (over) return; over = true; const v = t.value.trim(); if (!v) { if (large) go(`#/notes/new?co=${r.t}`); else fillSide(); return; } const n = newNote({ html: html(v), cos: [r.t] }); void putNote(n).then(() => { if (large) go(`#/notes/${n.id}`); }); };
  t.addEventListener("input", () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; }); t.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); end(); } if (e.key === "Escape") { e.stopPropagation(); t.value = ""; end(); } });
  $("[data-large]", f).addEventListener("pointerdown", (e) => { e.preventDefault(); end(true); }); $("[data-large]", f).addEventListener("click", () => end(true)); f.addEventListener("focusout", (e) => { if (!f.contains(e.relatedTarget as Node)) end(); });
}

let g = 0;
document.addEventListener("keydown", (e) => {
  const typing = (e.target as Element).closest("input, textarea, select, [contenteditable]"), k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === "k") { e.preventDefault(); focusSearch(); return; }
  if (e.key === "Escape") document.body.classList.remove("nav-open", "side-open");
  if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || menuOpen()) return;
  if (Date.now() - g < 900) { const p = NAV.flat().find((x) => x[3].toLowerCase() === k); g = 0; if (p) { go(`#/${p[0]}`); return; } }
  if (k === "g") g = Date.now(); else if (k === "?") { e.preventDefault(); openHelp(); }
  else if (k === "/") { e.preventDefault(); focusSearch(); } else if (k === "[") $("[data-nav]", app).click(); else if (k === "]") $("[data-panel]", app).click(); else if (k === "?") shortcuts();
  else if (k === "t") { e.preventDefault(); tradeBox(view?.row); } else if (k === "n") { e.preventDefault(); openNote(view?.row); } else if (view?.row) { if (k === "f") $<HTMLElement>("main [data-star]", app)?.click(); if (k === "r") { e.preventDefault(); reasonBox(view.row); } if (k === "a") { e.preventDefault(); alertBox(view.row); } }
});
export function shortcuts() { const rowsK: [string, string][] = [[mac ? "⌘ K" : "Ctrl K", "Search"], ...NAV.flat().map((x) => [`G ${x[3]}`, `Go to ${x[1]}`] as [string, string]), ["T", "Add a trade"], ["F", "Watch the company on screen"], ["R", "Add a reason to own it"], ["A", "Set a price alert"], ["N", "Write a note"], ["[ ]", "Show or hide the panels"], ["← →", "Read a chart point by point"], ["Esc", "Close what’s open"]]; dialog("Keyboard shortcuts", `<ul class="keys">${rowsK.map(([k, t]) => `<li><span>${t}</span><span>${k.split(" ").map(key).join("")}</span></li>`).join("")}</ul>`, { cls: "mid" }); }

/** On a narrower window the left panel starts as a strip of icons, so the right one keeps its place. */
let foldT = 0; const tight = matchMedia("(max-width:1240px) and (min-width:901px)"); let wide = false; tight.addEventListener("change", () => { wide = false; frame(); });
const frame = () => { document.body.classList.toggle("no-side", !S.panel || !!view?.wide); $("[data-panel]", app).hidden = !!view?.wide; document.body.classList.toggle("no-nav", tight.matches ? !wide : !S.nav); };
on((w) => {
  if (w === "theme" || w === "all") { paint(); themeIcon(); } frame();
  if (w === "lists" || w === "all") fillLists(); if (w === "notes" || w === "all") fillNotes(); if (w === "lists" || w === "notes") pill2(); if (w !== "view" && w !== "theme") { fillSide(); badge(); }
  if (w === "all" || w === "trades" || w === "theme") render(true);
});
history.scrollRestoration = "manual"; addEventListener("pagehide", leave);
addEventListener("hashchange", () => { if (location.hash !== shown) render(); });
// The back and forward buttons on a mouse, for browsers and windows that don't pass them on.
let moved = 0; addEventListener("popstate", () => { moved = Date.now(); }); addEventListener("mouseup", (e) => { if (e.button !== 3 && e.button !== 4) return; const t = Date.now(); setTimeout(() => { if (moved < t - 60) history[e.button === 3 ? "back" : "forward"](); }, 260); });
contextMenus({ go, row: () => view?.row, page: () => parse().path[0], dark: isDark, theme: () => $("[data-theme-switch]", app).click(), search: focusSearch, help: () => openHelp("here") });

/** Made-up trades at the prices those days had. */
async function fillSample() {
  const list = ["NVDA", "COST", "MSFT", "AAPL", "AMZN", "LLY", "NKE", "DIS"].map(find).filter((r): r is Row => !!r), m = new Map((await details(list)).map(([r, d]) => [r.t, priceLine(d)]));
  seed((t, d) => { const l = m.get(t); return l ? closeOn(l, num(d)) : null; });
}
document.body.classList.add("still"); frame(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove("still"))); themeIcon(); clock(); setInterval(clock, 20000);
main.innerHTML = `<div class="boot"></div>`;
void fetch(`${import.meta.env.BASE_URL}data/logos.json`).then((r) => r.json()).then((l: { all: string[]; pale: string[] }) => { l.all.forEach((t) => LOGOS.add(t)); l.pale.forEach((t) => PALE.add(t)); }).catch(() => { /* letters are fine */ }).then(start).then(() => Promise.race([startNotes(), new Promise((ok) => setTimeout(ok, 1500))])).then(async () => {
  if (S.sample && !S.trades.length) await fillSample();
  fillLists(); fillNotes(); badge(); render(); if (!S.met) hello();
}).catch((e) => { console.error(e); main.innerHTML = `<div class="empty">${icon("broken")}<h3>The company data didn’t load</h3><p>The files in the folder “data” are missing or the server that holds them is off. Start the app with npm run dev, then load this page again.</p><button type="button" class="btn main" onclick="location.reload()">Load again</button></div>`; });
void [addDays, builtDay, claimText, dir, id, isWatched, mil, star];
