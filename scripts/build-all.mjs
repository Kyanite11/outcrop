// Turns the downloads in .cache into the files the app reads: public/data/index.json (one row per company),
// public/data/c/<n>.json (full history, companies grouped by CIK) and public/data/meta.json.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { FLOWS, YEARLY, POINTS, YEARS, QUARTERS } from './sec-lists.mjs'

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a)
const SHARDS = 256, OUT = process.env.OUT ?? 'public/data'
const FR = '.cache/frames'

// ---------- Reported amounts ----------
/** cik -> tag -> { y: Map(end -> [value, accn, start]), q: Map(quarter -> [value, accn, end]) } */
const facts = new Map()
const names = new Map()
const slot = (cik, tag) => { let c = facts.get(cik); if (!c) facts.set(cik, (c = {})); return (c[tag] ??= { y: new Map(), q: new Map() }) }
const load = (tag, unit, per, kind) => {
  const f = path.join(FR, `${tag}_${unit}_${per}.json`)
  if (!fs.existsSync(f)) return
  for (const d of read(f).data) {
    const s = slot(d.cik, tag)
    if (kind === 'y') s.y.set(d.end, [d.val, d.accn, d.start]); else s.q.set(per.replace('I', ''), [d.val, d.accn, d.end])
    if (/[a-z]/.test(d.entityName)) names.set(d.cik, d.entityName)
  }
}
for (const [unit, tags] of Object.entries(FLOWS)) for (const tag of tags) { for (const y of YEARS) load(tag, unit, String(y), 'y'); for (const q of QUARTERS) load(tag, unit, q, 'q') }
for (const tag of YEARLY) for (const y of YEARS) load(tag, 'USD', String(y), 'y')
for (const tag of POINTS) for (const q of QUARTERS) load(tag, 'USD', q + 'I', 'p')
for (const q of QUARTERS) { load('EntityCommonStockSharesOutstanding', 'shares', q + 'I', 'p'); load('EntityPublicFloat', 'USD', q + 'I', 'p') }
log('companies with facts', facts.size)

