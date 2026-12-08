/*!
 * Bhava GL — a small WebGL sprite batcher for pictures that a 2D canvas painted.
 *
 * Bhava's characters and places stay painted by the 2D canvas (curves, washes, hatching: the look).
 * This only moves the pictures to the screen: each one is a texture, drawn as a quad by the GPU,
 * with the paper-cutout shadow and the scene light done in the shader instead of by the canvas.
 * Pictures are uploaded only when they change, and only the part of the canvas that holds them.
 *
 * It knows nothing about Bhava, a game loop or an engine:
 *
 *   const gl = GLSprites.create(canvas);            // null when the browser has no WebGL
 *   const tex = gl.texture();                       // a texture you refill (a live drawing)
 *   gl.upload(tex, someCanvas, 0, 0, w, h);         // copy that rectangle of someCanvas into it
 *   gl.begin(canvas.width, canvas.height);          // each frame:
 *   gl.draw(tex, x, y, w, h, { sw: w, sh: h, alpha: 1, shadow: [r, g, b, a], tint: [r, g, b, a] });
 *   gl.image(mangoCanvas, x, y, w, h, { rot, ox, oy });   // static pictures: uploaded once, cached
 *   gl.ellipse(cx, cy, rx, ry, [r, g, b, a]);
 *   gl.end();
 *
 * Coordinates are canvas pixels, origin top left. Colours are 0..1, not premultiplied.
 * WebGL2 when there is one (uploads just a rectangle of the source), else WebGL1 (uploads the whole
 * source canvas, so keep it small), else create() returns null and you keep your 2D canvas.
 */
import { memory } from './bhava-memory.js';

const FL = 14; // floats per vertex: x y | u v | alpha | tint rgba | mode | shadow... see VS
const MAX_Q = 2048;

const VS = (v2) => `${v2 ? '#version 300 es\n#define attribute in\n#define varying out' : ''}
attribute vec2 aP; attribute vec2 aUV; attribute float aA; attribute vec4 aT; attribute vec4 aE;
uniform vec2 uView;
varying vec2 vUV; varying float vA; varying vec4 vT; varying vec4 vE;
void main() {
  vec2 n = aP / uView * 2.0 - 1.0;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
  vUV = aUV; vA = aA; vT = aT; vE = aE;
}`;
// vE.x: 0 = texture, 1 = ellipse (uv in -1..1 across it, vE.zw = its radii in pixels)
// vT: overlay colour and amount, "source-atop": rgb = mix(rgb, T.rgb * a, T.a). A shadow is the
// same with T.a = 1 (the silhouette in one colour), then vA carries its opacity.
const FS = (v2) => `${v2 ? '#version 300 es\nprecision mediump float;\n#define varying in\n#define texture2D texture\nout vec4 oC;\n#define gl_FragColor oC' : 'precision mediump float;'}
uniform sampler2D uTex;
varying vec2 vUV; varying float vA; varying vec4 vT; varying vec4 vE;
void main() {
  vec4 c;
  if (vE.x > 0.5) {
    // distance to the edge in pixels (the ellipse's radii are vE.zw), one pixel of antialiasing
    float d = max(length(vUV), 1e-4);
    float g = length(vec2(vUV.x / vE.z, vUV.y / vE.w)) / d;
    c = vec4(clamp((1.0 - d) / g + 0.5, 0.0, 1.0));
  }
  else c = texture2D(uTex, vUV);
  c.rgb = mix(c.rgb, vT.rgb * c.a, vT.a);
  gl_FragColor = c * vA;
}`;

