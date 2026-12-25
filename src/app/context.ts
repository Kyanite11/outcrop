import { find, type Row } from "./db";
import { esc } from "./fmt";
import { alertBox, listBox, openNote, reasonBox, tradeBox } from "./forms";
import { $$, closeMenu, icon, key, mark, menu, toast } from "./parts";
import { N, dropNote, textOf, titleOf, type Note } from "./notes";
import { openSearch } from "./search";
import { S, id, isWatched, listNow, save, toggleIn, type List } from "./store";

/** The menu on a right click. What it offers depends on what is under the pointer, and the browser's own menu stays wherever it's of more use. */
export interface Item { t: string; ic: string; run: () => void; key?: string; keep?: boolean }
export interface Around { go: (h: string) => void; row: () => Row | undefined; page: () => string; dark: () => boolean; theme: () => void; search: () => void; help: () => void }
/** A page can add lines of its own for the thing that was clicked. */
export const more: ((at: Element) => Item[] | null)[] = [];

const copy = (text: string, said: string) => navigator.clipboard.writeText(text).then(() => toast(said), () => toast("The browser didn’t allow copying"));
const url = (hash: string) => `${location.origin}${location.pathname}${hash}`;
const html = (head: string, groups: Item[][]) => { let i = 0; return `${head}${groups.filter((g) => g.length).map((g) => g.map((x) => `<button type="button" role="menuitem" data-i="${i++}">${icon(x.ic)}<span>${x.t}</span>${x.key ? key(x.key) : ""}</button>`).join("")).join("<hr>")}`; };
function show(x: number, y: number, head: string, groups: Item[][]) {
  const m = menu({ x, y }, html(head, groups), { cls: "ctx" }), flat = groups.filter((g) => g.length).flat(); m?.setAttribute("role", "menu");
  m?.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-i]"); if (!b) return; const it = flat[+b.dataset.i!]; closeMenu(); it.run(); });
}
export function addTo(r: Row, x: number, y: number) {
  show(x, y, `<h3>Lists with ${esc(r.n)}</h3>`, [S.lists.map((l) => ({ t: esc(l.name), ic: l.items.includes(r.t) ? "check" : "blank", run: () => { const had = l.items.includes(r.t); toggleIn(l, r.t); toast(had ? `${r.n} is off “${l.name}”` : `${r.n} is on “${l.name}”`, () => toggleIn(l, r.t)); } })), [{ t: "New list with it", ic: "plus", run: () => { const l: List = { id: id(), name: "New list", items: [r.t] }; S.lists.push(l); save("lists"); listBox(l); } }]]);
}
const company = (r: Row, c: Around, here: boolean, x: number, y: number): Item[][] => [
  here ? [] : [{ t: "Open", ic: "right", run: () => c.go(`#/c/${r.t}`) }, { t: "Open in a new tab", ic: "out", run: () => { open(`#/c/${r.t}`); } }],
  [{ t: isWatched(r.t) ? "Stop watching" : "Watch", ic: "star", key: here ? "F" : undefined, run: () => { const was = S.lists.filter((l) => l.items.includes(r.t)), l = listNow(); if (was.length) { for (const w of was) w.items = w.items.filter((i) => i !== r.t); save("lists"); } else toggleIn(l, r.t); toast(was.length ? `Not watching ${r.n} any more` : `${r.n} is on “${l.name}”`, () => { if (was.length) { for (const w of was) w.items = [r.t, ...w.items]; save("lists"); } else toggleIn(l, r.t); }); } },
    { t: "Add to a list", ic: "lists", run: () => addTo(r, x, y) }, { t: "Compare with another", ic: "compare", run: () => openSearch({ hint: `Compare ${r.n} with which company?`, pick: (o) => c.go(`#/compare/${r.t},${o.t}`) }) }],
  [{ t: "Add a trade", ic: "portfolio", key: here ? "T" : undefined, run: () => tradeBox(r) }, { t: "Add a reason to own it", ic: "target", key: here ? "R" : undefined, run: () => reasonBox(r) }, { t: "Set a price alert", ic: "bell", key: here ? "A" : undefined, run: () => alertBox(r) }, { t: "Write a note", ic: "note", key: here ? "N" : undefined, run: () => openNote(r) }],
];
const noteMenu = (n: Note, c: Around): Item[] => [{ t: "Open", ic: "right", run: () => c.go(`#/notes/${n.id}`) }, { t: "Copy the text", ic: "copy", run: () => void copy(`${n.title}\n${textOf(n)}`.trim(), "Note copied") }, { t: "Delete", ic: "trash", run: () => void dropNote(n).then((undo) => { if (location.hash === `#/notes/${n.id}`) c.go("#/notes"); toast(`“${titleOf(n)}” deleted`, () => void undo()); }) }];
/** Turns a table on screen into text that a spreadsheet understands. */
const cells = (t: HTMLTableElement) => $$<HTMLTableRowElement>("tr", t).map((tr) => [...tr.cells].map((c) => { const b = c.querySelector(".who b"); return (b ? `${b.textContent} (${c.querySelector(".who small")?.textContent})` : c.innerText).replace(/\s+/g, " ").trim(); }).join("\t")).join("\n");