// ---------- Closing prices, from the SEC's own files ----------
const prices = new Map(); let calendar = []
const PF = process.env.PRICES ?? ['.cache/sec-closing-prices.txt.gz', process.env.USERPROFILE + '/Downloads/sec-closing-prices.txt.gz'].find(f => fs.existsSync(f))
if (PF) {
  const text = zlib.gunzipSync(fs.readFileSync(PF)).toString('latin1'), days = new Set()
  const rows = text.split('\n').map(r => r.split('|'))
  for (const r of rows) days.add(r[0])
  const settle = [...days].sort(), idx = new Map(settle.map((d, i) => [d, i]))
  // The file for a day carries the closing price of the trading day before it.
  calendar = settle.map((d, i) => (i ? settle[i - 1] : d))
  for (const [d, s, p] of rows) { let m = prices.get(s); if (!m) prices.set(s, (m = new Map())); m.set(idx.get(d), +p) }
  log('prices', prices.size, 'symbols', settle.length, 'days, newest close', calendar.at(-1))
}
const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`
const lastDay = calendar.length - 1

const near = (a, b, t) => Math.abs(a / b - 1) < t
/** Daily closes with gaps filled forward, and old prices divided when the company split its shares. */
function series(sym, shareSteps) {
  const lastCount = shareSteps(null)
  const m = prices.get(sym) ?? prices.get(sym.replace('-', '.')) ?? prices.get(sym.replace('-', '')) ?? prices.get(sym.replace(/-/g, ' '))
  if (!m || m.size < 5) return null
  const days = [...m.keys()].sort((a, b) => a - b), val = days.map(d => m.get(d)), splits = []
  let f = 1, from = 0, hit
  for (let i = val.length - 1; i > 0; i--) {
    const r = val[i] / val[i - 1]; val[i] *= f
    if (r < 0.7 || r > 1.7) {
      hit = splits.length
      // The factor closest to the change in price is tried first.
      const off = n => Math.abs(Math.log(r < 1 ? r * n : r / n)) + ([6, 7, 12, 35, 60, 80].includes(n) ? 0.06 : 0) // Rare factors need a closer fit.
      for (const n of [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 80, 100, 150, 200, 250, 500].sort((a, b) => off(a) - off(b))) {
        const k = r < 1 ? n : 1 / n
        // A split only counts when the number of shares changed by the same factor around that date.
        if (near(r * k, 1, n < 3 ? 0.1 : 0.22) && (shareSteps(iso(calendar[days[i]]), k) || (lastCount && iso(calendar[days[i]]) > lastCount && r < 1 && n >= 3 && val[i - 1] > 150 && near(r * k, 1, 0.08)) || (r < 1 && n >= 3 && val[i - 1] > 150 && near(r * k, 1, 0.04)))) { f /= k; splits.push([iso(calendar[days[i]]), k]); break }
      }
      // Another company had this symbol before, or a part was split off. Older prices don't compare, so the line starts here.
      if (hit === splits.length && (r > 4 || r < 0.2)) { from = i; break }
    }
  }
  if (!from) val[0] *= f
  const out = Array(calendar.length).fill(null); days.forEach((d, i) => { if (i >= from) out[d] = val[i] })
  let last = null; const filled = out.map(v => (last = v ?? last))
  return { raw: out, day: filled, cut: from ? iso(calendar[days[from]]) : null, first: days[from], last: days.at(-1), splits }
}

// ---------- Industries ----------
const sectorOf = s => {
  const n = +s
  if (n < 1000) return 'Consumer goods'
  if ((n >= 1000 && n < 1300) || (n >= 1400 && n < 1500)) return 'Materials'
  if ((n >= 1300 && n < 1400) || (n >= 2900 && n < 3000) || n === 3533 || n === 5171 || n === 5172 || (n >= 4610 && n < 4620) || (n >= 4922 && n <= 4923)) return 'Energy'
  if (n === 1531) return 'Consumer services'
  if (n < 1800) return 'Industrials'
  if (n < 2400) return 'Consumer goods'
  if (n < 2700 && n >= 2600) return 'Materials'
  if (n >= 2500 && n < 2600) return 'Consumer goods'
  if (n >= 2400 && n < 2500) return 'Materials'
  if (n >= 2700 && n < 2800) return 'Media and telecom'
  if (n >= 2830 && n <= 2836) return 'Health care'
  if (n >= 2840 && n < 2850) return 'Consumer goods'
  if (n >= 2800 && n < 2900) return 'Materials'
  if (n >= 3000 && n < 3020) return 'Industrials'
  if (n >= 3020 && n < 3200) return 'Consumer goods'
  if (n >= 3200 && n < 3400) return 'Materials'
  if (n >= 3570 && n < 3580) return 'Technology'
  if (n === 3559 || n === 3560) return n === 3559 ? 'Technology' : 'Industrials'
  if (n >= 3400 && n < 3600) return 'Industrials'
  if (n >= 3630 && n < 3660) return 'Consumer goods'
  if (n >= 3661 && n < 3700) return 'Technology'
  if (n >= 3600 && n < 3630) return 'Industrials'
  if (n >= 3711 && n < 3720) return 'Cars'
  if (n === 3751) return 'Cars'
  if (n >= 3700 && n < 3800) return 'Industrials'
  if (n >= 3820 && n < 3830) return n === 3826 ? 'Health care' : 'Technology'
  if (n >= 3840 && n < 3860) return 'Health care'
  if (n >= 3800 && n < 3900) return 'Technology'
  if (n >= 3900 && n < 4000) return 'Consumer goods'
  if (n >= 4800 && n < 4900) return 'Media and telecom'
  if (n === 4953 || n === 4955 || n === 4950) return 'Industrials'
  if (n >= 4900 && n < 5000) return 'Utilities'
  if (n >= 4000 && n < 4800) return 'Industrials'
  if (n === 5122 || n === 5047 || n === 5912) return 'Health care'
  if (n >= 5000 && n < 5200) return 'Industrials'
  if (n >= 5200 && n < 6000) return n === 5500 ? 'Cars' : 'Retail and restaurants'
  if (n >= 6500 && n < 6600) return 'Property'
  if (n === 6798) return 'Property'
  if (n === 6770) return 'Shell companies'
  if (n === 6324) return 'Health care'
  if (n >= 6000 && n < 6800) return 'Banks and insurance'
  if (n >= 7000 && n < 7100) return 'Consumer services'
  if (n >= 7310 && n < 7320) return 'Media and telecom'
  if (n >= 7370 && n < 7380) return 'Technology'
  if (n >= 7500 && n < 7600) return 'Consumer services'
  if (n >= 7800 && n < 7900) return 'Media and telecom'
  if (n >= 7900 && n < 8000) return 'Consumer services'
  if (n >= 8000 && n < 8100) return 'Health care'
  if (n === 8071 || n === 8731) return 'Health care'
  if (n >= 8200 && n < 8300) return 'Consumer services'
  if (n >= 7300 && n < 9000) return 'Industrials'
  return 'Other'
}
// A few companies whose industry code hides what people know them for.
const MOVE = { BABA: 'Retail and restaurants', PDD: 'Retail and restaurants', MELI: 'Retail and restaurants', EBAY: 'Retail and restaurants', SE: 'Retail and restaurants', JD: 'Retail and restaurants', CPNG: 'Retail and restaurants', SPCX: 'Industrials', TT: 'Industrials', NOC: 'Industrials', LHX: 'Industrials', HWM: 'Industrials', AME: 'Industrials', ROK: 'Industrials', VRT: 'Industrials', GD: 'Industrials', MCO: 'Banks and insurance', MSCI: 'Banks and insurance', RCL: 'Consumer services', CCL: 'Consumer services', NCLH: 'Consumer services', VIK: 'Consumer services', SHW: 'Materials', NTES: 'Media and telecom', DHI: 'Property', LEN: 'Property', PHM: 'Property', NVR: 'Property', AMZN: 'Retail and restaurants', GOOGL: 'Media and telecom', META: 'Media and telecom', V: 'Banks and insurance', MA: 'Banks and insurance', PYPL: 'Banks and insurance', TSLA: 'Cars', UBER: 'Consumer services', ABNB: 'Consumer services', BKNG: 'Consumer services', DASH: 'Consumer services', NFLX: 'Media and telecom', DIS: 'Media and telecom', CVS: 'Health care', UNH: 'Health care', GEV: 'Industrials', GE: 'Industrials', HON: 'Industrials', MMM: 'Industrials', PG: 'Consumer goods', 'BRK-B': 'Banks and insurance', SPOT: 'Media and telecom', LIN: 'Materials', SPGI: 'Banks and insurance', FI: 'Banks and insurance', EXPE: 'Consumer services', LYFT: 'Consumer services', DUOL: 'Consumer services', PINS: 'Media and telecom', SNAP: 'Media and telecom', RDDT: 'Media and telecom', RBLX: 'Media and telecom', EA: 'Media and telecom', TTWO: 'Media and telecom', COIN: 'Banks and insurance', HOOD: 'Banks and insurance', SQ: 'Banks and insurance', XYZ: 'Banks and insurance', AFRM: 'Banks and insurance', GPN: 'Banks and insurance', FIS: 'Banks and insurance', ADP: 'Industrials', PAYX: 'Industrials', CTAS: 'Industrials', AXON: 'Industrials', TMO: 'Health care', DHR: 'Health care', A: 'Health care', MTD: 'Health care', WAT: 'Health care', CI: 'Health care', ELV: 'Health care', HUM: 'Health care', CNC: 'Health care', MCK: 'Health care', COR: 'Health care', CAH: 'Health care' }

// ---------- Names ----------
const KEEP = new Set('IBM AT&T NVIDIA AMD KLA HP ADP UPS CSX CVS DTE PPG PNC TJX NRG AES CME CBRE CDW EOG GE HCA MSCI ON PPL RTX SBA TE UDR WEC 3M US USA U.S. II III IV LLC LP L.P. AG SA NV PLC ADT AGCO AMC BJ BOK CNA CNO CNX CRA CTS DHT DMC DXC DXP ESAB FMC GMS HNI IDT IES IMAX ITT JBT KBR KKR LCI LGI LKQ MGE MGM MKS MSC NCR NMI NVE OGE OGE PBF PCTEL PHH PJT PRA PVH QCR RBC RCI RLI RPC RPM SEI SLM SM SPX SPS SSR STAAR TD TDS TFS TG TTM UFP UGI UMB UMH VSE WD WNS WSFS XPO ACI AMN ANI API BGC BWX CBIZ CCC CF CH CSG CSW DLH EPR EVI EZCORP FTI GATX GXO HBT IAC IDW ICF IPG JFB LSB LXP MBIA MDU NACCO NBT NL NN OFG OSI PC PDF PTC RCM RMR SJW SKYX TFI TPG TPI TWFG UWM VF VMC WK WW YETI YUM'.split(' '))
const SUFFIX = /[\s,]+(incorporated|inc|corporation|corp|company|co|companies|cos|limited|ltd|plc|n\.?v|s\.?a|ag|se|l\.?p|llc|holdings?|group|trust|bancorp|\(the\)|the|com)\.?$/i
function nameOf(cik, raw, t) {
  let n = names.get(cik) ?? raw
  n = n.replace(/\s*\/[A-Z]{2,3}\/?\s*$/i, '').replace(/\s*\\[A-Z]{2}\\?\s*$/i, '').replace(/&amp;/g, '&').replace(/’/g, '’').trim()
  if (!/[a-z]/.test(n)) n = n.split(/\s+/).map(w => (KEEP.has(w) ? w : w.toLowerCase().replace(/(^|[-/&.'(])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/'S\b/, '’s').replace(/^(Of|And|The|For|In)$/, x => x.toLowerCase()))).join(' ')
  // Shouted words in an otherwise normal name, like "CVS HEALTH" or "McKESSON". Short ones and ones without a vowel are abbreviations.
  else n = n.split(' ').map(w => (/^[A-Z][A-Z'&-]{4,}$/.test(w) && /[AEIOUY]/.test(w) && !KEEP.has(w) ? w[0] + w.slice(1).toLowerCase() : /^Mc[A-Z]{3,}$/.test(w) ? w.slice(0, 3) + w.slice(3).toLowerCase() : w)).join(' ')
  n = n[0].toUpperCase() + n.slice(1)
  let s = n.replace(/^The /, '')
  for (let i = 0; i < 3; i++) { const u = s.replace(/[,.]\s*$/, '').replace(SUFFIX, ''); if (u === s || u.length < 2 || (/^(bancorp|trust|group|holdings?)$/i.test(s.slice(u.length).trim().replace(/[.,]/g, '')) && u.split(' ').length < 2 && i === 0 && u.length < 5)) break; s = u }
  return s.replace(/[,\s]+&?$/, '').replace(/,$/, '') || t
}
const NICE = { HDB: 'HDFC Bank', CVS: 'CVS Health', KBH: 'KB Home', MCK: 'McKesson', GOOGL: 'Alphabet', META: 'Meta', AMZN: 'Amazon', 'BRK-B': 'Berkshire Hathaway', JPM: 'JPMorgan Chase', WMT: 'Walmart', JNJ: 'Johnson & Johnson', HD: 'Home Depot', PG: 'Procter & Gamble', KO: 'Coca-Cola', PEP: 'PepsiCo', MCD: 'McDonald’s', DIS: 'Disney', NKE: 'Nike', XOM: 'Exxon Mobil', LLY: 'Eli Lilly', IBM: 'IBM', T: 'AT&T', AMD: 'AMD', NVDA: 'Nvidia', AAPL: 'Apple', MSFT: 'Microsoft', TSLA: 'Tesla', NFLX: 'Netflix', COST: 'Costco', CRM: 'Salesforce', BAC: 'Bank of America', WFC: 'Wells Fargo', GS: 'Goldman Sachs', MS: 'Morgan Stanley', C: 'Citigroup', AXP: 'American Express', PYPL: 'PayPal', UPS: 'UPS', FDX: 'FedEx', TMUS: 'T-Mobile', LOW: 'Lowe’s', SBUX: 'Starbucks', CAT: 'Caterpillar', DE: 'Deere', GM: 'General Motors', F: 'Ford', PLTR: 'Palantir', MU: 'Micron', AVGO: 'Broadcom', ORCL: 'Oracle', UNH: 'UnitedHealth', ABBV: 'AbbVie', MRK: 'Merck', V: 'Visa', MA: 'Mastercard', TXN: 'Texas Instruments', GEHC: 'GE HealthCare', GE: 'GE Aerospace', GEV: 'GE Vernova', TJX: 'TJX', EBAY: 'eBay', HPQ: 'HP', HPE: 'Hewlett Packard Enterprise', KKR: 'KKR', BX: 'Blackstone', SCHW: 'Charles Schwab', BLK: 'BlackRock', LYFT: 'Lyft', COIN: 'Coinbase', SHOP: 'Shopify', FIG: 'Figma', RDDT: 'Reddit', DUOL: 'Duolingo', XYZ: 'Block', NOW: 'ServiceNow', MMM: '3M', RTX: 'RTX', LMT: 'Lockheed Martin', EA: 'Electronic Arts', TGT: 'Target', CMG: 'Chipotle', YUM: 'Yum! Brands', KHC: 'Kraft Heinz', MDLZ: 'Mondelez', PM: 'Philip Morris', MO: 'Altria', CL: 'Colgate-Palmolive', EL: 'Estée Lauder', LULU: 'Lululemon', PINS: 'Pinterest', SNAP: 'Snap', HOOD: 'Robinhood', SOFI: 'SoFi', MSTR: 'Strategy', INTC: 'Intel', QCOM: 'Qualcomm', AMAT: 'Applied Materials', LRCX: 'Lam Research', KLAC: 'KLA', PANW: 'Palo Alto Networks', CRWD: 'CrowdStrike', BA: 'Boeing', UBER: 'Uber', ABNB: 'Airbnb', BKNG: 'Booking', CVX: 'Chevron', COP: 'ConocoPhillips', PFE: 'Pfizer', CMCSA: 'Comcast', VZ: 'Verizon', ADBE: 'Adobe', INTU: 'Intuit', CSCO: 'Cisco', ISRG: 'Intuitive Surgical', TMO: 'Thermo Fisher', ABT: 'Abbott', DHR: 'Danaher', AMGN: 'Amgen', GILD: 'Gilead', BMY: 'Bristol Myers Squibb', ACN: 'Accenture', LIN: 'Linde', NEE: 'NextEra Energy', HON: 'Honeywell', UNP: 'Union Pacific', SPGI: 'S&P Global', PGR: 'Progressive', CB: 'Chubb', RBLX: 'Roblox', DELL: 'Dell', WBD: 'Warner Bros. Discovery', AMC: 'AMC', GME: 'GameStop', ZM: 'Zoom', DASH: 'DoorDash', SPOT: 'Spotify', SNOW: 'Snowflake', NET: 'Cloudflare', DDOG: 'Datadog' }

// ---------- One company ----------
const PICK = {
  cost: ['CostOfRevenue', 'CostOfGoodsAndServicesSold'], research: ['ResearchAndDevelopmentExpense'], operating: ['OperatingIncomeLoss'],
  pretax: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  tax: ['IncomeTaxExpenseBenefit'], net: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'], eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'], dps: ['CommonStockDividendsPerShareDeclared'],
  diluted: ['WeightedAverageNumberOfDilutedSharesOutstanding'], interest: ['InterestExpense'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  buyback: ['PaymentsForRepurchaseOfCommonStock'], dividend: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'], stockpay: ['ShareBasedCompensation'], wear: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization'],
  assets: ['Assets'], current: ['AssetsCurrent'], liabilities: ['Liabilities'], currentDue: ['LiabilitiesCurrent'], equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'], inventory: ['InventoryNet'], goodwill: ['Goodwill'],
}
const ADD = ['revenue', 'cost', 'research', 'admin', 'operating', 'pretax', 'tax', 'net', 'interest']
const YMEAS = ['revenue', 'cost', 'research', 'admin', 'operating', 'interest', 'pretax', 'tax', 'net', 'eps', 'dps', 'diluted', 'cfo', 'capex', 'buyback', 'dividend', 'stockpay', 'wear', 'assets', 'current', 'cash', 'inventory', 'goodwill', 'liabilities', 'currentDue', 'debt', 'equity']
const HANDS = ['revenue', 'cost', 'research', 'admin', 'operating', 'pretax', 'tax', 'net', 'cfo', 'capex', 'buyback', 'dividend', 'cash', 'debt']
const QMEAS = ['cfo', 'capex', 'buyback', 'dividend', 'revenue', 'cost', 'research', 'admin', 'operating', 'interest', 'pretax', 'tax', 'net', 'eps', 'diluted', 'assets', 'current', 'cash', 'inventory', 'liabilities', 'currentDue', 'debt', 'equity']
const REV = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet']
const isBank = sic => (sic >= 6020 && sic < 6100) || (sic >= 6111 && sic < 6300) || sic === 6712

/** Reads one measure for one period. `at(tag)` gives the value or undefined. */
function measure(k, at, bank) {
  if (k === 'revenue') {
    if (bank) { const n = at('RevenuesNetOfInterestExpense'); if (n != null) return n; const a = at('InterestIncomeExpenseNet'), b = at('NoninterestIncome'); if (a != null && b != null) return a + b }
    const v = REV.map(at).filter(x => x != null); if (v.length) return Math.max(...v)
    return at('RevenuesNetOfInterestExpense') ?? null
  }
  if (k === 'cost') { const v = at('CostOfRevenue') ?? at('CostOfGoodsAndServicesSold'); if (v != null) return v; const g = at('GrossProfit'); const r = measure('revenue', at, bank); return g != null && r != null ? r - g : null }
  if (k === 'admin') { const v = at('SellingGeneralAndAdministrativeExpense'); if (v != null) return v; const g = at('GeneralAndAdministrativeExpense'), s = at('SellingAndMarketingExpense'); return g == null && s == null ? null : (g ?? 0) + (s ?? 0) }
  if (k === 'cash') { const both = at('CashCashEquivalentsAndShortTermInvestments'), c = at('CashAndCashEquivalentsAtCarryingValue'), s = at('ShortTermInvestments') ?? at('MarketableSecuritiesCurrent') ?? at('AvailableForSaleSecuritiesDebtSecuritiesCurrent'); const sum = c == null ? null : c + (s ?? 0); return both == null ? sum : Math.max(both, sum ?? 0) }
  if (k === 'debt') { const n = at('LongTermDebtNoncurrent'), cur = at('LongTermDebtCurrent') ?? 0, dc = at('DebtCurrent'), all = at('LongTermDebt') ?? at('LongTermDebtAndCapitalLeaseObligations'); if (n != null) return n + Math.max(cur, dc ?? 0); return all == null ? (dc ?? null) : all + Math.max(0, (dc ?? 0) - cur) }
  for (const tag of PICK[k]) { const v = at(tag); if (v != null) return v }
  if (k === 'liabilities') { const a = at('Assets'), e = at('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest') ?? at('StockholdersEquity'); return a != null && e != null ? a - e : null }
  return null
}
const QSKIP = new Set(['cfo', 'capex', 'buyback', 'dividend'])
/** The 34 companies checked line by line against their filings keep those numbers, and their longer history. */
function merge(rows, h) {
  if (!h) return rows
  return h.end.map((end, i) => { const r = { ...(rows.find(x => x.end && Math.abs(days(x.end, end)) < 9) ?? {}), end, made: 0, src: h.src[i] }; for (const k of HANDS) r[k] = h[k]?.[i] == null ? null : h[k][i] * 1e6; return r }).concat(rows.filter(x => x.end && x.end > h.end.at(-1) && days(h.end.at(-1), x.end) > 20))
}
const quarterAt = end => { const m = new Date(Date.parse(end) - 45 * 864e5); return `${m.getUTCFullYear()}Q${Math.floor(m.getUTCMonth() / 3) + 1}` }
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5
/** Costs that overlap would add up to more than the sales. Drop the one that explains it. */
function tidy(r) {
  if (r.revenue != null && r.revenue < 0) r.revenue = null
  if (r.revenue == null || r.operating == null) return
  const over = () => (r.cost ?? 0) + (r.research ?? 0) + (r.admin ?? 0) + r.operating - r.revenue
  if (over() <= r.revenue * 0.02) return
  const x = over()
  for (const k of ['admin', 'research', 'cost']) if (r[k] && Math.abs(x - r[k]) < r.revenue * 0.02) { r[k] = null; return }
  if (r.cost && r.cost > x) { r.cost -= x; return }
  r.cost = null; if (over() > r.revenue * 0.02) { r.admin = null; if (over() > r.revenue * 0.02) r.research = null }
}
/** Some small companies file dollars as thousands or millions. A number a few hundred times its neighbours, or a year of sales a hundred times everything the company owns, is that mistake, so it's left out. */
const dropped = []
/** Yearly profit from annual reports, where the SEC's list has a proxy statement's number instead. See fix-profit.mjs. */
const PROFIT = fs.existsSync('data/profit-from-annual-reports.json') ? read('data/profit-from-annual-reports.json') : {}
function scale(rows) {
  for (const k of YMEAS) {
    if (k === 'eps' || k === 'dps') continue
    const v = rows.map(r => r[k]).filter(x => x).map(Math.abs).sort((a, b) => a - b)
    if (v.length < 3) { for (const r of rows) if (k === 'revenue' && r.revenue > 5e8 && r.assets && r.revenue > r.assets * 100) { dropped.push(r.revenue); r.revenue = r.cost = r.admin = r.research = null } continue }
    const mid = v[(v.length - 1) >> 1]; for (const r of rows) if (r[k] && Math.abs(r[k]) > 3e8 && Math.abs(r[k]) > mid * 250) { dropped.push(r[k]); r[k] = null } else if (r[k] && mid > 1e7 && Math.abs(r[k]) < mid / 1e5) { dropped.push(r[k]); r[k] = null }
  }
}
function build(cik, sic, h) {
  const f = facts.get(cik); if (!f) return null
  const bank = isBank(sic)
  // Whole years: only periods of about twelve months.
  const ends = new Map()
  for (const tag of ['NetIncomeLoss', 'ProfitLoss', ...REV, 'RevenuesNetOfInterestExpense', 'NetCashProvidedByUsedInOperatingActivities']) for (const [end, v] of f[tag]?.y ?? []) if (days(v[2], end) > 340 && !ends.has(end)) ends.set(end, [v[2], v[1]])
  const yearEnds = [...ends.keys()].sort()
  // The same year can carry two end dates a few days apart. Keep the later one.
  const Yend = yearEnds.filter((e, i) => !yearEnds[i + 1] || days(e, yearEnds[i + 1]) > 200)
  const point = end => tag => { const m = f[tag]; if (!m) return undefined; const y = m.y.get(end); if (y) return y[0]; const q = m.q.get(quarterAt(end)); return q && Math.abs(days(q[2], end)) < 12 ? q[0] : undefined }
  const pointQ = {}
  // A few hundred dollars at a company with hundreds of millions is millions typed as dollars.
  const big = Math.max(0, ...[...(f.Assets?.q.values() ?? [])].map(v => v[0])) > 1e8, sane = (tag, v) => (big && v && Math.abs(v) < 5000 && !/PerShare/.test(tag) ? undefined : v)
  const yrows = Yend.map(end => { const at = point(end), r = { end, src: ends.get(end)[1], start: ends.get(end)[0] }; for (const k of YMEAS) r[k] = measure(k, tag => { const m = f[tag]; if (!m) return undefined; if (POINTS_SET.has(tag)) return at(tag); return sane(tag, m.y.get(end)?.[0]) }, bank); return r })
  const annual = PROFIT[cik]; if (annual) for (const r of yrows) if (annual[r.end] != null) r.net = annual[r.end]
  // Quarters as reported, then the fourth quarter worked out as the year less the other three.
  const qrows = QUARTERS.map(q => { const r = { q, end: null, src: null }; const at = tag => sane(tag, f[tag]?.q.get(q)?.[0]); for (const k of QMEAS) r[k] = QSKIP.has(k) ? null : measure(k, at, bank)
    const any = f.NetIncomeLoss?.q.get(q) ?? f.ProfitLoss?.q.get(q) ?? REV.map(t => f[t]?.q.get(q)).find(Boolean) ?? f.Assets?.q.get(q); if (any) { r.end = any[2]; r.src = any[1] } return r })
  const at = new Map(qrows.map((r, i) => [r.q, i]))
  for (const y of yrows) {
    const i = at.get(quarterAt(y.end)); if (i == null || i < 3) continue
    const r = qrows[i], three = [qrows[i - 1], qrows[i - 2], qrows[i - 3]]
    if (three.some(x => !x.end || x.end <= y.start)) continue
    let made = false
    for (const k of ADD) if (y[k] != null && three.every(x => x[k] != null)) {
      const left = y[k] - three.reduce((a, x) => a + x[k], 0)
      // A few companies tag one deal or one product as the quarter's total. What's left of the year is the better number.
      if (r[k] == null || Math.abs(r[k] - left) > Math.abs(y[k]) * 0.08) { r[k] = left; made = true }
    }
    if (made || !r.end) { r.end = y.end; r.src = y.src; r.made = 1 }
    if (r.diluted == null) r.diluted = y.diluted
    if (r.eps == null && r.net != null && y.eps != null && three.every(x => x.eps != null)) r.eps = +(y.eps - three.reduce((a, x) => a + x.eps, 0)).toFixed(2)
  }
  yrows.forEach(tidy); qrows.forEach(tidy); scale(yrows); scale(qrows)
  let a = qrows.findIndex(r => r.net != null || r.revenue != null), b = qrows.length - 1
  while (b >= 0 && qrows[b].net == null && qrows[b].revenue == null) b--
  return { y: merge(yrows, h?.y), q: merge(a < 0 ? [] : qrows.slice(a, b + 1), h?.q), f }
}
const POINTS_SET = new Set(POINTS)

// ---------- All of them ----------
/** Companies that got a new number at the SEC keep the history of the old one. */
const BEFORE = { 2115436: 34088, 2041610: 813828 }
/** The day each quarter's full report was filed, for the quarters the replay needs. Null where the filing list has no match. */
const cameOut = (s, q) => { const f = s.f.filter(x => /^(10-[QK]|10-KT|20-F|40-F)$/.test(x[0]) && x[2]); return q.map(r => r.end < '2022-06' ? 0 : (f.filter(x => Math.abs(days(x[2], r.end)) < 9).map(x => x[1]).sort()[0] ?? null)) }
const subs = fs.readdirSync('.cache/sub').map(x => read('.cache/sub/' + x)).filter(s => s.tickers?.length)
log('companies with a ticker', subs.length)
for (const [now, old] of Object.entries(BEFORE)) { const a = facts.get(+now), b = facts.get(old); if (a && b) for (const tag in b) { const m = (a[tag] ??= { y: new Map(), q: new Map() }); for (const w of ['y', 'q']) for (const [k, v] of b[tag][w]) if (!m[w].has(k)) m[w].set(k, v) } }
const hand = new Map(read('data/checked.json').companies.map(c => [+c.cik, c]))
const today = new Date().toISOString().slice(0, 10), out = [], shards = Array.from({ length: SHARDS }, () => ({}))
const m3 = v => (v == null || !isFinite(v) ? null : Math.abs(v) >= 1e8 ? Math.round(v / 1e6) : +(v / 1e6).toPrecision(4))
const r4 = v => (v == null || !isFinite(v) ? null : +v.toPrecision(4))
const EVENTS = /^(8-K|10-Q|10-K|20-F|40-F|10-KT|10-QT|6-K|DEF 14A|S-1|SC 13D|SCHEDULE 13D|4|144)(\/A)?$/
const usedT = new Set(), odd = []
/** Shares behind one receipt, for the foreign companies people look up most. Others have no market value in the app. */
const CLASSES = read('data/share-classes.json')
const ADS = { BABA: 8, JD: 2, PDD: 4, BIDU: 8, NTES: 5, TCOM: 1, LI: 2, NIO: 1, XPEV: 2, BEKE: 3, YMM: 20, SE: 1, HDB: 3, TME: 2, EDU: 10, ZTO: 1, SPOT: 1, STM: 1, CHKP: 1, GRAB: 1, CRH: 1, ICLR: 1, GLBE: 1, MNDY: 1, WIX: 1, NU: 1, XP: 1, STNE: 1, FUTU: 8, ONC: 13, ARM: 1, BILI: 1, HTHT: 10, VIPS: 0.2, IQ: 7, LKNCY: 8, MLCO: 3, QFIN: 2, TAL: 0.3333 }
for (const s of subs) {
  const ex = (s.exchanges ?? []).find(Boolean) ?? '', sic = +s.sic || 0
  if (sic === 6221 && !hand.has(s.cik)) continue // Trusts that hold gold or coins are funds, not companies.
  let t = s.tickers[0]; if (s.cik === 1067983) t = 'BRK-B'; if (s.cik === 1652044) t = 'GOOGL'
  if (usedT.has(t)) continue
  const d = build(s.cik, sic, hand.get(s.cik)); if (!d || (!d.y.length && !d.q.length)) continue
  usedT.add(t)
  const shareList = [...(d.f.EntityCommonStockSharesOutstanding?.q ?? [])].map(([, v]) => [v[2], v[0]]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const dil = d.q.filter(r => r.diluted).map(r => [r.end, r.diluted])
  const steps = (date, k) => date == null ? [shareList.at(-1)?.[0], dil.at(-1)?.[0]].filter(Boolean).sort().at(-1) : [shareList, dil].some(l => { const b = l.filter(x => x[0] < date).at(-1), a = l.find(x => x[0] >= date && days(date, x[0]) < 400); return a && b && near(a[1] / b[1], k, 0.3) })
  const p = PF ? series(t, steps) : null, live = p && lastDay - p.last <= 30 ? p : null, price = live ? p.day[lastDay] : null
  let shares = shareList.at(-1) && days(shareList.at(-1)[0], today) < 500 ? shareList.at(-1)[1] : null
  const lastDil = dil.at(-1)?.[1] ?? d.y.at(-1)?.diluted ?? null
  if (shares == null || (lastDil && (shares > lastDil * 6 || shares < lastDil / 6))) shares = lastDil ?? shares
  // Reports from before a split count the old number of shares.
  let adj = 1; if (p) for (const [date, k] of p.splits) if (dil.at(-1) && dil.at(-1)[0] < date) adj *= k
  if (CLASSES[t]) { shares = CLASSES[t][0] * 1e6; adj = 1 }
  let cap = price != null && shares ? price * shares * adj : null
  // Shares of foreign companies often trade as receipts that stand for several shares, and the reports count shares.
  const foreign = s.f.some(x => /^(20-F|40-F|6-K)/.test(x[0])) && !s.f.some(x => /^10-[QK]/.test(x[0]))
  if (cap != null && (foreign || ADS[t])) cap = ADS[t] ? cap / ADS[t] : null
  // The shares were counted before the company folded many into one, so the count no longer fits the price.
  if (cap != null && p?.cut && steps(null) && p.cut > steps(null) && t !== 'SPCX') cap = null
  // American companies report what the shares outsiders hold were worth. A market value far from it means the count or the class of shares is wrong.
  const fl = [...(d.f.EntityPublicFloat?.q ?? [])].map(([, v]) => [v[2], v[0]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).at(-1)
  if (cap != null && fl && fl[1] > 1e7 && fl[1] < 5e12 && p) { const i = calendar.findIndex(c => iso(c) >= fl[0]), then = i >= p.first && p.day[i] ? (cap / price) * p.day[i] : cap, k = then / fl[1], k2 = cap / fl[1]; if (k > 0.002 && k2 > 0.002 && ((k > 25 && k2 > 25) || (k > 0.02 && k < 0.17 && k2 < 0.17 && !(p.cut > fl[0])))) { odd.push([t, Math.round(cap / 1e6), Math.round(fl[1] / 1e6), +k.toFixed(2)]); cap = null } }
  // Counted by hand from the filing, for companies with several kinds of shares.
  if (CLASSES[t] && price != null) cap = price * CLASSES[t][0] * 1e6
  const q = d.q, n = q.length, y = d.y, sum4 = (k, i = n) => { if (i < 4) return null; let v = 0; for (let j = i - 4; j < i; j++) { if (q[j]?.[k] == null) return null; v += q[j][k] } return v }
  const newest = [q.at(-1)?.end, y.at(-1)?.end].filter(Boolean).sort().at(-1); if (!newest || days(newest, today) > 480) { usedT.delete(t); continue }
  const Y1 = y.at(-1), Y2 = y.at(-2)
  const ttm = k => sum4(k) ?? Y1?.[k] ?? null
  const rev = ttm('revenue'), net = ttm('net'), prev = sum4('revenue') != null ? sum4('revenue', n - 4) : Y2?.revenue ?? null
  const qg = n > 4 && q[n - 1].revenue != null && q[n - 5].revenue > 0 ? q[n - 1].revenue / q[n - 5].revenue - 1 : null
  const y3 = y.length > 3 && y.at(-4).revenue > 0 && Y1.revenue > 0 ? (Y1.revenue / y.at(-4).revenue) ** (1 / 3) - 1 : null
  const last = k => { for (let i = n - 1; i >= Math.max(0, n - 2); i--) if (q[i][k] != null) return q[i][k]; return Y1?.[k] ?? null }
  if (cap != null && cap > 5e10 && !/bank|insur/i.test(sectorOf(sic)) && cap > 100 * Math.max(last('assets') ?? 0, rev ?? 0, 1)) { odd.push([t, Math.round(cap / 1e6), 0, -1]); cap = null }
  const cost = ttm('cost'), op = ttm('operating'), eq = last('equity'), cash = last('cash'), debt = last('debt'), free = Y1?.cfo != null ? Y1.cfo - (Y1.capex ?? 0) : null
  const ago = d => { if (!live) return null; const w = p.day[lastDay - d]; return w && lastDay - d >= p.first ? price / w - 1 : null }
  const ytdI = calendar.findIndex(x => x.slice(0, 4) === calendar[lastDay]?.slice(0, 4)) - 1
  const yearDays = live ? p.day.slice(Math.max(p.first, lastDay - 251)) : []
  // Results: an 8-K with item 2.02, else the day the report was filed.
  const res = s.f.filter(x => x[0] === '8-K' && /2\.02/.test(x[5])).map(x => x[1]), rep = s.f.filter(x => /^(10-[QK]|20-F|40-F)$/.test(x[0]))
  // Some announce sales or deliveries first and the full results weeks later. The later one is the date people wait for.
  const full = res.filter((x, i) => !res.slice(0, i).some(y => days(x, y) > 0 && days(x, y) < 40))
  const dates = full.length >= 3 ? full : rep.map(x => x[1])
  let next = null; for (const x of dates) { const g = new Date(Date.parse(x) + 364 * 864e5).toISOString().slice(0, 10); if (g >= today && days(x, today) < 380) next = g }
  if (!next && dates[0] && dates.length > 3) { const g = new Date(Date.parse(dates[0]) + 91 * 864e5).toISOString().slice(0, 10); if (g >= today) next = g }
  const h = hand.get(s.cik), name = h?.name ?? NICE[t] ?? nameOf(s.cik, s.name, t), sector = MOVE[t] ?? sectorOf(sic)
  // 26 fortnights as letters, so a small chart costs 27 bytes.
  let spark = ''
  if (live) { const pts = []; for (let i = 26; i >= 0; i--) { const v = p.day[lastDay - i * 5]; if (v != null && lastDay - i * 5 >= p.first) pts.push(v) } const lo = Math.min(...pts), hi = Math.max(...pts); if (pts.length > 4) spark = pts.map(v => String.fromCharCode(48 + Math.round(((v - lo) / (hi - lo || 1)) * 74))).join('').replaceAll('\\', ']') }
  const divs = Y1?.dps ?? null
  out.push({
    t, n: name, s: sector, i: s.sicd || '', x: ex, c: s.cik, cap: m3(cap), p: price == null ? null : +price.toFixed(price < 1 ? 4 : 2), d5: r4(ago(5)), d21: r4(ago(21)), ytd: live && ytdI >= p.first && p.day[ytdI] ? r4(price / p.day[ytdI] - 1) : null, y1: r4(ago(251)),
    hi: yearDays.length > 60 ? r4(Math.max(...yearDays)) : null, lo: yearDays.length > 60 ? r4(Math.min(...yearDays)) : null, spark,
    rev: m3(rev), net: m3(net), g: r4(rev != null && prev > 0 ? rev / prev - 1 : null), qg: r4(qg), g3: r4(y3), gm: r4(cost != null && rev > 0 ? 1 - cost / rev : null), om: r4(op != null && rev > 0 ? op / rev : null), nm: r4(net != null && rev > 0 ? net / rev : null),
    free: m3(free), cash: m3(cash), debt: m3(debt), eq: m3(eq), roe: r4(net != null && eq > 0 ? net / eq : null), eps: r4(net != null && shares ? net / (shares * adj) : null), sh: m3(shares ? shares * adj : null), dps: r4(divs), bb: m3(Y1?.buyback), dv: m3(Y1?.dividend),
    end: newest, te: sum4('net') ?? sum4('revenue') ?? null ? newest : Y1?.end ?? null, last: dates[0] ?? null, next, m: hand.has(s.cik) ? 1 : 0,
  })
  const col = (rows, ks) => Object.fromEntries(ks.filter(k => rows.some(r => r[k] != null)).map(k => [k, rows.map(r => (k === 'eps' || k === 'dps' ? r4(r[k]) : m3(r[k])))]))
  const weekly = []; let wk = null
  if (p) { let c = null; for (let i = p.first; i <= p.last; i++) { const week = Math.floor((Date.parse(iso(calendar[i])) / 864e5 + 3) / 7); if (week !== c) { weekly.push([calendar[i], p.day[i]]); c = week } else { weekly.at(-1)[1] = p.day[i]; weekly.at(-1)[0] = calendar[i] } } }
  shards[s.cik % SHARDS][t] = {
    legal: s.name, all: s.tickers, web: s.web || '', city: s.city, state: s.state, fye: s.fye, former: s.former?.map(f => f.name).filter(x => x.toLowerCase() !== s.name.toLowerCase()),
    y: { end: y.map(r => r.end), src: y.map(r => r.src), ...col(y, YMEAS) }, q: { end: q.map(r => r.end), out: cameOut(s, q), src: q.map(r => r.src), made: q.map(r => r.made ?? 0), ...col(q, QMEAS) },
    w: weekly.length ? { d: weekly.map(x => +x[0]), p: weekly.map(x => +x[1].toPrecision(5)) } : null, m: live ? p.day.slice(Math.max(p.first, lastDay - 251)).map(v => +v.toPrecision(6)) : null, splits: p?.splits ?? [],
    f: s.f.filter(x => EVENTS.test(x[0])).filter((x, i, l) => x[0] !== '4' || l.slice(0, i).filter(z => z[0] === '4').length < 8).slice(0, 40),
  }
}
out.sort((a, b) => (b.cap ?? -1) - (a.cap ?? -1) || (b.rev ?? 0) - (a.rev ?? 0))
log('numbers left out for their scale', dropped.length); log('share counts that don’t fit', odd.length, JSON.stringify(odd.sort((a, b) => b[1] - a[1]).slice(0, 25))); log('companies written', out.length, 'with a price', out.filter(x => x.p).length, 'with revenue', out.filter(x => x.rev).length)

fs.mkdirSync(OUT + '/c', { recursive: true })
const cols = Object.keys(out[0]), dict = [...new Set(out.map(o => o.i))]
const fund = sym => { const m = prices.get(sym); if (!m) return null; const s = series(sym, () => false); const w = []; let c = null; for (let i = s.first; i <= s.last; i++) { const week = Math.floor((Date.parse(iso(calendar[i])) / 864e5 + 3) / 7); if (week !== c) { w.push([+calendar[i], s.day[i]]); c = week } else w[w.length - 1] = [+calendar[i], s.day[i]] } return { d: w.map(x => x[0]), p: w.map(x => +x[1].toPrecision(5)), m: s.day.slice(-252) } }
fs.writeFileSync(OUT + '/index.json', JSON.stringify({ built: today, close: calendar.length ? iso(calendar[lastDay]) : null, days: calendar.slice(-252).map(Number), shards: SHARDS, industries: dict, cols, rows: out.map(o => cols.map(k => (k === 'i' ? dict.indexOf(o.i) : o[k]))), funds: Object.fromEntries(['SPY', 'QQQ', 'DIA', 'IWM'].map(x => [x, fund(x)]).filter(x => x[1])) }))
shards.forEach((s, i) => fs.writeFileSync(`${OUT}/c/${i}.json`, JSON.stringify(s)))
const size = f => fs.statSync(f).size
log('index', (size(OUT + '/index.json') / 1e6).toFixed(2), 'MB, details', (shards.reduce((a, _, i) => a + size(`${OUT}/c/${i}.json`), 0) / 1e6).toFixed(1), 'MB')
