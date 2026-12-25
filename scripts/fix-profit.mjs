// The SEC's yearly lists keep whichever filing came last. For profit that can be a proxy statement, and some companies
// type it there in thousands or leave it at zero. This finds the years that don't fit and takes the annual report's number.
// Run after build-data, then build again: node scripts/fix-profit.mjs && npm run build-data
import fs from 'node:fs'
const OUT = 'data/profit-from-annual-reports.json', had = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}
const index = JSON.parse(fs.readFileSync('public/data/index.json', 'utf8')), ci = index.cols.indexOf('c'), all = {}
for (const f of fs.readdirSync('public/data/c')) Object.assign(all, JSON.parse(fs.readFileSync('public/data/c/' + f, 'utf8')))
const need = new Set()
for (const row of index.rows) {
  const y = all[row[index.cols.indexOf('t')]]?.y; if (!y?.net) continue
  y.net.forEach((n, i) => {
    if (n == null) return
    // A round number in the last years is often the proxy statement's rounding.
    if (i >= y.net.length - 3 && ((Math.abs(n) >= 1000 && n % 100 === 0) || (Math.abs(n) >= 100 && Math.abs(n) < 1000 && n % 10 === 0))) need.add(row[ci])
    const e = y.eps?.[i], s = y.diluted?.[i], x = e != null && s ? e * s : null, sales = y.revenue?.[i]
    if ((n === 0 && sales > 1) || (x != null && Math.abs(x) > 1 && (Math.abs(x) > 3 * Math.abs(n) || Math.abs(n) > 3 * Math.abs(x) || x * n < 0))) need.add(row[ci])
  })
}
const list = [...need].filter(c => !had[c]); console.log('companies to look up', need.size, 'new', list.length)
const wait = ms => new Promise(r => setTimeout(r, ms)); let i = 0, bad = 0
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < list.length) {
    const c = list[i++], t = Date.now()
    try {
      const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(c).padStart(10, '0')}.json`, { headers: { 'User-Agent': 'company-facts-reader/1.0' } })
      if (!r.ok) throw new Error(r.status)
      const g = (await r.json()).facts?.['us-gaap'] ?? {}, m = {}
      for (const tag of ['ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLoss']) for (const v of g[tag]?.units?.USD ?? [])
        if (/^10-K/.test(v.form) && v.start && (Date.parse(v.end) - Date.parse(v.start)) / 864e5 > 340 && (Date.parse(v.end) - Date.parse(v.start)) / 864e5 < 380) m[v.end] = v.val
      had[c] = m
    } catch (e) { bad++; if (bad < 5) console.log(c, e.message) }
    await wait(Math.max(0, 750 - (Date.now() - t)))
  }
}))
fs.writeFileSync(OUT, JSON.stringify(had)); console.log('saved', Object.keys(had).length, 'failed', bad)
