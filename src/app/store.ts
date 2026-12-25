import { addDays, waiting, builtDay, between, closeDay, find, rows, today, type Row } from "./db";
import { metric } from "./metrics";
import { chg, dShort, mult, pct, usd } from "./fmt";

/** What a person adds. It stays in this browser and never leaves it. */
export interface Trade { id: string; t: string; side: "buy" | "sell"; shares: number; price: number; date: string }
export interface List { id: string; name: string; items: string[] }
export interface Reason { id: string; t: string; k: string; op: ">" | "<"; v: number; made: string; was: number | null }
export interface Alert { id: string; t: string; op: ">" | "<"; v: number; made: string }
export interface Screen { id: string; name: string; f: Record<string, [number | null, number | null]>; s: string[]; by: string; dir: 1 | -1 }
/** One line of history that the data itself no longer shows, like a list that was deleted. */
export interface Entry { id: string; at: string; k: "trades" | "plans" | "notes" | "lists"; title: string; sub?: string; t?: string; gone?: boolean; /** What it was about, so taking it back takes the line away too. */ key?: string }
export interface Data {
  v: 2; sample: boolean; trades: Trade[]; lists: List[]; reasons: Reason[]; alerts: Alert[]; notes: Record<string, { text: string; at: string }>; screens: Screen[]; seen: string[]; recent: string[]; log: Entry[];
  theme: "light" | "dark" | "auto"; panel: boolean; nav: boolean; list: string; period: string; bench: string; cash: number;
  /** How Home is arranged, if a person changed it. */ home?: { k: string; w: number }[]; /** The welcome was shown. */ met?: boolean; /** Own trades and reasons, put aside while the sample is on. */ kept?: { trades: Trade[]; reasons: Reason[] };
}
const KEY = "outcrop2";
let uid = Date.now();
export const id = () => (uid++).toString(36);
const T = (t: string, shares: number, price: number, date: string): Trade => ({ id: id(), t, side: "buy", shares, price, date });
const fresh = (): Data => ({
  v: 2, sample: true, trades: [], lists: [{ id: "main", name: "Watching", items: ["NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "TSLA", "COST", "NFLX", "DIS", "NKE", "LLY", "JPM"] }, { id: "chips", name: "Chips", items: ["NVDA", "AVGO", "AMD", "MU", "INTC", "QCOM", "TXN"] }],
  reasons: [], alerts: [], notes: {}, screens: [], seen: [], recent: [], log: [], theme: "light", panel: true, nav: true, list: "main", period: "d21", bench: "SPY", cash: 0,
});
const read = (): Data | null => { try { const j = JSON.parse(localStorage.getItem(KEY) ?? "null"); return j?.v === 2 ? { ...fresh(), ...j } : null; } catch { return null; } };
export let S: Data = read() ?? fresh();
type What = "trades" | "lists" | "reasons" | "alerts" | "notes" | "screens" | "theme" | "view" | "home" | "all";
const ears = new Set<(w: What) => void>();
export const on = (f: (w: What) => void) => { ears.add(f); return () => { ears.delete(f); }; };
export function save(w: What) { note(w); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* a private window forgets it */ } for (const f of [...ears]) f(w); }

// ---- History. Every save is compared with the one before it.
const shot = () => ({ sample: S.sample, trades: new Map(S.trades.map((x) => [x.id, { ...x }])), reasons: new Map(S.reasons.map((x) => [x.id, x])), alerts: new Map(S.alerts.map((x) => [x.id, x])), lists: new Map(S.lists.map((l) => [l.id, { name: l.name, items: [...l.items] }])) });
let was: ReturnType<typeof shot> | null = null;
const nameOf = (t: string) => find(t)?.n ?? t;
export function log(k: Entry["k"], title: string, o: Partial<Entry> = {}) { S.log.push({ id: id(), at: new Date().toISOString(), k, title, ...o }); if (S.log.length > 500) S.log.splice(0, S.log.length - 500); }
/** A change that is taken back within a minute leaves no trace. */
const undone = (key: string) => { const i = S.log.findLastIndex((x) => x.key === key); if (i < 0 || Date.now() - Date.parse(S.log[i].at) > 6e4) return false; S.log.splice(i, 1); return true; };
function note(w: What) {
  const now = shot(), old = was; was = now; if (!old || w === "all" || w === "view" || w === "theme" || w === "home" || w === "notes") return;
  if (old.sample === now.sample) {
    for (const [i, x] of old.trades) { const y = now.trades.get(i), txt = (q: Trade) => `${q.side === "buy" ? "Bought" : "Sold"} ${q.shares} at ${usd(q.price)}, ${dShort(q.date)}`; if (!y) log("trades", `Removed a trade in ${nameOf(x.t)}`, { sub: txt(x), t: x.t, gone: true, key: `t${i}` }); else if (txt(x) !== txt(y)) log("trades", `Changed a trade in ${nameOf(x.t)}`, { sub: `Was: ${txt(x)}`, t: x.t }); }
    for (const [i, x] of old.reasons) if (!now.reasons.has(i)) log("plans", `Took back a reason to own ${nameOf(x.t)}`, { sub: claimText(x), t: x.t, gone: true, key: `r${i}` });
    for (const i of now.trades.keys()) if (!old.trades.has(i)) undone(`t${i}`); for (const i of now.reasons.keys()) if (!old.reasons.has(i)) undone(`r${i}`);
  }
  for (const [i, x] of old.alerts) if (!now.alerts.has(i)) log("plans", `Removed a price alert for ${nameOf(x.t)}`, { sub: `${x.op === ">" ? "Above" : "Below"} ${usd(x.v)}`, t: x.t, gone: true, key: `a${i}` }); for (const i of now.alerts.keys()) if (!old.alerts.has(i)) undone(`a${i}`);
  for (const [i, l] of now.lists) { const o = old.lists.get(i); if (!o) { if (!undone(`l${i}`)) log("lists", `Made the list “${l.name}”`, { key: `n${i}` }); continue; } if (o.name !== l.name) log("lists", `Renamed “${o.name}” to “${l.name}”`);
    for (const t of l.items) if (!o.items.includes(t) && !undone(`-${i}${t}`)) log("lists", `Added ${nameOf(t)} to “${l.name}”`, { t, key: `+${i}${t}` }); for (const t of o.items) if (!l.items.includes(t) && !undone(`+${i}${t}`)) log("lists", `Took ${nameOf(t)} off “${l.name}”`, { t, gone: true, key: `-${i}${t}` }); }
  for (const [i, l] of old.lists) if (!now.lists.has(i) && !undone(`n${i}`)) log("lists", `Deleted the list “${l.name}”`, { gone: true, key: `l${i}` });
}

/** The first visit gets a sample portfolio, so every page has something in it. The trades are made up and the prices aren't. */
export function seed(priceOn: (t: string, day: string) => number | null) {
  if (S.trades.length || !S.sample) return;
  const plan: [string, number, string][] = [["NVDA", 60, "2024-06-14"], ["COST", 8, "2024-04-12"], ["MSFT", 14, "2024-09-13"], ["AAPL", 30, "2025-04-11"], ["AMZN", 26, "2024-08-09"], ["LLY", 6, "2025-02-14"], ["NKE", 40, "2025-01-10"], ["DIS", 45, "2024-11-15"]];
  S.trades = plan.flatMap(([t, n, d]) => { const p = priceOn(t, d); return p ? [T(t, n, +p.toFixed(2), d)] : []; });
  const R = (t: string, k: string, op: ">" | "<", v: number): Reason => ({ id: id(), t, k, op, v, made: S.trades.find((x) => x.t === t)?.date ?? today(), was: null });
  S.reasons = [R("NVDA", "g", ">", 0.25), R("NVDA", "nm", ">", 0.45), R("COST", "g", ">", 0.05), R("COST", "spare", ">", 0), R("MSFT", "om", ">", 0.4), R("AAPL", "by", ">", 0.02), R("AMZN", "g", ">", 0.1), R("LLY", "g", ">", 0.2), R("NKE", "g", ">", 0.02), R("DIS", "free", ">", 5000)];
  save("all");
}
export function clearSample() { S = { ...S, sample: false, trades: S.kept?.trades ?? [], reasons: S.kept?.reasons ?? [], kept: undefined }; save("all"); }
/** Puts a person’s own trades aside, so the sample can take their place for a while. Seeding fills it. */
export function wantSample() { if (S.sample) return; S = { ...S, sample: true, kept: { trades: S.trades, reasons: S.reasons }, trades: [], reasons: [] }; }
export function replaceAll(d: Data) { S = { ...fresh(), ...d }; save("all"); }
export function reset() { const { theme } = S; S = { ...fresh(), theme }; save("all"); }

// ---- Lists
export const listNow = () => S.lists.find((l) => l.id === S.list) ?? S.lists[0];
export const rowsOf = (l: List) => l.items.map(find).filter((r): r is Row => !!r);
export const isWatched = (t: string) => S.lists.some((l) => l.items.includes(t));
export function toggleIn(l: List, t: string) { l.items = l.items.includes(t) ? l.items.filter((x) => x !== t) : [t, ...l.items]; save("lists"); }
/** Everything a person owns or watches. */
export const mine = (): Row[] => [...new Set([...holdings().map((h) => h.r), ...S.lists.flatMap(rowsOf)])];

// ---- Holdings, at average cost
export interface Holding { r: Row; shares: number; cost: number; value: number | null; gain: number | null; made: number; first: string }
/** Filled in once the company files are here, because a split changes how many shares an old trade stands for. */
export const splitsOf = new Map<string, [string, number][]>();
export const factor = (t: string, date: string) => (splitsOf.get(t) ?? []).reduce((k, [d, n]) => (d > date ? k * n : k), 1);
export function holdings(): Holding[] {
  const m = new Map<string, Holding>();
  for (const x of [...S.trades].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const r = find(x.t); if (!r) continue;
    const h = m.get(x.t) ?? { r, shares: 0, cost: 0, value: null, gain: null, made: 0, first: x.date }; m.set(x.t, h);
    const n = x.shares * factor(x.t, x.date), total = x.shares * x.price;
    if (x.side === "buy") { h.shares += n; h.cost += total; }
    else { const part = Math.min(1, h.shares ? n / h.shares : 0), c = h.cost * part; h.made += total - c; h.cost -= c; h.shares = Math.max(0, h.shares - n); }
  }
  for (const h of m.values()) if (h.r.p != null) { h.value = h.shares * h.r.p; h.gain = h.value - h.cost; }
  return [...m.values()].filter((h) => h.shares > 1e-9).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
}
export const closed = () => S.trades.length ? [...new Set(S.trades.map((x) => x.t))] : [];
export const hold = (t: string) => holdings().find((h) => h.r.t === t);

// ---- Reasons
export const CLAIMS: { k: string; op: ">" | "<"; v: number; text: string }[] = [
  { k: "g", op: ">", v: 0.1, text: "Sales keep growing" }, { k: "nm", op: ">", v: 0.1, text: "It keeps enough of each dollar" }, { k: "gm", op: ">", v: 0.4, text: "Its products stay worth far more than they cost" },
  { k: "free", op: ">", v: 0, text: "It brings in more cash than it spends" }, { k: "spare", op: ">", v: 0, text: "It has more cash than debt" }, { k: "roe", op: ">", v: 0.15, text: "It earns a lot on shareholders’ money" },
  { k: "pe", op: "<", v: 25, text: "It isn’t too expensive" }, { k: "dy", op: ">", v: 0.02, text: "It pays a dividend" }, { k: "by", op: ">", v: 0.02, text: "It pays money back to shareholders" }, { k: "om", op: ">", v: 0.2, text: "The business itself earns well" },
];
export const claimText = (x: Reason) => {
  const m = metric(x.k), v = m.kind === "share" ? pct(x.v, x.v * 100 % 1 ? 1 : 0) : m.kind === "times" ? mult(x.v).replace(".0", "") : m.show(x.v), up = x.op === ">";
  const t: Record<string, string> = { g: `Sales grow ${up ? "more" : "less"} than ${v} a year`, qg: `Sales of the last quarter grow ${up ? "more" : "less"} than ${v}`, nm: `Keeps ${up ? "more" : "less"} than ${v} of each dollar`, gm: `Gross margin ${up ? "above" : "below"} ${v}`, om: `Operating margin ${up ? "above" : "below"} ${v}`, spare: x.v === 0 ? (up ? "More cash than debt" : "More debt than cash") : `Cash less debt ${up ? "above" : "below"} ${v}`, free: x.v === 0 && up ? "Brings in more cash than it spends" : `Free cash ${up ? "above" : "below"} ${v} a year`, pe: `Costs ${up ? "more" : "less"} than ${v} years of profit`, dy: `Dividend ${up ? "above" : "below"} ${v}`, by: `Pays back ${up ? "more" : "less"} than ${v} a year`, roe: `Return on equity ${up ? "above" : "below"} ${v}` };
  return t[x.k] ?? `${m.name} ${up ? "above" : "below"} ${v}`;
};
/** true holds, false broke, null can't be checked. */
export const check = (x: Reason): boolean | null => { const r = find(x.t), v = r ? metric(x.k).get(r) : null; return v == null ? null : x.op === ">" ? v > x.v : v < x.v; };

was = shot();

// ---- What the bell says
export interface News { id: string; r: Row; kind: "broke" | "price" | "report" | "soon"; title: string; text: string; date: string }
export function bell(): News[] {
  const out: News[] = [], now = today();
  for (const x of S.reasons) { const r = find(x.t); if (r && check(x) === false) out.push({ id: `b${x.id}${r.end}`, r, kind: "broke", title: `A reason to own ${r.n} isn’t true anymore`, text: `${claimText(x)}. It’s ${metric(x.k).show(metric(x.k).get(r))} now.`, date: r.last ?? r.end }); }
  for (const a of S.alerts) { const r = find(a.t); if (r?.p != null && (a.op === ">" ? r.p >= a.v : r.p <= a.v)) out.push({ id: `p${a.id}`, r, kind: "price", title: `${r.n} is ${a.op === ">" ? "above" : "below"} ${usd(a.v)}`, text: `It closed at ${usd(r.p)} on ${dShort(closeDay!)}.`, date: closeDay ?? now }); }
  for (const r of mine()) {
    if (r.last && between(r.last, builtDay) <= 21) out.push({ id: `r${r.t}${r.last}`, r, kind: "report", title: `${r.n} reported results`, text: waiting(r) ? "The full report with the new numbers isn’t filed yet." : r.qg == null ? "The new numbers are in." : `Sales ${r.qg >= 0 ? "grew" : "fell"} ${chg(Math.abs(r.qg)).slice(1)} against the same quarter a year before.`, date: r.last });
    if (r.next && between(now, r.next) >= 0 && between(now, r.next) <= 14) out.push({ id: `s${r.t}${r.next}`, r, kind: "soon", title: `${r.n} should report soon`, text: `Around ${dShort(r.next)}, going by last year’s date.`, date: r.next });
  }
  const order = { broke: 0, price: 1, report: 2, soon: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || (a.kind === "soon" ? (a.date < b.date ? -1 : 1) : a.date > b.date ? -1 : 1));
}
export const unread = () => bell().filter((x) => !S.seen.includes(x.id));
export function visit(t: string) { S.recent = [t, ...S.recent.filter((x) => x !== t)].slice(0, 12); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* same */ } }
export { addDays, rows };
