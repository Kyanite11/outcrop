/** Draws all dots of a Field in a single WebGL call. It runs in a thread of its own, because starting the graphics card can take over half a second and would freeze the page. */
const VERT = `#version 300 es
in vec4 aFrom; in vec4 aTo; in vec4 cFrom; in vec4 cTo; in float aWait;
uniform vec2 uSize; uniform float uT; uniform float uDpr; out vec4 vC; out float vR;
void main(){ float k = clamp((uT - aWait * .34) / .66, 0., 1.); k = k < .5 ? 8. * k * k * k * k : 1. - pow(-2. * k + 2., 4.) / 2.;
  vec4 p = mix(aFrom, aTo, k); vC = mix(cFrom, cTo, k); vR = p.z * uDpr; gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); gl_PointSize = vR * 2. + 2.; }`;
const FRAG = `#version 300 es
precision highp float; in vec4 vC; in float vR; out vec4 o;
void main(){ vec2 q = (gl_PointCoord - .5) * (vR * 2. + 2.); float d = length(q), a = clamp(vR - d + .5, 0., 1.) * vC.a; o = vec4(vC.rgb * a, a); }`;
export type Told = "ready" | "lost" | "none";
type Canvas = HTMLCanvasElement | OffscreenCanvas;
const clock = () => performance.timeOrigin + performance.now();
export class Painter {
  private gl: WebGL2RenderingContext | null; private prog: WebGLProgram | null = null; private vao: WebGLVertexArrayObject | null = null; private buf: WebGLBuffer | null = null; private u: Record<string, WebGLUniformLocation | null> = {};
  private data: Float32Array<ArrayBuffer> = new Float32Array(0); private W = 1; private H = 1; private k = 1; private t0 = 0; private dur = 0; private raf = 0; private ready = false; private dirty = true; private sized = true;
  constructor(private cv: Canvas, tell: (what: Told) => void) {
    const gl = (this.gl = (cv as HTMLCanvasElement).getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" })); if (!gl) { tell("none"); return; }
    cv.addEventListener("webglcontextlost", (e: Event) => { e.preventDefault(); if (this.gl) { this.gl = null; tell("lost"); } });
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = (this.prog = gl.createProgram()!); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); ["aFrom", "aTo", "cFrom", "cTo", "aWait"].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    const ext = gl.getExtension("KHR_parallel_shader_compile"), poll = () => { if (!this.gl) return; if (ext && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) { requestAnimationFrame(poll); return; }
      for (const n of ["uSize", "uT", "uDpr"]) this.u[n] = gl.getUniformLocation(p, n); this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); [4, 4, 4, 4, 1].reduce((at, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 68, at * 4); return at + n; }, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.ready = true; tell("ready"); this.run(); }; poll();
  }
  size(W: number, H: number, k: number) { this.W = W; this.H = H; this.k = k; this.sized = true; this.run(); }
  /** `t0` is when the dots set off, on a clock both threads share. */
  move(data: Float32Array<ArrayBuffer>, t0: number, dur: number) { this.data = data; this.t0 = t0; this.dur = dur; this.dirty = true; this.run(); }
  private run() { if (!this.raf && this.ready) this.raf = requestAnimationFrame(this.step); }
  private step = () => {
    this.raf = 0; const gl = this.gl; if (!gl) return; const t = this.dur ? Math.max(0, Math.min(1, (clock() - this.t0) / this.dur)) : 1; if (this.sized) { this.cv.width = Math.round(this.W * this.k); this.cv.height = Math.round(this.H * this.k); this.sized = false; }
    gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.prog); gl.bindVertexArray(this.vao); if (this.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.STATIC_DRAW); this.dirty = false; }
    gl.uniform2f(this.u.uSize, this.W, this.H); gl.uniform1f(this.u.uT, t); gl.uniform1f(this.u.uDpr, this.k); gl.drawArrays(gl.POINTS, 0, this.data.length / 17); if (t < 1) this.run();
  };
  end() { const gl = this.gl; this.gl = null; this.ready = false; cancelAnimationFrame(this.raf); gl?.getExtension("WEBGL_lose_context")?.loseContext(); }
}
