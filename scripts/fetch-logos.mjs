/* Company logos for the largest companies. Every company's own website says which picture stands for it (the icon phones show on the home screen).
   Websites come from Wikidata, by SEC number. The result is one small square picture per company in public/logos/. */
import fs from "node:fs"; import sharp from "sharp"; import * as SI from "simple-icons";
const N = Number(process.argv[2] ?? 700), OUT = "public/logos", RAW = ".cache/logos"; fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
const j = JSON.parse(fs.readFileSync("public/data/index.json")), at = (k) => j.cols.indexOf(k), rows = j.rows.map((r) => ({ t: r[at("t")], n: r[at("n")], c: r[at("c")] })).slice(0, N);
const sites = new Map(), pics = new Map(); for (const l of fs.readFileSync(".cache/wikidata-sites.csv", "utf8").split(/\r?\n/).slice(1)) { const [cik, site, small, logo] = l.split(","); if (small || logo) pics.set(+cik, [...new Set([...(pics.get(+cik) ?? []), small, logo].filter(Boolean))]); if (!site) continue; const c = +cik, host = (() => { try { return new URL(site).host.replace(/^www\./, ""); } catch { return ""; } })(); if (host) sites.set(c, [...(sites.get(c) ?? []), host]); }
const { sites: FIX, icons: FIXI, skip: SKIP } = JSON.parse(fs.readFileSync("data/websites.json", "utf8"));
const UA = { "user-agent": "Mozilla/5.0 (compatible; logo-check/1.0)", accept: "text/html,image/*,*/*" };
const get = async (u, ms = 9000) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms), redirect: "follow" }); if (!r.ok) throw new Error(String(r.status)); return r; };
/** A square of 96 pixels. Pictures with a clear background sit on white, so they can be read in dark mode too. */
async function tile(buf, svg = false, wide = 1.25) {
  let im = sharp(buf, svg ? { density: 300 } : {}); const m = await im.metadata(); if (!m.width || !m.height || (!svg && Math.min(m.width, m.height) < 48) || m.width / m.height > wide || m.height / m.width > 1.25) return null;
  const { data, info } = await sharp(buf, svg ? { density: 300 } : {}).resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let clear = 0, light = 0, seen = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 40) clear++; else { seen++; if (data[i] + data[i + 1] + data[i + 2] > 690) light++; } }
  if (seen < 200) return null; const st = await sharp(data, { raw: { width: 96, height: 96, channels: 4 } }).flatten({ background: '#ffffff' }).stats(); if (Math.max(...st.channels.slice(0, 3).map((c) => c.stdev)) < 14) return null; // One flat color says nothing.
  const corner = [0, 95, 95 * 96, 96 * 96 - 1].filter((p) => data[p * 4 + 3] < 40).length, open = clear / (96 * 96) > 0.12 && corner >= 3;
  // A white mark on nothing would vanish on white, so it gets the app's petrol.
  const bg = light / seen > 0.8 ? "#0f2a2e" : "#ffffff";
  // An icon with round corners keeps its own color in them.
  const px = (x, y) => { const i = (y * 96 + x) * 4; return data[i + 3] > 200 ? [data[i], data[i + 1], data[i + 2]] : null; }, mids = [px(48, 1), px(48, 94), px(1, 48), px(94, 48)], edge = mids.every(Boolean) && corner >= 3 ? "#" + mids[2].map((v) => v.toString(16).padStart(2, "0")).join("") : null;
  // Rounded icons already fill their square. Loose marks get some room.
  const pad = clear / (96 * 96) > 0.3 ? 12 : 0, inner = 96 - pad * 2;
  const pic = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(inner, inner).png().toBuffer();
  return sharp({ create: { width: 96, height: 96, channels: 4, background: edge ?? (open ? bg : "#ffffff") } }).composite([{ input: pic, left: pad, top: pad }]).flatten({ background: edge ?? bg }).webp({ quality: 88 }).toBuffer();
}
const WHY = [];
const attr = (tag, k) => new RegExp(`${k}\\s*=\\s*["']?([^"'\\s>]+)`, "i").exec(tag)?.[1];
let DUCK = null;
async function find(host) {
  const tries = []; let base = `https://${host}/`;
  try { const r = await get(base); base = r.url; const html = (await r.text()).slice(0, 400000); for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) { const rel = (/rel\s*=\s*["']([^"']+)/i.exec(tag)?.[1] ?? attr(tag, "rel") ?? "").toLowerCase(), href = attr(tag, "href"); if (!href || !/icon/.test(rel) || /mask/.test(rel)) continue; const s = parseInt(attr(tag, "sizes") ?? "0") || 0, svg = /\.svg/i.test(href); tries.push([/apple/.test(rel) ? 400 + s : svg ? 350 : s >= 96 ? 300 + s : s, new URL(href.replaceAll("&amp;", "&"), base).href]); } } catch { /* the icon may still answer */ }
  tries.sort((a, b) => b[0] - a[0]); const list = [...tries.map((x) => x[1]).slice(0, 4), new URL("/apple-touch-icon.png", base).href, `https://icons.duckduckgo.com/ip3/${host}.ico`];
  for (const u of list) try { if (u.includes('duckduckgo') && DUCK === null) DUCK = Buffer.from(await (await fetch('https://icons.duckduckgo.com/ip3/no-such-company-here.example.ico')).arrayBuffer()); const r = await get(u, 7000), b = Buffer.from(await r.arrayBuffer()), svg = /svg/.test(r.headers.get("content-type") ?? "") || b.subarray(0, 300).toString().includes("<svg"); if (DUCK?.equals(b)) continue; let x = b; if (b[0] === 0 && b[1] === 0 && b[2] === 1) x = await ico(b); if (!x) continue; const t = await tile(x, svg); if (t) return [t, u]; } catch (e) { WHY.push(`${host} ${String(e.message).slice(0, 60)} ${u.slice(0, 70)}`); }
  return null;
}
/** Icon files hold several pictures. The largest one inside is a PNG in newer files. */
async function ico(b) {
  const n = b.readUInt16LE(4); let best = null; for (let i = 0; i < n; i++) { const o = 6 + i * 16, w = b[o] || 256, bits = b.readUInt16LE(o + 6), off = b.readUInt32LE(o + 12), size = b.readUInt32LE(o + 8), png = b[off] === 0x89; if ((png || bits === 32) && (!best || w > best.w)) best = { w, png, off, size }; }
  if (!best || best.w < 48) return null; if (best.png) return b.subarray(best.off, best.off + best.size);
  const w = best.w, raw = Buffer.alloc(w * w * 4), p = best.off + b.readUInt32LE(best.off); if (p + w * w * 4 > b.length) return null; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const a = p + ((w - 1 - y) * w + x) * 4, z = (y * w + x) * 4; raw[z] = b[a + 2]; raw[z + 1] = b[a + 1]; raw[z + 2] = b[a]; raw[z + 3] = b[a + 3]; }
  return sharp(raw, { raw: { width: w, height: w, channels: 4 } }).png().toBuffer();
}
/** Simple Icons (CC0): one white shape on the brand's color. */
const ICONS = new Map(Object.values(SI).filter((x) => x?.title).map((x) => [x.title.toLowerCase().replace(/[^a-z0-9]/g, ""), x]));
async function drawn(r) {
  const k = (FIXI[r.t] ?? r.n).toLowerCase().replace(/[^a-z0-9]/g, ""), x = ICONS.get(k); if (!x) return null; const c = parseInt(x.hex, 16), light = ((c >> 16) * 3 + ((c >> 8) & 255) * 6 + (c & 255)) / 10 > 190;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#${x.hex}"/><g transform="translate(18 18) scale(2.5)"><path fill="${light ? "#111" : "#fff"}" d="${x.path}"/></g></svg>`)).webp({ quality: 90 }).toBuffer();
}
/** The logo on Wikidata, when it's close to a square. */
async function commons(c) { for (const u of pics.get(c) ?? []) try { const r = await get(u.replace("http:", "https:") + "?width=320"), b = Buffer.from(await r.arrayBuffer()), t = await tile(b, false, 3.6); if (t) return [t, u]; } catch { /* next */ } return null; }
const log = fs.existsSync(`${RAW}/log.json`) ? JSON.parse(fs.readFileSync(`${RAW}/log.json`)) : {}, todo = rows.filter((r) => !log[r.t]?.ok || process.argv.includes("--again")); let k = 0;
await Promise.all(Array.from({ length: 20 }, async () => { while (k < todo.length) { const r = todo[k++], hosts = FIX[r.t] ? [FIX[r.t]] : [...new Set(sites.get(r.c) ?? [])].slice(0, 3); let got = null; for (const h of hosts) { got = await find(h); if (got) break; } if (!got || SKIP.includes(r.t)) { const d = await drawn(r); got = d ? [d, "Simple Icons"] : SKIP.includes(r.t) ? null : await commons(r.c); } if (got) fs.writeFileSync(`${OUT}/${r.t}.webp`, got[0]); log[r.t] = { ok: !!got, from: got?.[1] ?? null, hosts }; } }));
fs.writeFileSync(`${RAW}/log.json`, JSON.stringify(log, null, 1));
const have = fs.readdirSync(OUT); await import("./trim-logos.mjs");
fs.writeFileSync(`${RAW}/why.txt`, WHY.join("\n"));
console.log(`${have.length} logos, ${rows.filter((r) => !log[r.t]?.ok).length} missing:`, rows.filter((r) => !log[r.t]?.ok).slice(0, 90).map((r) => `${r.t}${log[r.t].hosts.length ? "" : "*"}`).join(" "));
