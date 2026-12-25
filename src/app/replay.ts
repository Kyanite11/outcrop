/** The replay: the last three years again, one week at a time. It only ever shows what was known in that week. */
import { dayOf } from "./db";
import { pct } from "./fmt";

/** Week it could be known, period, day filed, sales of the quarter, against a year before, sales of 12 months against a year before, kept of each dollar, profit per share, source. */
export type Rep = [w: number, end: string, filed: string, rev: number, qg: number | null, g: number | null, nm: number | null, eps: number | null, src: string];
export interface Co { t: string; p: number[]; r: Rep[] }
export type Why = { k: "g" | "nm" | "pe"; op: ">" | "<"; v: number } | null;
export interface Buy { t: string; w: number; shares: number; price: number; why: Why; broke?: number; sold?: { w: number; price: number } }
export interface Run { w: number; cash: number; buys: Buy[]; at: string; blind?: boolean }
export const MONEY = 10000;

let data: { weeks: number[]; spy: number[]; cos: Co[] } | null = null; const byT = new Map<string, Co>();
export async function loadReplay() { if (!data) { const r = await fetch(`${import.meta.env.BASE_URL}data/replay.json`); if (!r.ok) throw new Error("no replay data"); data = await r.json(); for (const c of data!.cos) byT.set(c.t, c); } return data!; }
export const co = (t: string) => byT.get(t);
export const weekDay = (w: number) => dayOf(data!.weeks[w]);
export const lastWeek = () => data!.weeks.length - 1;

/** The newest report that was out by that week. */
export const known = (c: Co, w: number) => { let x = c.r[0]; for (const r of c.r) if (r[0] <= w) x = r; return x; };
export const pe = (c: Co, w: number) => { const e = known(c, w)[7]; return e ? c.p[w] / e : null; };
export const measure = (c: Co, w: number, k: "g" | "nm" | "pe") => (k === "pe" ? pe(c, w) : known(c, w)[k === "g" ? 5 : 6]);
export const whyText = (y: Why) => !y ? "Just a hunch" : y.k === "g" ? `Sales grow more than ${pct(y.v, 0)} a year` : y.k === "nm" ? `Keeps more than ${pct(y.v, 0)} of each dollar` : `Costs less than ${Math.round(y.v)} years of profit`;
/** Reasons that fit what the company looks like that week, with some room to breathe. */
export function choices(c: Co, w: number): { why: Why; now: number | null }[] {
  const g = measure(c, w, "g"), nm = measure(c, w, "nm"), x = pe(c, w), out: { why: Why; now: number | null }[] = [];
  if (g != null && g > 0.03) out.push({ why: { k: "g", op: ">", v: Math.floor(g * 60) / 100 }, now: g });
  if (nm != null && nm > 0.03) out.push({ why: { k: "nm", op: ">", v: Math.floor(nm * 75) / 100 }, now: nm });
  if (x != null && x < 80) out.push({ why: { k: "pe", op: "<", v: Math.ceil(x * 1.3) }, now: x });
  return [...out, { why: null, now: null }];
}
export const holds = (b: Buy, w: number): boolean | null => { if (!b.why) return null; const c = co(b.t)!, v = measure(c, w, b.why.k); return v == null ? (b.why.k === "pe" && (known(c, w)[6] ?? 1) <= 0 ? false : null) : b.why.op === ">" ? v > b.why.v : v < b.why.v; };

const KEY = "outcrop-replay";
export const fresh = (): Run => ({ w: 0, cash: MONEY, buys: [], at: new Date().toISOString().slice(0, 10) });
export function readRun(): Run { try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Run | null; if (r && Number.isInteger(r.w) && r.w >= 0 && r.w <= lastWeek() && Array.isArray(r.buys) && r.buys.every((b) => co(b.t))) return r; } catch { /* start again */ } return fresh(); }
export const keepRun = (r: Run) => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* a private window forgets it */ } };

export const open = (r: Run) => r.buys.filter((b) => !b.sold);
/** Cash and shares on any week that has passed. Worked out from the trades, so the history can't disagree with them. */
export function worth(r: Run, w: number) { let cash = MONEY, inv = 0; for (const b of r.buys) { if (b.w > w) continue; cash -= b.shares * b.price; if (b.sold && b.sold.w <= w) cash += b.shares * b.sold.price; else inv += b.shares * co(b.t)!.p[w]; } return { cash, inv, all: cash + inv }; }
/** The same money in an S&P 500 fund. */
export const fund = (w: number) => (MONEY * data!.spy[w]) / data!.spy[0];

export function buy(r: Run, t: string, amount: number, why: Why) { const price = co(t)!.p[r.w], sum = Math.min(amount, r.cash); if (!(sum > 0)) return; r.buys.push({ t, w: r.w, shares: sum / price, price, why }); r.cash = worth(r, r.w).cash; keepRun(r); }
export function sell(r: Run, t: string) { const price = co(t)!.p[r.w]; for (const b of open(r)) if (b.t === t) b.sold = { w: r.w, price }; r.cash = worth(r, r.w).cash; keepRun(r); }

export type Event = { kind: "report"; t: string; rep: Rep; was: Rep | null; broke: Buy | null } | { kind: "fall"; t: string; by: number };
/** Moves on by one week and says what happened to the companies you hold. */
export function step(r: Run): Event[] {
  if (r.w >= lastWeek()) return []; r.w++; const out: Event[] = [];
  for (const t of new Set(open(r).map((b) => b.t))) {
    const c = co(t)!, i = c.r.findIndex((x) => x[0] === r.w); let broke: Buy | null = null;
    if (i >= 0) { for (const b of open(r)) if (b.t === t && b.why && b.broke == null && b.why.k !== "pe" && holds(b, r.w) === false) { b.broke = r.w; broke = b; } out.push({ kind: "report", t, rep: c.r[i], was: c.r[i - 1] ?? null, broke }); }
    for (const b of open(r)) if (b.t === t && b.why?.k === "pe" && b.broke == null && holds(b, r.w) === false) b.broke = r.w;
    const by = c.p[r.w] / c.p[r.w - 1] - 1; if (by < -0.15) out.push({ kind: "fall", t, by });
  }
  keepRun(r); return out;
}
/** Large companies you don't hold that reported in this week, the most surprising first. */
export const others = (r: Run, n = 4) => { const mine = new Set(open(r).map((b) => b.t)); return data!.cos.filter((c) => !mine.has(c.t)).flatMap((c) => { const x = c.r.find((y) => y[0] === r.w); return x && x[4] != null ? [{ c, x }] : []; }).slice(0, 40).sort((a, b) => Math.abs(b.x[4]!) - Math.abs(a.x[4]!)).slice(0, n); };
