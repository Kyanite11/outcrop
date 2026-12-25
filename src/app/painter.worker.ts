import { Painter, type Told } from "./painter";
/** One thread for all dot pictures. Every message names the picture it’s for. */
export type Msg = { id: number } & ({ cv: OffscreenCanvas } | { size: [number, number, number] } | { data: Float32Array<ArrayBuffer>; t0: number; dur: number } | { end: true });
const all = new Map<number, Painter>(), port = self as unknown as { onmessage: (e: MessageEvent<Msg>) => void; postMessage: (m: { id: number; what: Told }) => void };
port.onmessage = ({ data: m }) => {
  if ("cv" in m) { all.set(m.id, new Painter(m.cv, (what) => port.postMessage({ id: m.id, what }))); return; } const p = all.get(m.id); if (!p) return;
  if ("size" in m) p.size(...m.size); else if ("data" in m) p.move(m.data, m.t0, m.dur); else { p.end(); all.delete(m.id); }
};
