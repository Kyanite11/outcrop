import { tv, type Row } from "./db";
/** Live prices and headlines come from TradingView's free boxes. They keep TradingView's name, and the app can't read what they show. */
const isDark = (el: HTMLElement) => !!el.closest(".window") || document.documentElement.dataset.theme === "dark";
const boxes = new Map<HTMLElement, { again: () => void; used: boolean }>();
function put(el: HTMLElement, kind: string, options: Record<string, unknown>) {
  const dark = isDark(el); boxes.set(el, { again: () => put(el, kind, options), used: false }); el.classList.add("tv"); el.innerHTML = `<p class="quiet waiting">Loading from TradingView</p>`;
  const w = document.createElement("div"), s = document.createElement("script"); w.className = "tradingview-widget-container"; w.innerHTML = `<div class="tradingview-widget-container__widget"></div>`; s.async = true; s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`; s.textContent = JSON.stringify({ width: "100%", height: "100%", locale: "en", isTransparent: true, colorTheme: dark ? "dark" : "light", ...options });
  s.onerror = () => { el.innerHTML = `<p class="quiet waiting">TradingView didn’t answer. Everything else on the page works without it.</p>`; }; const done = () => setTimeout(() => el.querySelector(".waiting")?.remove(), 350); new MutationObserver((_, o) => { const f = w.querySelector("iframe"); if (f) { o.disconnect(); f.addEventListener("load", done); } }).observe(w, { childList: true, subtree: true }); s.onload = () => setTimeout(done, 5000); w.append(s); el.append(w);
}
// Their boxes stop answering after a click in them has opened a story and you come back. A fresh one takes the old one’s place then.
const back = () => { if (document.hidden) return; for (const [el, b] of [...boxes]) { if (!el.isConnected) boxes.delete(el); else if (b.used) b.again(); } };
addEventListener("blur", () => setTimeout(() => { const f = document.activeElement; if (f?.tagName === "IFRAME") for (const [el, b] of boxes) if (el.contains(f)) b.used = true; }, 0));
addEventListener("focus", () => setTimeout(back, 60)); document.addEventListener("visibilitychange", back); addEventListener("pageshow", (e) => { if (e.persisted) for (const b of boxes.values()) b.used = true; back(); });
export const liveChart = (el: HTMLElement, r: Row) => { const dark = isDark(el), i = dark ? "86,201,187" : "11,118,111"; put(el, "symbol-overview", { symbols: [[r.n, `${tv(r)}|1D`]], autosize: true, hideSymbolLogo: true, scalePosition: "right", scaleMode: "Normal", fontSize: "12", valuesTracking: "1", changeMode: "price-and-percent", chartType: "area", lineWidth: 2, lineColor: `rgb(${i})`, topColor: `rgba(${i},.2)`, bottomColor: `rgba(${i},0)`, backgroundColor: "rgba(0,0,0,0)", dateRanges: ["1d|1", "1m|30", "3m|60", "12m|1D", "60m|1W", "all|1M"] }); };
/** A table of live prices. */
export const quotes = (el: HTMLElement, l: Row[]) => put(el, "market-overview", { showChart: false, showSymbolLogo: true, showFloatingTooltip: false, dateRange: "1D", tabs: [{ title: "Prices", symbols: l.map((r) => ({ s: tv(r), d: r.n })) }] });
export const headlines = (el: HTMLElement, r?: Row) => put(el, "timeline", r ? { feedMode: "symbol", symbol: tv(r), displayMode: "regular" } : { feedMode: "market", market: "stock", displayMode: "regular" });
export const TV = `<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a>`;
