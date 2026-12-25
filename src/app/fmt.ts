const n = (v: number, d: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const DASH = "–";
/** Amounts come in millions of dollars. */
export function mil(v: number | null | undefined): string {
  if (v == null) return DASH;
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 999950) return `${s}$${n(a / 1e6, a >= 9.995e6 ? 1 : 2)}T`;
  if (a >= 999.5) return `${s}$${n(a / 1e3, a >= 99950 ? 0 : a >= 9995 ? 1 : 2)}B`;
  if (a >= 1) return `${s}$${n(a, a >= 10 ? 0 : 1)}M`;
  return a === 0 ? "$0" : `${s}$${n(a * 1e3, 0)}K`;
}
export const usd = (v: number | null | undefined, d?: number) => (v == null ? DASH : `${v < 0 ? "−" : ""}$${n(Math.abs(v), d ?? (Math.abs(v) < 1 && v !== 0 ? 4 : 2))}`);
/** A share, without a sign for plus. */
export const pct = (v: number | null | undefined, d = 1) => { if (v == null) return DASH; const p = v * 100; return `${p < 0 ? "−" : ""}${n(Math.abs(p), Math.abs(p) >= 1000 ? 0 : d)}%`; };
export const chg = (v: number | null | undefined, d = 1) => { if (v == null) return DASH; const p = v * 100, a = Math.abs(p); return `${p < 0 ? "−" : "+"}${n(a, a >= 100 ? 0 : d)}%`; };
export const mult = (v: number | null | undefined) => (v == null ? DASH : v >= 1000 ? "over 999" : n(v, 1));
export const count = (v: number) => n(v, 0);
export const sharesOf = (v: number) => n(v, v % 1 ? Math.min(4, String(v).split(".")[1]?.length ?? 0) : 0);
export const date = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const dLong = (iso: string) => date(iso, { month: "long", day: "numeric", year: "numeric" });
export const dShort = (iso: string) => date(iso, { month: "short", day: "numeric" });
export const dYear = (iso: string) => date(iso, { month: "short", day: "numeric", year: "numeric" });
export const dMonth = (iso: string) => date(iso, { month: "short", year: "numeric" });
export const dWeek = (iso: string) => date(iso, { weekday: "long", month: "long", day: "numeric" });
export const dDay = (iso: string) => date(iso, { weekday: "short" });
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const plural = (v: number, one: string, many = `${one}s`) => `${count(v)} ${v === 1 ? one : many}`;
