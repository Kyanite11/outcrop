import type { Row } from "./db";

/** Everyday names for the parts of each kind of business. The SEC's own industry names decide who goes where. The first line that fits wins. */
const PARTS: Record<string, [string, RegExp][]> = {
  Technology: [["Chips", /semiconductor|special industry machinery/i], ["Software", /prepackaged software/i], ["Internet and data", /data processing|data preparation|computer programming services/i], ["Computer services", /integrated systems|computer rental|facilities|services-/i], ["Phones and computers", /computer|broadcasting|telephone|circuit|electronic comp|storage|connectors|wholesale/i], ["Sensors and instruments", /instrument|optical|detection|measur|electrical|laser/i]],
  "Health care": [["Hospitals and care", /hospitals|health services|offices|nursing|home health|care fac/i], ["Labs and tests", /laborator|diagnostic|research|measur|analytical/i], ["Biotech", /biological products/i], ["Drug makers", /pharmaceutical|medicinal/i], ["Medical devices", /surgical|orthopedic|electromedical|x-ray|dental|ophthalmic|instruments/i], ["Health insurers", /service plans/i], ["Distributors and pharmacies", /wholesale|drug stores/i]],
  "Banks and insurance": [["Banks", /commercial banks|savings|banking/i], ["Insurers", /insurance|surety|title|hospital/i], ["Investing and trading", /broker|investment|exchange|dealers|trust/i], ["Cards, loans and payments", /credit|finance|loan|mortgage|services-/i]],
  Industrials: [["Planes and defense", /aircraft|guided|ship|ordnance|defense/i], ["Airlines, trains and trucks", /air trans|air courier|truck|transport|railroad|freight|shipping|courier/i], ["Building", /construct|contractor|engineering|cement|building|heating|plumbing/i], ["Services for companies", /services-|management|wholesale/i], ["Machines and tools", /machin|electric|engine|equip|motors|pump|tool|industrial|instrument|valves/i], ["Waste and water", /refuse|sanitary|waste|hazardous/i]],
  "Consumer goods": [["Drinks", /beverage|drinks|malt|wine/i], ["Tobacco", /cigarette|tobacco/i], ["Food", /food|meat|dairy|bakery|grain|sugar|agricultur|poultry|canned|confection|fats|grocer/i], ["Clothes and shoes", /apparel|footwear|garment|textile|leather|knit|fabric|jewel|watch/i], ["Beauty and cleaning", /perfume|soap|cosmetic/i], ["For the home", /furniture|household|appliance|carpet|cutlery|housewares/i], ["Toys and sport", /toys|sporting|games|dolls/i]],
  "Retail and restaurants": [["Restaurants", /eating/i], ["Online shops", /catalog/i], ["Food and everything", /grocery|variety|convenience|department|food/i], ["Clothes shops", /apparel|clothing|shoe|jewel/i], ["Home and garden", /building|lumber|furniture|home|computer|hardware|nurser/i], ["Car parts", /auto/i]],
  Energy: [["Oil and gas producers", /crude|exploration/i], ["Drilling and services", /services|drilling|machinery/i], ["Refiners and fuel", /refining|petroleum|coal/i], ["Pipelines", /transmis|pipe/i]],
  Materials: [["Mining", /gold|metal mining|mining|silver|copper|coal|ores/i], ["Chemicals", /chemic|plastic|paint|fertil/i], ["Steel and metals", /steel|alumin|rolling|metal|foundr/i], ["Paper and packaging", /paper|box|container|lumber|wood|glass/i]],
  "Media and telecom": [["Phone and internet", /telephone|communications serv|radiotelephone|telegraph/i], ["TV, film and music", /televis|cable|radio broad|motion|video|amusement|record/i], ["Advertising", /advertis/i], ["Books, papers and print", /news|publish|print|books|periodic/i], ["Apps and data", /computer|software|data/i]],
  Property: [["Property funds", /investment trust/i], ["Owners, builders and agents", /./]],
  Utilities: [["Electricity", /electric|cogeneration/i], ["Gas", /gas/i], ["Water", /water/i]],
  "Consumer services": [["Hotels", /hotel|lodging/i], ["Schools", /educational/i], ["Fun, sport and gambling", /amusement|recreation|racing|sports|motion/i], ["Home builders", /builder|dwelling/i], ["Travel and rental", /rental|transport|water|repair/i]],
  Cars: [["Car makers", /passenger car|motor homes|truck|motorcycle/i], ["Parts", /parts/i], ["Dealers", /dealer/i]],
};
const cache = new Map<Row, string>();
export function partOf(r: Row) { let p = cache.get(r); if (!p) { p = PARTS[r.s]?.find((x) => x[1].test(r.i))?.[0] ?? "Others"; cache.set(r, p); } return p; }
/** A kind of business, split into its parts. Parts with only a few companies go together. */
export function split(list: Row[]): [string, Row[]][] {
  const m = new Map<string, Row[]>(); for (const r of list) { const p = partOf(r); m.set(p, [...(m.get(p) ?? []), r]); }
  const rest: Row[] = [], out: [string, Row[]][] = []; for (const [n, l] of m) if (n === "Others" || l.length < 4) rest.push(...l); else out.push([n, l]);
  if (rest.length) out.push(["Others", rest.sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0))]); return out;
}
