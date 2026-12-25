import { find, type Row } from "./db";
import { S, id, log, save } from "./store";

/** Notes and the pictures in them. They live in this browser's own database, because pictures are too large for where the rest is kept. */
export interface Note { id: string; title: string; html: string; /** Tickers it was linked to by hand. */ cos: string[]; made: string; at: string }
export let N: Note[] = [];
let db: IDBDatabase | null = null; const urls = new Map<string, string>(), other = "BroadcastChannel" in window ? new BroadcastChannel("outcrop-notes") : null;
const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const shelf = (n: "notes" | "pics", w = false) => db!.transaction(n, w ? "readwrite" : "readonly").objectStore(n);
const order = () => N.sort((a, b) => (a.at < b.at ? 1 : -1));
const all = async () => { if (db) { N = (await ask(shelf("notes").getAll())) as Note[]; order(); } };

export async function startNotes() {
  try { const r = indexedDB.open("outcrop", 1); r.onupgradeneeded = () => { r.result.createObjectStore("notes", { keyPath: "id" }); r.result.createObjectStore("pics", { keyPath: "id" }); }; db = await ask(r); await all(); } catch { db = null; /* a private window: notes last until it's closed */ }
  // Notes from before they had a page of their own.
  for (const [t, n] of Object.entries(S.notes)) { const at = `${n.at}T12:00:00.000Z`; await write({ id: id(), title: `Notes on ${find(t)?.n ?? t}`, html: n.text.split(/\n+/).map((x) => `<p>${plain(x)}</p>`).join(""), cos: [t], made: at, at }); } if (Object.keys(S.notes).length) { S.notes = {}; save("notes"); }
  if (db) { const used = new Set(N.flatMap((n) => [...n.html.matchAll(/data-pic="([^"]+)"/g)].map((m) => m[1]))); for (const k of (await ask(shelf("pics").getAllKeys())) as string[]) if (!used.has(k)) shelf("pics", true).delete(k); }
  other?.addEventListener("message", () => void all().then(() => save("notes")));
}
const plain = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
async function write(n: Note) { const i = N.findIndex((x) => x.id === n.id); if (i < 0) N.push(n); else N[i] = n; order(); if (db) await ask(shelf("notes", true).put(n)); }
export async function putNote(n: Note, quiet = false) { n.at = new Date().toISOString(); await write(n); if (!quiet) save("notes"); other?.postMessage(1); }
export const newNote = (o: Partial<Note> = {}): Note => { const at = new Date().toISOString(); return { id: id(), title: "", html: "", cos: [], made: at, at, ...o }; };
export async function dropNote(n: Note) { N = N.filter((x) => x.id !== n.id); const key = `d${n.id}`; log("notes", `Deleted “${titleOf(n)}”`, { gone: true, key, t: aboutOf(n)[0]?.t }); if (db) await ask(shelf("notes", true).delete(n.id)); save("notes"); other?.postMessage(1); return async () => { S.log = S.log.filter((x) => x.key !== key); await write(n); save("notes"); }; }
export const isEmpty = (n: Note) => !n.title.trim() && !textOf(n) && !/data-pic/.test(n.html);

// ---- Pictures
/** A picture is made small enough to keep, 1,600 pixels at the most. */
export async function putPic(f: Blob): Promise<string> {
  const b = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); b.close();
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("picture"))), "image/webp", 0.88)), key = id(); if (db) await ask(shelf("pics", true).put({ id: key, blob })); urls.set(key, URL.createObjectURL(blob)); return key;
}
export async function picUrl(key: string) { if (!urls.has(key) && db) { const p = (await ask(shelf("pics").get(key))) as { blob: Blob } | undefined; if (p) urls.set(key, URL.createObjectURL(p.blob)); } return urls.get(key) ?? ""; }

