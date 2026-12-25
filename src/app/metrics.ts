import type { Row } from "./db";
import { chg, count, mil, mult, pct, usd } from "./fmt";

export interface Metric { k: string; name: string; short: string; about: string; get: (r: Row) => number | null; show: (v: number | null) => string; kind: "money" | "share" | "times" | "price" | "number"; /** Sign and color say up or down. */ move?: boolean; /** What people type in a filter: percent or billions. */ unit: 1 | 100 | 0.001; suffix: string }
const div = (a: number | null, b: number | null) => (a == null || b == null || b <= 0 ? null : a / b);
const pos = (a: number | null, b: number | null) => (a == null || b == null || b <= 0 || a <= 0 ? null : a / b);
const M = (k: string, name: string, short: string, about: string, get: Metric["get"], kind: Metric["kind"], move = false): Metric =>
  ({ k, name, short, about, get, kind, move, unit: kind === "share" ? 100 : kind === "money" ? 0.001 : 1, suffix: kind === "share" ? "%" : kind === "money" ? "billion $" : kind === "times" ? "times" : kind === "price" ? "$" : "", show: kind === "money" ? mil : kind === "share" ? (move ? chg : pct) : kind === "times" ? mult : kind === "price" ? usd : (v) => (v == null ? "–" : count(v)) });

export const METRICS: Metric[] = [
  M("cap", "Market value", "Market value", "What the whole company costs at its share price: the price of one share times the number of shares. Also called market cap.", (r) => r.cap, "money"),
  M("p", "Share price", "Price", "The closing price of one share, from the SEC’s own files. They come out two to four weeks late.", (r) => r.p, "price"),
  M("d5", "Price, one week", "1 week", "How far the share price moved over the last five trading days in the data.", (r) => r.d5, "share", true),
  M("d21", "Price, one month", "1 month", "How far the share price moved over the last 21 trading days in the data.", (r) => r.d21, "share", true),
  M("ytd", "Price, this year", "This year", "How far the share price moved since the last trading day of the year before.", (r) => r.ytd, "share", true),
  M("y1", "Price, one year", "1 year", "How far the share price moved over a year.", (r) => r.y1, "share", true),
  M("off", "Below its high", "From high", "How far the price is below its highest close of the last year.", (r) => (r.p != null && r.hi ? r.p / r.hi - 1 : null), "share", true),
  M("rev", "Sales", "Sales", "Everything the company sold in the last 12 months, before any costs. Also called revenue.", (r) => r.rev, "money"),
  M("net", "Profit", "Profit", "What was left of the last 12 months of sales after every cost and tax. Also called net income.", (r) => r.net, "money"),
  M("free", "Free cash", "Free cash", "Cash the business brought in during its last full year, less what it spent on buildings and equipment. It’s the money it can choose what to do with.", (r) => r.free, "money"),
  M("g", "Sales growth", "Growth", "Sales of the last 12 months against the 12 months before.", (r) => r.g, "share", true),
  M("qg", "Sales growth, last quarter", "Quarter", "Sales of the newest quarter against the same quarter a year before.", (r) => r.qg, "share", true),
  M("g3", "Sales growth per year, three years", "3-year growth", "The steady yearly growth that leads from sales three years ago to the last full year.", (r) => r.g3, "share", true),
  M("gm", "Gross margin", "Gross margin", "What’s left of a dollar of sales after the direct cost of what was sold.", (r) => r.gm, "share"),
  M("om", "Operating margin", "Operating margin", "What’s left of a dollar of sales after all the costs of running the business, before interest and tax.", (r) => r.om, "share"),
  M("nm", "Profit margin", "Profit margin", "What the company keeps of a dollar of sales after everything.", (r) => r.nm, "share"),
  M("roe", "Return on equity", "Return on equity", "Profit against the money shareholders have in the business. High numbers can also come from having a lot of debt.", (r) => r.roe, "share"),
  M("pe", "Price to earnings", "P/E", "What people pay for one dollar of yearly profit. At 20, the company costs 20 years of today’s profit. Empty when it lost money.", (r) => pos(r.cap, r.net), "times"),
  M("ps", "Price to sales", "P/S", "Market value against a year of sales.", (r) => pos(r.cap, r.rev), "times"),
  M("pf", "Price to cash", "P/FCF", "Market value against a year of free cash.", (r) => pos(r.cap, r.free), "times"),
  M("pb", "Price to book", "P/B", "Market value against what’s left for shareholders on the balance sheet. People use it most for banks.", (r) => pos(r.cap, r.eq), "times"),
  M("dy", "Dividend yield", "Dividend", "The dividends paid in the last full year against what the company costs now.", (r) => (r.dv ? div(r.dv, r.cap) : r.cap && r.net != null ? 0 : null), "share"),
  M("by", "Paid back to shareholders", "Paid back", "Dividends and share buybacks of the last full year against what the company costs now.", (r) => (r.cap ? ((r.dv ?? 0) + (r.bb ?? 0)) / r.cap : null), "share"),
  M("cash", "Cash and investments", "Cash", "Cash and what it can turn into cash within a year, on the last day of the quarter.", (r) => r.cash, "money"),
  M("debt", "Debt", "Debt", "Bonds and loans on the last day of the quarter.", (r) => r.debt, "money"),
  M("spare", "Cash less debt", "Cash less debt", "Below zero means it owes more than it has in cash.", (r) => (r.cash == null || r.debt == null ? null : r.cash - r.debt), "money"),
  M("eps", "Earnings per share", "EPS", "The profit of the last 12 months that belongs to one share.", (r) => r.eps, "price"),
];
const map = new Map(METRICS.map((m) => [m.k, m]));
export const metric = (k: string) => map.get(k)!;
export const val = (r: Row, k: string) => map.get(k)!.get(r);
export const say = (r: Row, k: string) => { const m = map.get(k)!; return m.show(m.get(r)); };
