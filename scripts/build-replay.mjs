// The replay: what the largest companies cost every week since November 2023, and what they had reported by then.
// Prices are adjusted for splits. A report counts from the first week that ends after the day it was filed.
import fs from 'node:fs'
const read = f => JSON.parse(fs.readFileSync(f)), j = read('public/data/index.json'), dates = read('.cache/report-dates.json'), all = {}
for (const f of fs.readdirSync('public/data/c')) Object.assign(all, read('public/data/c/' + f))
const iso = n => `${String(n).slice(0, 4)}-${String(n).slice(4, 6)}-${String(n).slice(6)}`, gap = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5
const weeks = j.funds.SPY.d.filter(d => d >= 20231110), last = weeks.at(-1), r3 = v => v == null || !isFinite(v) ? null : Math.round(v * 1000) / 1000
const at = (l, d) => { let k = -1; while (k + 1 < l.d.length && l.d[k + 1] <= d) k++; return k < 0 ? null : l.p[k] }
const out = [], left = { price: 0, dates: 0, numbers: 0 }
for (const row of j.rows.slice(0, 520)) {
  const o = Object.fromEntries(j.cols.map((k, i) => [k, row[i]])), d = all[o.t], q = d.q, f = dates[o.c]
  if (!d.w || d.w.d[0] > weeks[0] || d.w.d.at(-1) < last - 100) { left.price++; continue }
  if (!f || !q.revenue || !q.net) { left.dates++; continue }
  const filed = q.end.map(e => f.filter(x => Math.abs(gap(x[0], e)) < 9).map(x => x[1]).sort()[0] ?? null), sum = (c, i) => { let s = 0; for (let k = i - 3; k <= i; k++) { if (k < 0 || c[k] == null) return null; s += c[k] } return gap(q.end[i - 3], q.end[i]) < 290 && gap(q.end[i - 3], q.end[i]) > 255 ? s : null }
  const reps = []; let hole = false
  q.end.forEach((e, i) => {
    if (e < '2023-03-15') return; const rev = sum(q.revenue, i), net = sum(q.net, i), before = i >= 4 ? sum(q.revenue, i - 4) : null, y = q.end[i - 4] && Math.abs(gap(q.end[i - 4], e) - 365) < 12 ? q.revenue[i - 4] : null
    if (!filed[i] || rev == null || net == null || q.revenue[i] == null) { hole = true; return }
    const w = weeks.findIndex(x => iso(x) >= filed[i]); if (w < 0) return
    const k = d.splits.reduce((a, [day, n]) => day > e ? a * n : a, 1), sh = q.diluted?.[i], cands = sh && o.sh ? [sh, sh * k] : [], shares = cands.sort((a, b) => Math.abs(Math.log(a / o.sh)) - Math.abs(Math.log(b / o.sh)))[0]
    reps.push([w, e, filed[i], Math.round(q.revenue[i]), y > 0 ? r3(q.revenue[i] / y - 1) : null, before > 0 ? r3(rev / before - 1) : null, rev > 0 ? r3(net / rev) : null, shares && Math.abs(Math.log(shares / o.sh)) < 0.5 && net > 0 ? +(net / shares).toFixed(4) : null, q.src[i]])
  })
  const first = reps.filter(r => r[0] === 0).at(-1); if (hole || !first || reps.length < 10) { left.numbers++; continue }
  const keep = [first, ...reps.filter(r => r[0] > 0)]; out.push({ t: o.t, p: weeks.map(w => at(d.w, w)), r: keep })
}
const spy = weeks.map(w => at(j.funds.SPY, w)); fs.writeFileSync('public/data/replay.json', JSON.stringify({ weeks, spy, cos: out }))
console.log('companies', out.length, 'left out', left, 'KB', Math.round(fs.statSync('public/data/replay.json').size / 1024), 'biggest', out.slice(0, 40).map(x => x.t).join(' '))
const n = out.find(x => x.t === 'NVDA'); console.log(JSON.stringify(n?.r.slice(0, 4)), n?.p[0], j.cols.includes('sh'))