// ---- What may be in a note. Everything typed, pasted or brought back from a file goes through here.
const KEEP: Record<string, string> = { P: "p", DIV: "p", B: "b", STRONG: "b", I: "i", EM: "i", U: "u", S: "s", STRIKE: "s", DEL: "s", H1: "h2", H2: "h2", H3: "h3", H4: "h3", UL: "ul", OL: "ol", LI: "li", BR: "br", A: "a", IMG: "img", BLOCKQUOTE: "p", FIGURE: "p" }, GONE = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "SVG", "HEAD", "TITLE", "META", "TEMPLATE", "NOSCRIPT"]);
export function clean(html: string | Node): string {
  const from = typeof html === "string" ? new DOMParser().parseFromString(html, "text/html").body : html;
  const walk = (n: Node, block: boolean): string => [...n.childNodes].map((x): string => {
    if (x.nodeType === 3) return plain(x.textContent ?? ""); if (x.nodeType !== 1 || GONE.has((x as Element).tagName.toUpperCase())) return ""; const e = x as HTMLElement; if (e.classList.contains("only-screen")) return "";
    let t = KEEP[e.tagName]; if (t === "p" && block && e.tagName !== "P") { const inner = walk(e, true); return e.querySelector("p,div,ul,ol,h1,h2,h3,li") ? inner : `<p>${inner}</p>`; }
    if (t === "a") { const k = e.dataset.t; if (k && find(k)) return `<a data-t="${k}">${plain(find(k)!.n)}</a>`; const h = e.getAttribute("href") ?? ""; return /^https?:\/\//i.test(h) ? `<a href="${plain(h).replace(/"/g, "&quot;")}">${walk(e, false)}</a>` : walk(e, false); }
    if (t === "img") { const p = e.dataset.pic; return p && /^\w+$/.test(p) ? `<img data-pic="${p}"${e.dataset.w === "half" ? ' data-w="half"' : ""}>` : ""; } if (t === "br") return "<br>";
    let inner = walk(e, block && !t); if (!t) { const st = e.style; if (/bold|[6-9]00/.test(st.fontWeight) && inner.trim()) inner = `<b>${inner}</b>`; if (st.fontStyle === "italic" && inner.trim()) inner = `<i>${inner}</i>`; return inner; }
    if (t === "b" && e.style.fontWeight === "normal") return inner; const at = t === "ul" && e.dataset.k === "check" ? ' data-k="check"' : t === "li" && e.dataset.done ? ' data-done="1"' : ""; if (t === "p" && /<(ul|ol|h2|h3|p)\b/.test(inner)) return inner; return `<${t}${at}>${inner}</${t}>`;
  }).join("");
  return walk(from, true).trim();
}
const box = document.createElement("template");
export const textOf = (n: Note) => { box.innerHTML = n.html.replace(/<\/(p|li|h2|h3)>|<br>/g, " $&"); return (box.content.textContent ?? "").replace(/\s+/g, " ").trim(); };
export const titleOf = (n: Note) => n.title.trim() || textOf(n).slice(0, 60) || "New note";
/** Every company a note is about: linked by hand, or mentioned in the text. */
export const aboutOf = (n: Note): Row[] => [...new Set([...n.cos, ...[...n.html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1])])].map((t) => find(t)).filter((r): r is Row => !!r);
export const notesOn = (r: Row) => N.filter((n) => aboutOf(n).includes(r));
export const findNotes = (q: string) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return N.filter((n) => { const t = `${n.title} ${textOf(n)} ${aboutOf(n).map((r) => `${r.n} ${r.t}`).join(" ")}`.toLowerCase(); return w.every((x) => t.includes(x)); }); };

// ---- For the copy a person can save
const data = (b: Blob) => new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b); });
export async function dumpNotes() { const pics = db ? ((await ask(shelf("pics").getAll())) as { id: string; blob: Blob }[]) : []; return { notes: N, pics: await Promise.all(pics.map(async (p) => ({ id: p.id, data: await data(p.blob) }))) }; }
export async function restoreNotes(j: { notes?: Note[]; pics?: { id: string; data: string }[] }) {
  for (const p of j.pics ?? []) if (db && /^data:image\/(webp|png|jpeg);base64,/.test(p.data) && /^\w+$/.test(p.id)) { const s = atob(p.data.split(",")[1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); await ask(shelf("pics", true).put({ id: p.id, blob: new Blob([b], { type: p.data.slice(5, p.data.indexOf(";")) }) })); }
  for (const n of j.notes ?? []) if (typeof n?.id === "string" && /^\w+$/.test(n.id)) await write({ id: n.id, title: String(n.title ?? ""), html: clean(String(n.html ?? "")), cos: (n.cos ?? []).filter((t) => find(t)), made: String(n.made), at: String(n.at) }); save("notes");
}
export async function clearNotes() { N = []; if (db) { shelf("notes", true).clear(); await ask(shelf("pics", true).clear()); } }
