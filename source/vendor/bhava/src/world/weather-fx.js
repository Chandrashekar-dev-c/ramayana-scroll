// Bhava World: what the weather does to things. Rain, snow, drips, splashes, ripples, breath puffs,
// sweat, sparks and smoke, and how wet, snowy, cold and hot each character is. Rain lands on roofs,
// treetops, heads and shoulders, water and the ground; characters by a fire stay warm and dry off.
// Simulation only: render.js draws the particles.
import { clamp } from './paint.js';

/** Remove dead particles in place (same order, no new array each frame). */
function keep(a, alive) { let j = 0; for (let i = 0; i < a.length; i++) if (alive(a[i])) a[j++] = a[i]; a.length = j; return a; }

/** Hard caps on live particles per kind: a storm, a big fire or a crowd sweating can't run away.
 *  At 'lite' quality the world uses half of each. */
export const PARTICLE_CAPS = { drops: 1600, flakes: 1200, splash: 900 /* keeps the newest */, drips: 400, ripples: 300, puffs: 240, sparks: 300, smoke: 120, sweat: 160 };
export class WeatherFx {
  constructor(world) {
    this.world = world;
    this.P = { drops: [], flakes: [], splash: [], drips: [], ripples: [], puffs: [], sparks: [], smoke: [], sweat: [] };
    this.caps = { ...PARTICLE_CAPS };
    this.dropped = 0; // particles not made because a cap was reached
    this._hits = []; // this frame's characters with their head and shoulder geometry
  }

  clear() { for (const k in this.P) this.P[k].length = 0; }
  /** room for one more of this kind? */
  _cap(k) { const c = this.caps[k] * (this.world.look === 'lite' ? 0.5 : 1); if (this.P[k].length < c) return true; this.dropped++; return false; }

  /** Head, shoulders and top of a character, in world units. */
  geom(f) {
    const s = f.scale || this.world.SC, m = f.metrics || { headY: -300, headR: 40, topY: -360 };
    const hy = f.y + m.headY * s, hr = m.headR * s;
    return { x: f.x, hy, hr, top: f.y + m.topY * s, shY: hy + hr * 1.7, shW: hr * 1.25 };
  }
  /** Does a falling point at (x, y) land on someone's head or shoulders? Returns { f, y } where it lands. */
  hitChar(x, y) {
    for (const { f, g } of this._hits) {
      const dx = Math.abs(x - g.x);
      if (dx < g.hr * 0.9 && y > g.hy - g.hr && y < g.hy + g.hr) return { f, y: g.hy - g.hr * Math.sqrt(Math.max(0, 1 - (dx / g.hr) ** 2)) };
      if (dx < g.shW * 1.1 && dx >= g.hr * 0.9 && y > g.shY - 6 && y < g.shY + 14) return { f, y: g.shY - 4 };
    }
    return null;
  }
  /** Does a falling point land on a roof or in a treetop? */
  ceiling(x, y) {
    const geo = this.world.geo;
    for (const cv of geo.covers) if (x >= cv.x0 && x <= cv.x1 && y >= cv.y && y < cv.y + 40) return { y: cv.y, splash: true };
    for (const c of geo.colliders) {
      if (c.type === 'ellipse') {
        if (((x - c.cx) / c.rx) ** 2 + ((y - c.cy) / c.ry) ** 2 < 1 && y < c.cy + c.ry * 0.3) return { y, splash: Math.random() < 0.3, canopy: true };
      } else if (c.type === 'tri') {
        const dx = Math.abs(x - c.x);
        if (dx < c.half) {
          const ry = c.peak + (dx / c.half) * (c.eave - c.peak);
          if (y > ry && y < ry + 20) return { y: ry, splash: Math.random() < 0.5 };
        }
      }
    }
    return null;
  }
  /** Under a roof (or indoors)? */
  isCovered(x) {
    const w = this.world;
    if (w.place.kind === 'indoor') return true;
    for (const cv of w.geo.covers) if (x >= cv.x0 && x <= cv.x1) return true;
    return false;
  }
  underCanopy(f) { return this.world.geo.canopies.some((c) => Math.abs(f.x - c.cx) < c.rx * 0.85); }
  nearFire(f) { const w = this.world; return w.geo.lights.some((l) => Math.abs(f.x - l.x) < 190 * w.SC && Math.abs(f.y - (l.y + 30)) < 120); }

