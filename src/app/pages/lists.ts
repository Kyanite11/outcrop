import type { Page } from "../main";
import { closeDay, type Row } from "../db";
import { dShort, esc, plural, usd } from "../fmt";
import { listBox } from "../forms";
import { val } from "../metrics";
import { $, Table, dir, empty, icon, mark, mcol, menu, closeMenu, move, nameCol, seg, segPick, spark, sparkCol, starCol, toast, type TCol } from "../parts";
import { openSearch } from "../search";
import { S, check, rowsOf, save, toggleIn } from "../store";

const SETS: Record<string, string[]> = { price: ["p", "d5", "d21", "ytd", "y1", "off", "cap"], business: ["rev", "g", "qg", "gm", "nm", "free", "spare"], value: ["cap", "pe", "ps", "pf", "pb", "dy", "by"] };
export const lists: Page = (root, c) => {
  const l = S.lists.find((x) => x.id === c.path[1]) ?? S.lists.find((x) => x.id === S.list) ?? S.lists[0]; if (l.id !== S.list) { S.list = l.id; save("view"); }
  let set = c.params.get("c") ?? "price", as = c.params.get("as") ?? "table", tb: Table<Row> | null = null; const list = () => rowsOf(l);
  root.innerHTML = `<div class="page-head"><h1>${esc(l.name)}</h1><p>${plural(l.items.length, "company", "companies")}${closeDay ? `, closing prices of ${dShort(closeDay)}` : ""}</p><div class="right"><button type="button" class="btn" data-addco>${icon("plus")}Add a company</button><button type="button" class="icon" data-listmenu aria-label="More about this list">${icon("more")}</button></div></div>
    <div class="tabs-line">${seg("set", [["price", "Price"], ["business", "Business"], ["value", "What it costs"]], set, "Columns", "line")}${seg("as", [["table", "Table"], ["cards", "Cards"]], as, "Show as")}</div><div class="tab-body"></div>`;
  const body = $(".tab-body", root);
  const draw = () => {
    tb?.destroy(); tb = null; const rs = list(); if (!rs.length) { body.innerHTML = empty("lists", "Nothing on this list", "Add companies you use, wonder about or might buy one day.", `<button type="button" class="btn main" data-addco>Add a company</button>`); return; }
    if (as === "cards") { body.innerHTML = `<div class="tiles">${rs.map((r) => `<a class="tile" href="#/c/${r.t}"><span class="tile-top">${mark(r, 36)}<span><b>${esc(r.n)}</b><small>${r.t}</small></span></span>${spark(r, 260, 74)}<span class="tile-end"><b>${usd(r.p)}</b>${move(r.d21)}<small>${r.g == null ? "" : `Sales ${r.g >= 0 ? "+" : "−"}${Math.abs(r.g * 100).toFixed(0)}%`}</small></span></a>`).join("")}</div>`; return; }
    body.innerHTML = `<div class="tbl"></div>`; const why: TCol<Row> = { k: "why", name: "Reasons", sort: (r) => S.reasons.filter((x) => x.t === r.t).length, cell: (r) => { const x = S.reasons.filter((y) => y.t === r.t), ok = x.filter((y) => check(y)).length; return x.length ? `<span class="tag ${ok === x.length ? "up" : "down"}">${ok}/${x.length}</span>` : ""; } };
    tb = new Table(body.firstElementChild as HTMLElement, [nameCol, ...(set === "price" ? [sparkCol] : []), ...SETS[set].map((k) => mcol(k)), why, starCol], rs, "", true, { href: (r) => `#/c/${r.t}` });
  };
  root.addEventListener("click", (e) => {
    const a = segPick(e, "set"), b = segPick(e, "as"), t = e.target as Element; if (a) { set = a; c.keep({ c: a === "price" ? "" : a }); draw(); } if (b) { as = b; c.keep({ as: b === "table" ? "" : b }); draw(); }
    if (t.closest("[data-addco]")) openSearch({ hint: `Add to “${l.name}”`, pick: (r) => { if (!l.items.includes(r.t)) toggleIn(l, r.t); c.go(`#/lists/${l.id}`); location.reload; draw(); head(); } });
    const m = t.closest("[data-listmenu]"); if (m) menu(m, `<button type="button" data-m="name">${icon("edit")}<span>Rename</span></button><button type="button" data-m="cmp">${icon("compare")}<span>Compare the first five</span></button>${S.lists.length > 1 ? `<button type="button" data-m="del">${icon("trash")}<span>Delete this list</span></button>` : ""}`, { end: true })?.addEventListener("click", (ev) => { const k = (ev.target as Element).closest<HTMLElement>("[data-m]")?.dataset.m; closeMenu(); if (k === "name") listBox(l); if (k === "cmp") c.go(`#/compare/${l.items.slice(0, 5).join(",")}`); if (k === "del") { const i = S.lists.indexOf(l); S.lists.splice(i, 1); S.list = S.lists[0].id; save("lists"); c.go(`#/lists/${S.list}`); toast(`“${l.name}” deleted`, () => { S.lists.splice(i, 0, l); save("lists"); }); } });
  });
  const head = () => { $("h1", root).textContent = l.name; $(".page-head p", root).textContent = `${plural(l.items.length, "company", "companies")}${closeDay ? `, closing prices of ${dShort(closeDay)}` : ""}`; };
  draw(); void [dir, val]; return { title: l.name, destroy: () => tb?.destroy() };
};