export function contextMenus(c: Around) {
  document.addEventListener("contextmenu", (e) => {
    const t = e.target as Element; if (e.shiftKey || t.closest("input,textarea,[contenteditable=true],dialog,.menu,iframe") || getSelection()?.toString().trim()) return;
    // A link to another site keeps the browser's menu, which can open it in a private window or copy it.
    const a = t.closest<HTMLAnchorElement>("a[href]"); if (a && !a.getAttribute("href")!.startsWith("#")) return; e.preventDefault(); const { clientX: x, clientY: y } = e;
    for (const f of more) { const l = f(t); if (l) { show(x, y, "", [l]); return; } }
    const nt = t.closest<HTMLElement>("[data-note-id]"), note = nt && N.find((q) => q.id === nt.dataset.noteId); if (note) { show(x, y, `<h3>${esc(titleOf(note))}</h3>`, [noteMenu(note, c)]); return; }
    const list = t.closest<HTMLElement>("[data-list]"), l = list && S.lists.find((q) => q.id === list.dataset.list);
    if (l) { show(x, y, `<h3>${esc(l.name)}</h3>`, [[{ t: "Open", ic: "right", run: () => c.go(`#/lists/${l.id}`) }, { t: "Add a company", ic: "plus", run: () => openSearch({ hint: `Add to “${l.name}”`, pick: (r) => { if (!l.items.includes(r.t)) toggleIn(l, r.t); toast(`${r.n} is on “${l.name}”`); } }) }, ...(l.items.length > 1 ? [{ t: "Compare the first five", ic: "compare", run: () => c.go(`#/compare/${l.items.slice(0, 5).join(",")}`) }] : []), { t: "Rename", ic: "edit", run: () => listBox(l) }], S.lists.length > 1 ? [{ t: "Delete this list", ic: "trash", run: () => { const i = S.lists.indexOf(l); S.lists.splice(i, 1); if (S.list === l.id) S.list = S.lists[0].id; save("lists"); if (c.page() === "lists") c.go(`#/lists/${S.list}`); toast(`“${l.name}” deleted`, () => { S.lists.splice(i, 0, l); save("lists"); }); } }] : []]); return; }
    const href = a?.getAttribute("href") ?? t.closest<HTMLElement>("tr[data-href]")?.dataset.href ?? "", hit = /^#\/c\/([^/?]+)/.exec(href)?.[1] ?? t.closest<HTMLElement>("[data-hover]")?.dataset.hover ?? t.closest<HTMLElement>("li[data-t]")?.dataset.t, r = hit ? find(decodeURIComponent(hit)) : undefined, table = t.closest("table"), own = c.row();
    const last: Item[] = [...(table ? [{ t: "Copy this table", ic: "copy", run: () => void copy(cells(table), "Table copied. You can paste it into a spreadsheet") }] : [])];
    if (r) { show(x, y, `<header>${mark(r, 26)}<b>${esc(r.n)}</b><small>${r.t}</small></header>`, [...company(r, c, r === own, x, y), [...last, { t: "Copy link", ic: "copy", run: () => void copy(url(`#/c/${r.t}`), "Link copied") }]]); return; }
    if (a) { show(x, y, "", [[{ t: "Open", ic: "right", run: () => c.go(href) }, { t: "Open in a new tab", ic: "out", run: () => { open(href); } }, { t: "Copy link", ic: "copy", run: () => void copy(url(href), "Link copied") }]]); return; }
    const page: Item[] = [{ t: "Back", ic: "left", run: () => history.back() }, { t: "Forward", ic: "right", run: () => history.forward() }, { t: "Copy link to this page", ic: "copy", run: () => void copy(location.href, "Link copied") }], app: Item[] = [{ t: "Search", ic: "search", key: "/", run: c.search }, { t: c.dark() ? "Light colors" : "Dark colors", ic: c.dark() ? "sun" : "moon", run: c.theme }, { t: "Explain this page", ic: "help", key: "?", run: c.help }];
    show(x, y, own ? `<header>${mark(own, 26)}<b>${esc(own.n)}</b><small>${own.t}</small></header>` : "", own ? [...company(own, c, true, x, y), [...last, page[0], page[2]]] : [[...last, ...page], app]);
  });
}
