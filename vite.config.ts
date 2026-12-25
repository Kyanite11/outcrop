import { defineConfig } from "vite";
/** On a touch screen `:hover` stays on after a tap, so those rules only count where something can hover. */
const hover = { postcssPlugin: "hover-only", OnceExit(root: any, { AtRule }: any) { root.walkRules((r: any) => {
  if (!r.selector.includes(":hover") || (r.parent.type === "atrule" && /keyframes|hover: ?hover/.test(r.parent.name + r.parent.params))) return;
  const on: string[] = [], off: string[] = []; for (const s of r.selectors) (/:hover/.test(s) && !/:is\([^)]*:hover[^)]*,|:is\([^)]*,[^)]*:hover/.test(s) ? on : off).push(s); if (!on.length) return;
  const m = new AtRule({ name: "media", params: "(hover:hover)" }); m.append(r.clone({ selectors: on })); r.after(m); if (off.length) r.selectors = off; else r.remove();
}); } };
export default defineConfig({ base: "./", css: { postcss: { plugins: [hover] } }, build: { target: "es2022", chunkSizeWarningLimit: 900 }, preview: { headers: { "Cache-Control": "no-cache" } } });
