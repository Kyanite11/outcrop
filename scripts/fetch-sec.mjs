// Downloads what every company reported to the SEC, one measure at a time, into .cache.
// `npm run fetch` gets what is missing. `npm run fetch -- --refresh` gets the last five quarters again.
import fs from 'node:fs'
import path from 'node:path'
import { FLOWS, YEARLY, POINTS, YEARS, QUARTERS } from './sec-lists.mjs'

const UA = 'company-facts-reader/1.0'
const FR = '.cache/frames', SUB = '.cache/sub'
fs.mkdirSync(FR, { recursive: true }); fs.mkdirSync(SUB, { recursive: true })
const refresh = process.argv.includes('--refresh')

const Y = new Date().getUTCFullYear()
const jobs = []
const recentQ = new Set(QUARTERS.slice(-5)), recentY = new Set([Y, Y - 1])
const frame = (tax, tag, unit, per, fresh) => jobs.push({ url: `https://data.sec.gov/api/xbrl/frames/${tax}/${tag}/${unit}/CY${per}.json`, file: path.join(FR, `${tag}_${unit}_${per}.json`), fresh })
for (const per of [...QUARTERS].reverse()) frame('us-gaap', 'Assets', 'USD', per + 'I', recentQ.has(per))
for (const [unit, tags] of Object.entries(FLOWS)) for (const tag of tags) {
  for (const y of YEARS) frame('us-gaap', tag, unit, y, recentY.has(y))
  for (const q of QUARTERS) frame('us-gaap', tag, unit, q, recentQ.has(q))
}
for (const tag of YEARLY) for (const y of YEARS) frame('us-gaap', tag, 'USD', y, recentY.has(y))
for (const tag of POINTS) if (tag !== 'Assets') for (const q of QUARTERS) frame('us-gaap', tag, 'USD', q + 'I', recentQ.has(q))
for (const q of QUARTERS) { frame('dei', 'EntityCommonStockSharesOutstanding', 'shares', q + 'I', recentQ.has(q)); frame('dei', 'EntityPublicFloat', 'USD', q + 'I', recentQ.has(q)) }

let done = 0, missing = 0, failed = 0, next = 0
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function get(j) {
  if (fs.existsSync(j.file) && !(refresh && j.fresh)) return
  for (let t = 0; t < 4; t++) {
    // The SEC allows ten requests a second. This stays at eight.
    const at = Math.max(Date.now(), next); next = at + 125; await sleep(at - Date.now())
    try {
      const r = await fetch(j.url, { headers: { 'User-Agent': UA } })
      if (r.status === 404) { fs.writeFileSync(j.file, '{"data":[]}'); missing++; return }
      if (r.ok) { let t = await r.text(); if (j.trim) t = j.trim(t); fs.writeFileSync(j.file, t); return }
      if (r.status === 403 || r.status === 429) { console.log('slow down', r.status); next = Date.now() + 20000 }
    } catch { await sleep(1500) }
  }
  failed++
}
async function run(list, name) {
  let i = 0; done = 0; const t0 = Date.now()
  await Promise.all(Array.from({ length: 12 }, async () => { while (i < list.length) { await get(list[i++]); if (++done % 500 === 0) console.log(name, done, '/', list.length, Math.round((Date.now() - t0) / 1000) + 's') } }))
  console.log(name, 'done', list.length, 'empty', missing, 'failed', failed)
}
await run(jobs, 'measures')

// Every company with a balance sheet in the last year: its name, ticker, industry and list of filings.
const ciks = new Set()
for (const q of QUARTERS.slice(-5)) for (const d of JSON.parse(fs.readFileSync(path.join(FR, `Assets_USD_${q}I.json`))).data) ciks.add(d.cik)
console.log('companies with a recent balance sheet', ciks.size)
const trim = t => {
  const s = JSON.parse(t), r = s.filings.recent, keep = []
  r.form.forEach((f, i) => { if (keep.length < 400 && !/^(424B|FWP|305B2|CERT|D$|15-)/.test(f)) keep.push([f, r.filingDate[i], r.reportDate[i], r.accessionNumber[i], r.primaryDocument[i], r.items[i]]) })
  return JSON.stringify({ cik: +s.cik, name: s.name, tickers: s.tickers, exchanges: s.exchanges, sic: s.sic, sicd: s.sicDescription, fye: s.fiscalYearEnd, web: s.website, state: s.addresses?.business?.stateOrCountryDescription, city: s.addresses?.business?.city, cat: s.category, former: s.formerNames?.slice(0, 3), f: keep })
}
await run([...ciks].map(c => ({ url: `https://data.sec.gov/submissions/CIK${String(c).padStart(10, '0')}.json`, file: path.join(SUB, c + '.json'), fresh: true, trim })), 'companies')
