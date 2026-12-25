import { rows, sectors, type Row } from "./db";
import { metric } from "./metrics";

/** Turns a plain sentence into filters. It runs here, on a list of words it knows, and shows what it understood. */
export type Limits = Record<string, [number | null, number | null]>;
export interface Asked { f: Limits; s: string[]; i: string; by?: string; dir?: 1 | -1; known: boolean }
const WORDS: [RegExp, string][] = [
  [/(p\/?e|price[- ]to[- ]earnings|times earnings|years of profit)/, "pe"], [/(gross margins?)/, "gm"], [/(operating margins?)/, "om"], [/(profit margins?|net margins?|margins?)/, "nm"], [/(growing|growth|grew|grow|sales up)/, "g"], [/(dividends?|yield(ing|s)?)/, "dy"],
  [/(market (value|cap)|worth|valued|big(ger)?|small(er)?)/, "cap"], [/(return on equity|roe)/, "roe"], [/(free cash)/, "free"], [/(profits?|net income|earn(ing|s)?)/, "net"], [/(sales|revenue)/, "rev"], [/(price to sales|p\/?s)/, "ps"], [/(paid back|buybacks?)/, "by"],
];
const SECT: [RegExp, string][] = [[/\b(tech|technology)\b/, "Technology"], [/\b(health ?care|health|medical)\b/, "Health care"], [/\b(banks?|insurers?|insurance|financials?)\b/, "Banks and insurance"], [/\b(energy|oil|gas)\b/, "Energy"], [/\b(retail(ers)?|restaurants?|stores?|shops?)\b/, "Retail and restaurants"], [/\b(cars?|automakers?|autos?)\b/, "Cars"], [/\b(property|real estate|reits?)\b/, "Property"], [/\b(utilit(y|ies)|electricity|power companies)\b/, "Utilities"], [/\b(media|telecom|streaming)\b/, "Media and telecom"], [/\b(industrials?|manufacturers?|airlines?)\b/, "Industrials"], [/\b(food|drinks?|consumer goods|clothes|clothing)\b/, "Consumer goods"], [/\b(materials|chemicals?|mining|miners?)\b/, "Materials"]];
const IND: [RegExp, string][] = [[/\b(chips?|semiconductors?|chipmakers?)\b/, "semiconductor"], [/\bsoftware\b/, "software"], [/\b(drug ?makers?|pharma\w*|drugs?)\b/, "pharmaceutical"], [/\b(biotechs?|biotechnology)\b/, "biological"], [/\bairlines?\b/, "air transportation"], [/\brestaurants?\b/, "eating"], [/\binsur(ers?|ance)\b/, "insurance"], [/\bbanks?\b/, "bank"], [/\b(gold)\b/, "gold"], [/\b(shoes?|footwear)\b/, "footwear"], [/\b(hotels?)\b/, "hotel"], [/\b(aerospace|aircraft)\b/, "aircraft"]];
const amount = (s: string, k: string) => { const m = /\$?\s*(\d+(?:[.,]\d+)?)\s*(%|percent|trillion|t\b|billion|bn|b\b|million|m\b|x\b|times)?/.exec(s); if (!m) return null; let v = +m[1].replace(",", "."); const u = m[2] ?? "", kind = metric(k).kind; if (kind === "share") v /= 100; else if (kind === "money") v *= /^t/.test(u) && u !== "times" ? 1e6 : /^m/.test(u) ? 1 : 1e3; return v; };
export function ask(text: string): Asked {
  let q = ` ${text.toLowerCase().replace(/[?!]/g, " ")} `; const f: Limits = {}, s: string[] = []; let i = "", by: string | undefined, dir: 1 | -1 | undefined, known = false;
  const put = (k: string, a: number | null, b: number | null) => { f[k] = [a ?? f[k]?.[0] ?? null, b ?? f[k]?.[1] ?? null]; known = true; }, eat = (re: RegExp, go: () => void) => { if (re.test(q)) { go(); q = q.replace(re, " "); } };
  eat(/\b(more|higher) cash than debt\b|\bno (net )?debt\b|\bdebt[- ]free\b/, () => put("spare", 0, null)); eat(/\b(more debt than cash|in debt|heavily indebted)\b/, () => put("spare", null, 0));
  eat(/\b(profitable|makes? (a )?(money|profit)|making money)\b/, () => put("net", 0, null)); eat(/\b(unprofitable|los(e|ing) money|loss[- ]making)\b/, () => put("net", null, 0));
  for (const [re, w] of IND) if (!i) eat(re, () => { i = w; known = true; }); if (!i) for (const [re, w] of SECT) eat(re, () => { if (sectors.includes(w)) { s.push(w); known = true; } });
  // "growing over 20%", "P/E under 15", "over 20% growth"
  const cmp = "(over|above|more than|at least|under|below|less than|at most|>|<|faster than)";
  for (let n = 0; n < 6; n++) {
    let hit = false;
    for (const [re, k] of WORDS) {
      const a = new RegExp(`${re.source}\\s*(?:of|is|at|by|ratio|rate)?\\s*${cmp}\\s*(\\$?\\s*[\\d.,]+\\s*(?:%|percent|trillion|billion|bn|million|b\\b|m\\b|t\\b|x\\b|times)?)`), b = new RegExp(`${cmp}\\s*(\\$?\\s*[\\d.,]+\\s*(?:%|percent|trillion|billion|bn|million|b\\b|m\\b|t\\b|x\\b|times)?)\\s*(?:in|of|a year)?\\s*(?:sales |yearly )?${re.source}`);
      const m = a.exec(q) ?? b.exec(q); if (!m) continue; const w = [...m].slice(1).find((x) => x && new RegExp(`^${cmp}$`).test(x))!, v = amount([...m].slice(1).find((x) => x && /\d/.test(x))!, k); if (v == null) continue;
      if (/under|below|less|most|</.test(w)) put(k, k === "pe" ? f[k]?.[0] ?? null : null, v); else put(k, v, null); q = q.replace(m[0], " "); hit = true; break;
    }
    if (!hit) break;
  }
  eat(/\b(cheap|undervalued|inexpensive)\b/, () => put("pe", null, 15)); eat(/\b(expensive|overvalued)\b/, () => put("pe", 40, null)); eat(/\b(fast[- ]growing|growing fast|high[- ]growth)\b/, () => put("g", 0.25, null)); eat(/\b(growing|grows?)\b/, () => put("g", 0, null)); eat(/\bshrinking\b/, () => put("g", null, 0));
  eat(/\b(high[- ]margins?)\b/, () => put("nm", 0.2, null)); eat(/\b(that pay|paying|pays?|with)\s+(a |high |big )?dividends?\b|\bdividend (payers|stocks|companies)\b/, () => put("dy", 0.02, null)); eat(/\b(big|large|giant|huge|mega)\b/, () => put("cap", 50000, null)); eat(/\b(small|tiny)\b/, () => put("cap", null, 2000)); eat(/\bmid[- ]?(size|cap)\w*\b/, () => put("cap", 2000, 10000));
  eat(/\b(fallen|down|crashed|beaten down|off their highs?)\b/, () => put("off", null, -0.4)); eat(/\b(near (their |its )?highs?)\b/, () => put("off", -0.05, null));
  for (const [re, k] of [[/\b(biggest|largest|most valuable)\b/, "cap"], [/\b(fastest)\b/, "g"], [/\b(cheapest)\b/, "pe"], [/\b(most profitable)\b/, "net"], [/\b(highest (yield|dividend)s?)\b/, "dy"]] as [RegExp, string][]) eat(re, () => { by = k; dir = k === "pe" ? 1 : -1; known = true; });
  return { f, s, i, by, dir, known };
}
export const passes = (r: Row, f: Limits, s: string[], i = "") => {
  if (s.length && !s.includes(r.s)) return false; if (i && !r.i.toLowerCase().includes(i)) return false;
  for (const k in f) { const [a, b] = f[k]; if (a == null && b == null) continue; const v = metric(k).get(r); if (v == null || (a != null && v < a) || (b != null && v > b)) return false; } return true;
};
export const filter = (f: Limits, s: string[], i = "") => rows.filter((r) => passes(r, f, s, i));
export const limitWords = (k: string, [a, b]: [number | null, number | null]) => { const m = metric(k), w = (v: number) => m.show(v).replace(/\.0(?=[%BTM]|$)/, "").replace(/^\+/, ""); if (k === "spare" && a === 0 && b == null) return "More cash than debt"; if (k === "spare" && b === 0 && a == null) return "More debt than cash"; if (k === "net" && a === 0 && b == null) return "Makes a profit"; if (k === "net" && b === 0 && a == null) return "Loses money"; return a != null && b != null ? `${m.short} ${w(a)} to ${w(b)}` : a != null ? `${m.short} over ${w(a)}` : b != null ? `${m.short} under ${w(b)}` : m.short; };
export const askLink = (a: Asked) => { const p = new URLSearchParams(); for (const [k, [x, y]] of Object.entries(a.f)) p.set(k, `${x ?? ""}~${y ?? ""}`); if (a.s.length) p.set("s", a.s.join("|")); if (a.i) p.set("i", a.i); if (a.by) { p.set("by", a.by); p.set("dir", String(a.dir)); } return `#/screener?${p}`; };
