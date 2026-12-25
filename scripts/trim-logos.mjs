// Gets the logos ready to sit in a rounded tile: no see-through parts, no light line around a colored one.
// Writes data/logos.json with the full list and the ones that have a white ground. Running it again changes nothing.
import fs from "node:fs";
import sharp from "sharp";
const DIR = "public/logos", files = fs.readdirSync(DIR).filter((f) => f.endsWith(".webp")), pale = [], all = [], cut = [];
const work = async (f) => {
  const t = f.slice(0, -5), src = fs.readFileSync(`${DIR}/${f}`), meta = await sharp(src).metadata(), { data: d, info } = await sharp(src).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height;
  const light = (x, y) => { const i = (y * W + x) * 3; return Math.min(d[i], d[i + 1], d[i + 2]) > 205; };
  /** How much of the ring this many pixels in from the edge is light. */
  const ring = (k) => { let n = 0, a = 0; for (let x = k; x < W - k; x++) { a += 2; n += light(x, k) + light(x, H - 1 - k); } for (let y = k + 1; y < H - 1 - k; y++) { a += 2; n += light(k, y) + light(W - 1 - k, y); } return n / a; };
  all.push(t); const most = Math.round(W * 0.09), r = Array.from({ length: most + 1 }, (_, k) => ring(k)); let k = 0;
  if (r[0] > 0.12) { const i = r.findIndex((v) => v < 0.1); if (i > 0 && r[0] - r[i] > 0.3) k = i + 1; }
  if (!k && r[0] > 0.6) pale.push(t);
  if (k || meta.hasAlpha) { const out = await sharp(src).flatten({ background: "#fff" }).extract({ left: k, top: k, width: W - 2 * k, height: H - 2 * k }).resize(W, H).webp({ quality: 90 }).toBuffer(); fs.writeFileSync(`${DIR}/${f}`, out); if (k) cut.push(`${t} ${k}`); }
};
for (let i = 0; i < files.length; i += 24) await Promise.all(files.slice(i, i + 24).map(work));
fs.writeFileSync("public/data/logos.json", JSON.stringify({ all: all.sort(), pale: pale.sort() }));
console.log(all.length, "logos,", pale.length, "on white, trimmed:", cut.join(", "));
