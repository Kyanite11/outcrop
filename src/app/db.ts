/** Everything the app knows about companies. One small file holds a row for each, the full history loads when it is needed. */
export interface Row {
  t: string; n: string; s: string; i: string; x: string; c: number;
  /** The last day of the 12 months that sales and profit add up. */
  te: string | null; cap: number | null; p: number | null; d5: number | null; d21: number | null; ytd: number | null; y1: number | null; hi: number | null; lo: number | null; spark: string;
  rev: number | null; net: number | null; g: number | null; qg: number | null; g3: number | null; gm: number | null; om: number | null; nm: number | null;
  free: number | null; cash: number | null; debt: number | null; eq: number | null; roe: number | null; eps: number | null; sh: number | null; dps: number | null; bb: number | null; dv: number | null;
  end: string; last: string | null; next: string | null; m: number;
}
export type Col = (number | null)[];
export type Tab = { end: string[]; src: string[]; made?: number[] } & Partial<Record<string, Col>>;
export type Filed = [form: string, filed: string, period: string, accn: string, doc: string, items: string];
export interface Detail {
  legal: string; all: string[]; web: string; city?: string; state?: string; fye?: string; former?: string[];
  y: Tab; q: Tab; w: { d: number[]; p: number[] } | null; m: number[] | null; splits: [string, number][]; f: Filed[];
}
export interface Fund { d: number[]; p: number[]; m: number[] }

export let rows: Row[] = [];
export let closeDay: string | null = null;
export let builtDay = "";
export let days: number[] = [];
export let funds: Record<string, Fund> = {};
export let sectors: string[] = [];
let shards = 256;
const byT = new Map<string, Row>(), rank = new Map<Row, number>();
const base = import.meta.env.BASE_URL;

export async function start() {
  const r = await fetch(`${base}data/index.json`);
  if (!r.ok) throw new Error("no data");
  const j = await r.json() as { built: string; close: string | null; days: number[]; shards: number; industries: string[]; cols: string[]; rows: unknown[][]; funds: Record<string, Fund> };
  rows = j.rows.map((v) => { const o: Record<string, unknown> = {}; j.cols.forEach((k, i) => { o[k] = k === "i" ? j.industries[v[i] as number] : v[i]; }); return o as unknown as Row; });
  rows.forEach((x, i) => { byT.set(x.t, x); rank.set(x, i); });
  builtDay = j.built; closeDay = j.close; days = j.days; shards = j.shards; funds = j.funds;
  const size = new Map<string, number>(); for (const x of rows) size.set(x.s, (size.get(x.s) ?? 0) + (x.cap ?? 0));
  sectors = [...size].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}
export const find = (t?: string) => byT.get((t ?? "").toUpperCase().replace(".", "-"));
export const rankOf = (r: Row) => rank.get(r) ?? 9e9;

const loading = new Map<number, Promise<Record<string, Detail>>>();
export function detail(r: Row): Promise<Detail> {
  const n = r.c % shards;
  let p = loading.get(n);
  if (!p) { p = fetch(`${base}data/c/${n}.json`).then((x) => { if (!x.ok) throw new Error("no data"); return x.json(); }); p.catch(() => loading.delete(n)); loading.set(n, p); }
  return p.then((s) => s[r.t]);
}
export const details = (list: Row[]) => Promise.all(list.map((r) => detail(r).then((d) => [r, d] as const)));

// ---- Dates
export const dayOf = (n: number) => `${String(n).slice(0, 4)}-${String(n).slice(4, 6)}-${String(n).slice(6)}`;
export const num = (iso: string) => +iso.replaceAll("-", "");
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => local(new Date());
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** The weekly closes, with the last three months day by day. */
export function priceLine(d: { w: { d: number[]; p: number[] } | null; m: number[] | null }): { d: number[]; p: number[] } | null {
  if (!d.w) return null;
  if (!d.m || !d.m.length) return d.w;
  const dd = days.slice(-d.m.length), cut = dd[0], i = d.w.d.findIndex((x) => x >= cut), n = i < 0 ? d.w.d.length : i;
  return { d: [...d.w.d.slice(0, n), ...dd], p: [...d.w.p.slice(0, n), ...d.m] };
}
export const fundLine = (k: string) => { const f = funds[k]; return f ? priceLine({ w: f, m: f.m }) : null; };
/** The last close on or before a day. */
export function closeOn(l: { d: number[]; p: number[] }, day: number): number | null {
  let a = 0, b = l.d.length - 1; if (!l.d.length || l.d[0] > day) return null;
  while (a < b) { const m = (a + b + 1) >> 1; if (l.d[m] <= day) a = m; else b = m - 1; }
  return l.p[a];
}
/** How many of today's shares one share of that day became. */
export const splitSince = (d: Detail, iso: string) => d.splits.reduce((k, [day, n]) => (day > iso ? k * n : k), 1);

export const accnUrl = (r: Row, accn: string, doc = "") => `https://www.sec.gov/Archives/edgar/data/${r.c}/${accn.includes("/") ? accn : `${accn.replaceAll("-", "")}/${doc || `${accn}-index.htm`}`}`;
/** After results come out it takes days to weeks until the full report, and with it the numbers, reach the SEC's data. */
export const waiting = (r: Row) => !!r.last && !!r.end && between(r.end, r.last) > 95;
export const tv = (r: Row) => `${/nasdaq/i.test(r.x) ? "NASDAQ" : /nyse/i.test(r.x) ? "NYSE" : "OTC"}:${r.t.replace("-", ".")}`;