  update(dt, wind) {
    const w = this.world, T = w.T, W = w.W, H = w.H, GY = w.GY, R = w.R, P = this.P, geo = w.geo, cam = w.cam, terrain = w.terrain;
    const { env, G } = w.atmos, { S, outdoor } = w.atmos.look, puddles = w.baked.puddles;
    const figs = Object.values(w.figs);
    this._hits = figs.map((f) => ({ f, g: this.geom(f) }));
    const x0v = cam.x - 220,
      x1v = cam.x + W + 220,
      y0v = cam.y;
    const lite = w.look === 'lite' ? 0.5 : 1;
    const rainN = outdoor ? Math.min(Math.round(env.rain * W * 0.55), this.caps.drops * lite) : 0,
      snowN = outdoor ? Math.min(Math.round(env.snow * W * 0.32), this.caps.flakes * lite) : 0;
    const spawnD = () => ({ x: x0v + R() * (x1v - x0v), y: y0v - 20 - R() * 80, vy: 900 + R() * 400, len: 14 + R() * 10, dep: R() });
    while (P.drops.length < rainN) {
      const d = spawnD();
      d.y = y0v + R() * H;
      P.drops.push(d);
    }
    if (P.drops.length > rainN) P.drops.length = rainN;
    while (P.flakes.length < snowN)
      P.flakes.push({ x: x0v + R() * (x1v - x0v), y: y0v + R() * H, vy: 35 + R() * 45, r: 1.2 + R() * 2.4, p: R() * 6, dep: R() });
    if (P.flakes.length > snowN) P.flakes.length = snowN;
    const vx = wind * 420,
      mk = (x, y, n, kk) => {
        for (let i = 0; i < n; i++) P.splash.push({ x, y, vx: (R() - 0.5) * 140 * kk, vy: -(60 + R() * 120) * kk, l: 0.25 + R() * 0.15 });
      };
    for (const d of P.drops) {
      d.x += vx * dt;
      d.y += d.vy * dt;
      let hit = false;
      const cl = this.ceiling(d.x, d.y);
      if (cl) {
        hit = true;
        if (cl.splash) mk(d.x, cl.y, 2, 0.7);
      } else {
        const h = this.hitChar(d.x, d.y);
        if (h) {
          hit = true;
          mk(d.x, h.y, 3, 1);
          h.f.wet = Math.min(1, h.f.wet + 0.006);
        } else {
          const wy = terrain.waterY(d.x),
            gy = terrain.groundAt(d.x);
          if (wy != null && wy < gy && d.y >= wy + d.dep * 20) {
            hit = true;
            if (R() < 0.35) this._cap('ripples') && P.ripples.push({ x: d.x, y: wy + d.dep * 20, r: 1, l: 0.5 });
          } else if (d.y >= gy + d.dep * (H - GY) * 0.8) {
            hit = true;
            if (!this.isCovered(d.x)) {
              if (R() < 0.6) mk(d.x, d.y, 2, 0.8);
              const p = puddles.find((p) => Math.abs(d.x - p.x) < p.rx && Math.abs(d.y - p.y) < p.ry * 3);
              if (p && G.wet > 0.3 && R() < 0.25) this._cap('ripples') && P.ripples.push({ x: d.x, y: p.y, r: 1, l: 0.6 });
            }
          }
        }
      }
      if (hit || d.x > x1v + 200 || d.x < x0v - 200 || d.y > y0v + H + 300) {
        Object.assign(d, spawnD());
        d.x -= vx * 0.4;
      }
    }
    for (const f of P.flakes) {
      f.x += (wind * 110 + Math.sin(T * 1.4 + f.p) * 22) * dt;
      f.y += f.vy * dt;
      let dead = false;
      const cl = this.ceiling(f.x, f.y);
      if (cl) {
        dead = true;
        if (cl.canopy) G.canopySnow = Math.min(1, G.canopySnow + 0.0004);
      } else {
        const h = this.hitChar(f.x, f.y);
        if (h) {
          dead = true;
          if (!this.nearFire(h.f)) h.f.snow = Math.min(1, h.f.snow + 0.02);
        } else {
          const wy = terrain.waterY(f.x),
            gy = terrain.groundAt(f.x);
          if (f.y >= (wy != null && wy < gy ? wy : gy) + f.dep * 30) dead = true;
        }
      }
      if (dead || f.x > x1v + 120 || f.x < x0v - 120 || f.y > y0v + H + 200) {
        f.x = x0v + R() * (x1v - x0v) - wind * 60;
        f.y = y0v - 10 - R() * 40;
      }
    }
    if (outdoor)
      for (const c of geo.canopies)
        if (c.cx > x0v && c.cx < x1v && G.canopyWet > 0.05 && R() < G.canopyWet * dt * (env.rain > 0.05 ? 14 : 5)) {
          const a = R() * 2 - 1;
          this._cap('drips') && P.drips.push({ x: c.cx + a * c.rx * 0.85, y: c.cy + c.ry * Math.sqrt(1 - a * a) * 0.9, vy: 0 });
        }
    if (outdoor && env.rain > 0.05) for (const cv of geo.covers) if (R() < env.rain * dt * 8) this._cap('drips') && P.drips.push({ x: cv.x1 + 8 + R() * 20, y: cv.y + 20, vy: 0 });
    for (const f of figs) {
      const g2 = this.geom(f),
        warm = this.nearFire(f) ? G.fire : 0,
        inside = this.isCovered(f.x),
        alt = outdoor ? Math.max(0, GY - f.y) / 400 : 0;
      f.cold += (clamp(env.snow * (inside ? 0.5 : 1.1) + (1 - S.dayness) * 0.3 + alt * 0.35 - warm * 0.9 - env.heat, 0, 1) - f.cold) * dt * 0.5;
      f.heat += (clamp(env.heat * S.dayness * (inside || this.underCanopy(f) ? 0.4 : 1), 0, 1) - f.heat) * dt * 0.5;
      f.wet = clamp(f.wet - dt * (0.006 + warm * 0.05 + S.dayness * 0.01 * (1 - env.cloud) + env.heat * 0.05), 0, 1);
      if (warm > 0.3 && f.snow > 0) {
        f.snow = Math.max(0, f.snow - dt * 0.25);
        f.wet = Math.min(1, f.wet + dt * 0.05);
      } else if (env.snow < 0.1 || inside) f.snow = Math.max(0, f.snow - dt * (0.01 + S.dayness * 0.02 + env.rain * 0.1 + (inside ? 0.05 : 0)));
      if (f.wet > 0.25) {
        f.dripT -= dt;
        if (f.dripT <= 0) {
          f.dripT = 0.25 + R() * (1.2 - f.wet);
          const s = R() < 0.5 ? -1 : 1;
          this._cap('drips') && P.drips.push({ x: f.x + s * g2.shW * (0.8 + R() * 0.6), y: g2.shY + R() * g2.hr * 3, vy: 40 });
        }
      }
      if (f.cold > 0.35) {
        f.breathT -= dt;
        if (f.breathT <= 0) {
          f.breathT = 1.8 + R() * 0.8;
          for (let i = 0; i < 5; i++)
            this._cap('puffs') && P.puffs.push({
              x: f.x + f.facing * g2.hr * 0.7,
              y: g2.hy + g2.hr * 0.45,
              vx: f.facing * (14 + R() * 14) + (inside ? 0 : wind * 30),
              vy: -6 - R() * 8,
              r: 2 + R() * 2,
              l: 1.6,
              l0: 1.6,
              d: i * 0.06,
            });
        }
      }
      if (f.heat > 0.45) {
        f.sweatT -= dt;
        if (f.sweatT <= 0) {
          f.sweatT = 0.7 + R();
          this._cap('sweat') && P.sweat.push({ x: f.x + (R() - 0.5) * g2.hr, y: g2.hy - g2.hr * 0.2, vy: 20, l: 1.2 });
        }
      }
    }
    for (const d of P.drips) {
      d.vy += 1300 * dt;
      d.y += d.vy * dt;
      const h = this.hitChar(d.x, d.y);
      const gy = terrain.groundAt(d.x);
      if (h) {
        mk(d.x, h.y, 2, 0.8);
        h.f.wet = Math.min(1, h.f.wet + 0.01);
        d.dead = true;
      } else if (d.y > gy + 12) {
        mk(d.x, gy + 12, 2, 0.6);
        d.dead = true;
      }
    }
    keep(P.drips, (d) => !d.dead);
    for (const s of P.splash) {
      s.vy += 900 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.l -= dt;
    }
    keep(P.splash, (s) => s.l > 0);
    if (P.splash.length > 900) P.splash.splice(0, P.splash.length - 900);
    for (const r of P.ripples) {
      r.r += dt * 40;
      r.l -= dt;
    }
    keep(P.ripples, (r) => r.l > 0);
    for (const p of P.puffs) {
      if (p.d > 0) {
        p.d -= dt;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += dt * 9;
      p.l -= dt;
    }
    keep(P.puffs, (p) => p.l > 0);
    for (const s of P.sweat) {
      s.vy += 500 * dt;
      s.y += s.vy * dt;
      s.l -= dt;
    }
    keep(P.sweat, (s) => s.l > 0);
    for (const fl of geo.flames)
      if (fl.fire && fl.x > x0v && fl.x < x1v) {
        if (R() < dt * 12 * G.fire * (1 - env.rain * 0.6))
          this._cap('sparks') && P.sparks.push({ x: fl.x + (R() - 0.5) * 20, y: fl.y - 10, vx: (R() - 0.5) * 30 + wind * 40, vy: -60 - R() * 80, l: 1 + R() });
        if (R() < dt * (env.rain * 6 + env.snow * 2 + (1 - G.fire) * 2)) this._cap('smoke') && P.smoke.push({ x: fl.x + (R() - 0.5) * 16, y: fl.y - 20, r: 8, l: 3, l0: 3 });
      }
    for (const s of P.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.l -= dt;
    }
    keep(P.sparks, (s) => s.l > 0);
    for (const s of P.smoke) {
      s.x += (wind * 50 + 8) * dt;
      s.y -= 22 * dt;
      s.r += dt * 12;
      s.l -= dt;
    }
    keep(P.smoke, (s) => s.l > 0);
  }
}
