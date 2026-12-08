// Bhava World: the ground. Height along x (cosine-eased between the place's terrain points, plus
// noisy roughness on rocky stretches), what surface is where, and where the water is.
// Pure maths on the place spec; no drawing, no DOM.
import { smooth, vnoise } from './paint.js';

export class Terrain {
  /** world gives W, WW, GY, X() and place. */
  constructor(world) { this.world = world; this.pts = []; this.roughSeg = []; }

  /** Read the place's terrain into world units. Called on every bake. */
  prepare(place) {
    const X = (v) => this.world.X(v), t = place.terrain || {};
    this.pts = (t.points || []).map((p) => [X(p[0]), p[1]]).sort((a, b) => a[0] - b[0]);
    this.roughSeg = (t.surfaces || []).filter((s) => (s[3] && s[3].rough) || s[2] === 'rock').map((s) => [X(s[0]), X(s[1]), (s[3] && s[3].rough) ?? 22]);
  }

  /** Height of the ground above the flat ground line at x (world units, up is positive). */
  height(x) {
    const t = this.world.place.terrain;
    if (!t || !t.points || !t.points.length) return 0;
    const pts = this.pts;
    if (x <= pts[0][0]) return pts[0][1] + this.rough(x);
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1] + this.rough(x);
    let i = 0;
    while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1], f = (x - a[0]) / (b[0] - a[0] || 1), u = (1 - Math.cos(f * Math.PI)) / 2;
    return a[1] + (b[1] - a[1]) * u + this.rough(x);
  }

  rough(x) {
    const r = this.roughSeg;
    if (!r) return 0;
    let amp = 0;
    for (const s of r) if (x >= s[0] && x <= s[1]) amp = Math.max(amp, s[2] * smooth(s[0], s[0] + 60, x) * smooth(s[1], s[1] - 60, x));
    return amp ? (vnoise(x / 38) - 0.5) * amp + (vnoise(x / 11) - 0.5) * amp * 0.35 : 0;
  }

  /** Screen-space y of the ground at x. Indoors the floor is flat. */
  groundAt(x) { const w = this.world; return w.place.kind === 'indoor' ? w.GY : w.GY - this.height(x); }

  surfaceAt(x) {
    const w = this.world, t = w.place.terrain;
    if (t && t.surfaces) for (const s of t.surfaces) { if (x >= w.X(s[0]) && x <= w.X(s[1])) return s[2]; }
    return (t && t.surface) || 'grass';
  }

  /** y of the water surface at x, or null where there is no water. */
  waterY(x) {
    const w = this.world, wt = w.place.water;
    if (!wt) return null;
    const x0 = w.X(wt.x0 ?? 0), x1 = w.X(wt.x1 ?? 1);
    if (x < x0 || x > x1) return null;
    return w.GY - (wt.level ?? 0);
  }

  /** Editing: raise (or with negative dh lower) the ground at x by dh units. Changes place.terrain. */
  raise(x, dh) {
    const w = this.world;
    x = w.X(x);
    const t = (w.place.terrain = w.place.terrain || { points: [] });
    if (!t.points || !t.points.length) t.points = [[0, 0], [1, 0]];
    this.prepare(w.place); // a place that had no terrain yet has none prepared
    const f = +(x / w.WW).toFixed(3), h = Math.round(this.height(x) - this.rough(x) + dh);
    const near = t.points.find((p) => Math.abs(p[0] - f) < 0.015);
    if (near) near[1] = h;
    else { t.points.push([f, h]); t.points.sort((a, b) => a[0] - b[0]); }
  }
}