export class GLSprites {
  /** a GLSprites on this canvas, or null when WebGL is not available. opts.webgl1 forces WebGL1. */
  static create(canvas, opts = {}) {
    try { return new GLSprites(canvas, opts); } catch (e) { if (opts.debug) console.warn('Bhava GL:', e.message); return null; }
  }
  constructor(canvas, { webgl1 = false } = {}) {
    const attrs = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
    let gl = webgl1 ? null : canvas.getContext('webgl2', attrs);
    this.v2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl) throw new Error('no WebGL');
    this.gl = gl; this.canvas = canvas;
    this.data = new Float32Array(MAX_Q * 4 * FL); this.nq = 0; this.cur = null;
    this.stats = { uploads: 0, uploadPx: 0, draws: 0, quads: 0 };
    this._imgs = new WeakMap(); this._texs = new Set();
    this._init();
    this._lost = (e) => { e.preventDefault(); this.lost = true; };
    this._restored = () => { this._init(); this.lost = false; for (const t of this._texs) { t.gl = null; t.w = t.h = 0; t.version = -1; } this._imgs = new WeakMap(); this.onRestore && this.onRestore(); };
    canvas.addEventListener('webglcontextlost', this._lost);
    canvas.addEventListener('webglcontextrestored', this._restored);
  }
  get kind() { return this.v2 ? 'webgl2' : 'webgl1'; }

  _init() {
    const gl = this.gl, v2 = this.v2;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS(v2))); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS(v2)));
    ['aP', 'aUV', 'aA', 'aT', 'aE'].forEach((n, i) => gl.bindAttribLocation(pr, i, n));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    this.pr = pr; this.uView = gl.getUniformLocation(pr, 'uView');
    gl.useProgram(pr); gl.uniform1i(gl.getUniformLocation(pr, 'uTex'), 0);
    this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.STREAM_DRAW);
    const B = FL * 4;
    [[0, 2, 0], [1, 2, 8], [2, 1, 16], [3, 4, 20], [4, 4, 36]].forEach(([loc, size, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, B, off); });
    const idx = new Uint16Array(MAX_Q * 6);
    for (let i = 0; i < MAX_Q; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    // a 1×1 white texture, bound when only ellipses are drawn
    this.white = this.texture(); this._alloc(this.white, 1, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  }

  /** a texture handle; its GPU storage grows to fit what you upload */
  texture() { const t = { gl: null, w: 0, h: 0, version: -1 }; this._texs.add(t); return t; }
  _alloc(t, w, h) {
    const gl = this.gl;
    if (!t.gl) t.gl = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t.gl);
    if (w > t.w || h > t.h) {
      // grow in steps so a drawing that breathes a little doesn't reallocate every frame
      const W = Math.max(w, t.w, Math.ceil(w * 1.15 / 16) * 16), H = Math.max(h, t.h, Math.ceil(h * 1.15 / 16) * 16);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      t.w = W; t.h = H;
      if (t.mem) t.mem.resize(W * H * 4); else t.mem = memory.register('gpu sprites', W * H * 4, { owner: this, pinned: true });
    }
  }
  /**
   * Copy the rectangle (sx, sy, w, h) of a canvas or image into the texture at (0, 0).
   * WebGL1 cannot take part of a canvas, so there the whole source is copied (keep it just big enough).
   */
  upload(t, src, sx, sy, w, h) {
    if (this.lost || w <= 0 || h <= 0) return;
    if (this.cur && this.cur === t) this._flush();
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (this.v2) {
      this._alloc(t, w, h);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, sx); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, sy); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, src.width);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      this.stats.uploadPx += w * h;
    } else {
      this._alloc(t, src.width, src.height);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.stats.uploadPx += src.width * src.height;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    t.version++;
    this.stats.uploads++;
  }
  /** the texture of a picture that never changes (uploaded the first time it is drawn) */
  imageTexture(img) {
    let t = this._imgs.get(img);
    if (!t || !t.gl) { t = this.texture(); this._imgs.set(img, t); this.upload(t, img, 0, 0, img.width, img.height); }
    return t;
  }
  /** forget a texture (call when a drawing goes away) */
  free(t) { if (!t) return; if (t.mem) { t.mem.release(); t.mem = null; } if (t.gl && !this.lost) this.gl.deleteTexture(t.gl); t.gl = null; t.w = t.h = 0; this._texs.delete(t); }

  begin(W, H, clear = true) {
    const gl = this.gl;
    this.W = W; this.H = H; this.nq = 0; this.cur = null;
    this.stats.draws = 0; this.stats.quads = 0;
    if (this.lost) return;
    gl.viewport(0, 0, W, H);
    if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.useProgram(this.pr); gl.uniform2f(this.uView, W, H);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.activeTexture(gl.TEXTURE0);
  }
  _flush() {
    if (!this.nq || this.lost) { this.nq = 0; return; }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, (this.cur || this.white).gl);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.nq * 4 * FL));
    gl.drawElements(gl.TRIANGLES, this.nq * 6, gl.UNSIGNED_SHORT, 0);
    this.stats.draws++; this.stats.quads += this.nq;
    this.nq = 0;
  }
  _use(t) {
    // ellipses (t === null) don't sample, so they never break a batch
    if (t && t !== this.cur) { this._flush(); this.cur = t; }
    if (this.nq >= MAX_Q) this._flush();
  }
  _quad(pts, uv, a, T, mode, rx = 0, ry = 0) {
    const d = this.data;
    let o = this.nq * 4 * FL;
    for (let i = 0; i < 4; i++, o += FL) {
      d[o] = pts[i * 2]; d[o + 1] = pts[i * 2 + 1]; d[o + 2] = uv[i * 2]; d[o + 3] = uv[i * 2 + 1]; d[o + 4] = a;
      d[o + 5] = T[0]; d[o + 6] = T[1]; d[o + 7] = T[2]; d[o + 8] = T[3];
      d[o + 9] = mode; d[o + 10] = 0; d[o + 11] = rx; d[o + 12] = ry; d[o + 13] = 0;
    }
    this.nq++;
  }

  /**
   * Draw the (sx, sy, sw, sh) part of texture t into the rectangle (x, y, w, h).
   * o.alpha: opacity. o.tint: [r, g, b, amount] laid over the picture where it is drawn (scene light).
   * o.shadow: [r, g, b, a] draws the picture's silhouette in that colour instead (a paper-cutout shadow).
   * o.rot (radians) turns it about (x + o.ox, y + o.oy); o.flip mirrors it left-right.
   */
  draw(t, x, y, w, h, o = {}) {
    if (this.lost || !t.gl) return;
    this._use(t);
    const sx = o.sx || 0, sy = o.sy || 0, sw = o.sw ?? w, sh = o.sh ?? h;
    let u0 = sx / t.w, v0 = sy / t.h, u1 = (sx + sw) / t.w, v1 = (sy + sh) / t.h;
    if (o.flip) { const q = u0; u0 = u1; u1 = q; }
    const P = _P;
    P[0] = x; P[1] = y; P[2] = x + w; P[3] = y; P[4] = x; P[5] = y + h; P[6] = x + w; P[7] = y + h;
    if (o.rot) {
      const cx = x + (o.ox ?? w / 2), cy = y + (o.oy ?? h / 2), c = Math.cos(o.rot), s = Math.sin(o.rot);
      for (let i = 0; i < 8; i += 2) { const dx = P[i] - cx, dy = P[i + 1] - cy; P[i] = cx + dx * c - dy * s; P[i + 1] = cy + dx * s + dy * c; }
    }
    const U = _U; U[0] = u0; U[1] = v0; U[2] = u1; U[3] = v0; U[4] = u0; U[5] = v1; U[6] = u1; U[7] = v1;
    let a = o.alpha ?? 1, T = o.tint || NO_T;
    if (o.shadow) { T = _S; _S[0] = o.shadow[0]; _S[1] = o.shadow[1]; _S[2] = o.shadow[2]; _S[3] = 1; a *= o.shadow[3]; }
    this._quad(P, U, a, T, 0);
  }
  /** a static picture (canvas or image): uploaded once, then drawn like draw() */
  image(img, x, y, w = img.width, h = img.height, o = {}) {
    const t = this.imageTexture(img);
    this.draw(t, x, y, w, h, { ...o, sw: img.width, sh: img.height });
  }
  /** a filled, antialiased ellipse; col = [r, g, b, a] */
  ellipse(cx, cy, rx, ry, col) {
    if (this.lost || rx <= 0 || ry <= 0) return;
    this._use(null);
    // one pixel of room around it for the antialiased edge
    const ex = 1 + 1 / Math.max(0.5, Math.min(rx, ry)), P = _P, U = _U;
    P[0] = cx - rx * ex; P[1] = cy - ry * ex; P[2] = cx + rx * ex; P[3] = P[1]; P[4] = P[0]; P[5] = cy + ry * ex; P[6] = P[2]; P[7] = P[5];
    U[0] = -ex; U[1] = -ex; U[2] = ex; U[3] = -ex; U[4] = -ex; U[5] = ex; U[6] = ex; U[7] = ex;
    _S[0] = col[0]; _S[1] = col[1]; _S[2] = col[2]; _S[3] = 1;
    this._quad(P, U, col[3], _S, 1, rx, ry);
  }
  end() { this._flush(); this.cur = null; }

  destroy() {
    for (const t of this._texs) this.free(t);
    this.canvas.removeEventListener('webglcontextlost', this._lost);
    this.canvas.removeEventListener('webglcontextrestored', this._restored);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
const _P = new Float32Array(8), _U = new Float32Array(8), _S = [0, 0, 0, 1], NO_T = [0, 0, 0, 0];

/** '#2a1608' or 'rgba(..)'-free helper: hex colour + alpha → [r, g, b, a] in 0..1 */
export function glColor(hex, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
}
