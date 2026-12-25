// The day every yearly and quarterly report came out since 2022, for the 500 largest companies. The replay needs it.
// The SEC allows ten requests a second. This stays at eight.
import fs from 'node:fs'
const UA = { 'User-Agent': 'company-facts-reader/1.0' }, file = '.cache/report-dates.json', out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}
const j = JSON.parse(fs.readFileSync('public/data/index.json')), c = j.cols.indexOf('c'), list = [...new Set(j.rows.slice(0, 520).map(r => r[c]))].filter(x => !out[x])
let next = 0; const get = async (path) => { const at = Math.max(Date.now(), next); next = at + 125; await new Promise(r => setTimeout(r, at - Date.now())); const r = await fetch(`https://data.sec.gov/submissions/${path}`, { headers: UA, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json() }
const take = f => f.form.flatMap((x, i) => /^(10-[QK]|10-KT|20-F|40-F)$/.test(x) && f.filingDate[i] >= '2022-01-01' ? [[f.reportDate[i], f.filingDate[i]]] : [])
let bad = 0; const one = async cik => { try { const s = await get(`CIK${String(cik).padStart(10, '0')}.json`), l = take(s.filings.recent); for (const p of s.filings.files) if (p.filingTo >= '2022-01-01') l.push(...take(await get(p.name))); out[cik] = l } catch (e) { bad++; if (bad < 5) console.log(String(e)) } }
const q = [...list]; await Promise.all(Array.from({ length: 8 }, async () => { while (q.length) await one(q.shift()) }))
fs.writeFileSync(file, JSON.stringify(out)); console.log('companies', Object.keys(out).length, 'failed', bad)
