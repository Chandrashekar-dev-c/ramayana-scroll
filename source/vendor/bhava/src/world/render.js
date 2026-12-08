// Bhava World: drawing a frame. Moves the baked layers with the camera (parallax), tints the sky,
// and draws weather, light and glow on top. Reads the world's state; changes nothing in it.
import { clamp, smooth, mix, rgba, darken, divCol, h2r, archPath, archPathTo } from './paint.js';
import { cloudSprites } from './bake.js';
import { drawRealm, drawRealmSky } from './realms.js';

export class Renderer {
  constructor(world, layers) {
    this.world = world;
    this.layers = layers;
    this.cx = layers.cx;
    const R = world.R, W = world.W, GY = world.GY, H = world.H;
    // sky decorations, placed once (in this order: the random sequence is part of the look)
    this.stars = Array.from({ length: Math.round(W / 6) }, () => ({ x: R() * W, y: R() * (GY - 260), s: 0.6 + R() * 1.6, p: R() * 6 }));
    this.cloudsP = Array.from({ length: 11 }, (_, i) => ({ x: R() * W * 1.4 - W * 0.2, y: 20 + R() * (GY - 340), sp: 0.6 + R() * 0.8, k: i % 6, s: 0.8 + R() * 0.6 }));
    this.farRain = Array.from({ length: 160 }, () => ({ x: R() * W, y: R() * H, l: 10 + R() * 14 }));
  }

  /** (Re)paint the cloud sprites at the current resolution. */
  bakeClouds() { this.clouds = cloudSprites(this.world.K); }

  render() {
    const look = this.world.atmos.look;
    if (!look) return;
    const { S, top, bot, amb, ambIn, wind, outdoor } = look;
    this._drawSky(S, top, bot, amb, wind);
    this._drawFront();
    this._drawFx(S, wind, outdoor);
    this._drawLight(S, amb, ambIn);
    this._drawGlow(S, wind, outdoor);
    if (this.world.place.realm || this.world.place.life) drawRealm(this, look);
  }

  _begin(g, p = 1) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    this._world(g, p);
  }
  _world(g, p = 1) {
    const world = this.world;
    const K = world.K;
    g.setTransform(K, 0, 0, K, -world.cam.x * p * K, -world.cam.y * p * K);
  }
  _screen(g) {
    const world = this.world;
    const K = world.K;
    g.setTransform(K, 0, 0, K, 0, 0);
  }
  _skyClip(g) {
    const world = this.world;
    const geo = world.geo;
    if (world.place.kind !== 'indoor' && !geo.walls.length) return false;
    this._world(g);
    g.save();
    g.beginPath();
    for (const [a, b] of world.baked.openX) {
      g.rect(a, -600, b - a, world.H + 1200);
    }
    for (const o of geo.openings) {
      g.moveTo(o.x + o.w / 2, o.bottom);
      archPathTo(g, o);
    }
    if (world.place.kind !== 'indoor') {
      for (const w of geo.walls) {
        if (!w.ceiling) g.rect(w.x0, -600, w.x1 - w.x0, w.top + 600);
        if (w.x0 > 0) g.rect(0, -600, w.x0, world.H + 1200);
        if (w.x1 < world.WW) g.rect(w.x1, -600, world.WW - w.x1, world.H + 1200);
      }
    }
    g.clip();
    this._screen(g);
    return true;
  }
  _water(g) {
    const world = this.world;
    const w = world.place.water;
    if (!w) return;
    const x0 = Math.max(world.X(w.x0 ?? 0), world.cam.x - 20),
      x1 = Math.min(world.X(w.x1 ?? 1), world.cam.x + world.W + 20);
    if (x1 <= x0) return;
    const wy = world.GY - (w.level ?? 0),
      T = world.T,
      col = w.color ?? world.baked.P.water,
      wave = (x) => wy + Math.sin(x * 0.03 + T * 2) * 2 + Math.sin(x * 0.011 - T * 1.3) * 1.6;
    const runs = [];
    let cur = null;
    for (let x = x0; x <= x1; x += 6) {
      const under = world.terrain.groundAt(x) > wy - 1;
      if (under) {
        if (!cur) {
          cur = [];
          runs.push(cur);
        }
        cur.push(x);
      } else cur = null;
    }
    for (const r of runs) {
      const a = r[0],
        b = r[r.length - 1];
      const gr = g.createLinearGradient(0, wy, 0, wy + 160);
      gr.addColorStop(0, rgba(mix(col, '#ffffff', 0.25), 0.88));
      gr.addColorStop(1, rgba(darken(col, 0.75), 0.95));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(a, wave(a));
      for (const x of r) g.lineTo(x, wave(x));
      for (let i = r.length - 1; i >= 0; i--) g.lineTo(r[i], Math.max(world.terrain.groundAt(r[i]), wave(r[i])) + 2);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)';
      g.lineWidth = 1.4;
      g.beginPath();
      for (const x of r) x === a ? g.moveTo(x, wave(x)) : g.lineTo(x, wave(x));
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.25)';
      g.lineWidth = 1;
      for (let k = 0; k < (b - a) / 40; k++) {
        const x = a + ((k * 53 + T * 12) % (b - a)),
          y = wy + 8 + ((k * 29) % 60);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 14 + (k % 3) * 8, y);
        g.stroke();
      }
      for (const sx of [a, b]) {
        if (sx <= world.X(w.x0 ?? 0) + 6 || sx >= world.X(w.x1 ?? 1) - 6) continue;
        const ph = Math.sin(T * 1.6 + sx);
        g.fillStyle = 'rgba(255,255,255,.75)';
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.ellipse(sx + (sx === a ? 1 : -1) * (k * 7 + ph * 6), wave(sx) + 1 + k * 0.5, 7 - k, 2, 0, 0, 7);
          g.fill();
        }
      }
    }
  }
  _drawSky(S, top, bot, amb, wind) {
    const world = this.world;
    const g = this.cx.sky,
      W = world.W,
      H = world.H,
      GY = world.GY,
      env = world.atmos.env,
      A = world.baked.A,
      T = world.T,
      cam = world.cam;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    this._screen(g);
    const gr = g.createLinearGradient(0, 0, 0, GY - 80);
    gr.addColorStop(0, divCol(top, amb));
    gr.addColorStop(1, divCol(bot, amb));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    if (world.place.realm) drawRealmSky(this, g, world.atmos.look);
    if (S.sunAlt > -0.05 && (world.place.sky?.sun ?? 1) !== 0) {
      const a = clamp(1 - env.cloud * 0.85, 0, 1) * smooth(-0.05, 0.08, S.sunAlt),
        low = 1 - smooth(0, 0.35, S.sunAlt),
        col = mix('#fff4c8', '#ff9a50', low);
      g.globalAlpha = a;
      g.fillStyle = divCol(col, amb);
      g.beginPath();
      g.arc(S.sx, S.sy, (world.place.sky && world.place.sky.sun) || 24, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
    if (S.moonAlt > 0 && world.place.sky?.moon !== 0) {
      g.globalAlpha = (1 - env.cloud * 0.9) * (1 - S.dayness);
      g.fillStyle = divCol('#e8e6da', amb);
      g.beginPath();
      g.arc(S.mx, S.my, 20, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
    const dark = clamp(env.rain * 0.7 + env.storm * 0.6, 0, 1),
      cm = (world.place.sky && world.place.sky.clouds) ?? 1;
    for (let i = 0; i < this.cloudsP.length; i++) {
      const c = this.cloudsP[i],
        a = clamp(env.cloud * cm * this.cloudsP.length - i, 0, 1);
      if (a <= 0) continue;
      const sp = this.clouds[c.k],
        cw = sp.w * c.s,
        ch = sp.h * c.s,
        x = ((((c.x - cam.x * 0.04 + T * (4 + world.atmos.windBase * 30 + env.storm * 40) * c.sp) % (W + cw * 2)) + W + cw * 2) % (W + cw * 2)) - cw;
      g.globalAlpha = a * (1 - dark);
      g.drawImage(sp.light.c, x, c.y - cam.y * 0.05, cw, ch);
      if (dark > 0) {
        g.globalAlpha = a * dark;
        g.drawImage(sp.dark.c, x, c.y - cam.y * 0.05, cw, ch);
      }
    }
    g.globalAlpha = 1;
    for (const b of A.bgs) {
      this._world(g, b.p);
      const K = world.K;
      g.setTransform(K, 0, 0, K, -cam.x * b.p * K, -cam.y * b.vy * K);
      this._blit(g, b, cam.x * b.p, cam.x * b.p + W);
    }
    this._screen(g);
    if (world.geo.walls.length && (env.rain > 0.05 || env.snow > 0.05)) {
      const vx = (world.atmos.windBase + env.storm * 0.7) * 420;
      if (env.rain > 0.05) {
        g.strokeStyle = `rgba(205,215,232,${0.5 * env.rain})`;
        g.lineWidth = 1;
        g.beginPath();
        for (const d of this.farRain) {
          const y = (d.y + T * 1000) % H,
            x = (d.x + vx * T * 0.4) % W;
          g.moveTo(x, y);
          g.lineTo(x - vx * 0.015, y - d.l);
        }
        g.stroke();
      }
      if (env.snow > 0.05) {
        g.fillStyle = `rgba(255,255,255,${0.9 * env.snow})`;
        g.beginPath();
        for (const d of this.farRain) {
          const y = (d.y + T * 50) % H,
            x = (d.x + Math.sin(T + d.l) * 10 + W) % W;
          g.moveTo(x + 2, y);
          g.arc(x, y, 2, 0, 7);
        }
        g.fill();
      }
    }
    this._world(g);
    this._blit(g, A.ter, cam.x, cam.x + W);
    this._water(g);
    this._blit(g, A.back, cam.x, cam.x + W);
    const sway = wind * 0.035 + Math.sin(T * 1.3) * 0.012 * (0.3 + wind) + Math.sin(T * 3.1) * 0.005 * wind;
    for (const s of A.sway) {
      if (s.x + s.w < cam.x - 50 || s.x - s.w > cam.x + W + 50) continue;
      g.save();
      g.translate(s.x, s.y);
      g.transform(1, 0, -sway * s.k, 1, 0, 0);
      g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
      g.restore();
    }
  }
  _drawFront() {
    const world = this.world, cam = world.cam, A = world.baked.A;
    // the front layer only changes when the camera moves or the place is rebaked
    if (this._frontKey && this._frontKey.A === A && this._frontKey.x === cam.x && this._frontKey.y === cam.y && this._frontKey.K === world.K) return;
    this._frontKey = { A, x: cam.x, y: cam.y, K: world.K };
    const g = this.cx.front;
    this._begin(g);
    this._blit(g, A.front, cam.x, cam.x + world.W);
  }
  /**
   * Draw the part of a baked layer between x0 and x1 (its own units) onto g, with the transform g has.
   * Same mapping as drawing the whole layer at (0, 0, L.w, L.h). When two tiles meet on screen, each is
   * clipped at a whole device pixel and carries a few pixels of overlap, so every pixel is sampled
   * exactly as it would be from the whole layer: no seams.
   */
  _blit(g, L, x0, x1) {
    const kx = L.kx, pad = 4;
    const v0 = (x0 - pad) * kx, v1 = (x1 + pad) * kx;
    const vis = L.tiles.filter((t) => t.core1 > v0 && t.core0 < v1);
    if (!vis.length) return;
    // draw each tile in the layer's own pixel space (CTM x scale(w / pixels)), so the mapping is the one the
    // whole layer would get: same sampling, including the exact-copy case when it lands on whole pixels
    const m = g.getTransform(), c0 = L.c0 || (L.c0 = { w: L.tiles.reduce((a, t) => Math.max(a, t.px0 + t.c.width), 0), h: L.tiles[0].c.height });
    const sx = L.w / c0.w, sy = L.h / c0.h;
    if (vis.length === 1) { g.scale(sx, sy); g.drawImage(vis[0].c, vis[0].px0, 0); g.setTransform(m); return; }
    for (let i = 0; i < vis.length; i++) {
      const t = vis[i];
      const d0 = i === 0 ? -1e6 : Math.round(m.a * (t.core0 / kx) + m.e), d1 = i === vis.length - 1 ? 1e6 : Math.round(m.a * (t.core1 / kx) + m.e);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.beginPath();
      g.rect(d0, -1e6, d1 - d0, 2e6);
      g.clip();
      g.setTransform(m);
      g.scale(sx, sy);
      g.drawImage(t.c, t.px0, 0);
      g.restore();
    }
  }
  _drawFx(S, wind, outdoor) {
    const world = this.world;
    const g = this.cx.fx,
      W = world.W,
      H = world.H,
      GY = world.GY,
      G = world.atmos.G,
      env = world.atmos.env,
      P = world.fx.P,
      geo = world.geo,
      cam = world.cam;
    this._begin(g);
    const vx0 = cam.x - 20,
      vx1 = cam.x + W + 20,
      curve = (fn) => {
        for (let x = vx0; x <= vx1; x += 16) fn(x, world.terrain.groundAt(x));
      };
    if (outdoor && S.sunAlt > 0.03 && env.cloud < 0.9) {
      const len = clamp(0.35 / Math.max(S.sunAlt, 0.12), 0.3, 2.6),
        a = 0.2 * (1 - env.cloud) * smooth(0.03, 0.2, S.sunAlt),
        sxw = cam.x + S.sx;
      for (const f of world.figList) {
        if (world.fx.isCovered(f.x)) continue;
        const dir = Math.sign(f.x - sxw) || 1,
          gg = world.fx.geom(f),
          h = f.y - gg.top;
        g.save();
        g.translate(f.x, f.y);
        g.transform(1, 0, dir * len * 0.9, 0.18, 0, 0);
        g.fillStyle = `rgba(40,28,20,${a})`;
        g.beginPath();
        g.ellipse(0, -h / 2, gg.hr * 1.1, h / 2, 0, 0, 7);
        g.fill();
        g.restore();
      }
      if (world.stage.animals) for (const an of world.stage.animals) {
        const gy = world.terrain.groundAt(an.x), sp = an.spec;
        if (an.y < gy - 20 || world.fx.isCovered(an.x)) continue; // flying birds cast none here
        const dir = Math.sign(an.x - sxw) || 1, sc = an.scale,
          h = (sp.kind === 'bird' ? sp.body[1] + (sp.leg ? sp.leg[0] : 10) : sp.leg[0] + sp.leg[1] + sp.body[1]) * sc, hw = sp.body[0] * 0.55 * sc;
        g.save(); g.translate(an.x, gy); g.transform(1, 0, dir * len * 0.9, 0.18, 0, 0);
        g.fillStyle = `rgba(40,28,20,${a})`; g.beginPath(); g.ellipse(0, -h / 2, hw, h / 2, 0, 0, 7); g.fill(); g.restore();
      }
      for (const c of geo.canopies) {
        if (c.cx < vx0 - 300 || c.cx > vx1 + 300) continue;
        const dir = Math.sign(c.cx - sxw) || 1,
          gy = world.terrain.groundAt(c.cx);
        g.fillStyle = `rgba(40,28,20,${a * 0.9})`;
        g.beginPath();
        g.ellipse(c.cx + dir * (gy - c.cy) * 0.4 * len, gy + 8, c.rx * 1.05, 16, 0, 0, 7);
        g.fill();
      }
    }
    for (const l of geo.lights) {
      if (S.dayness > 0.7 && l.kind === 'fire') continue;
      const a = (l.kind === 'lamp' ? 0.16 : 0.22) * (1 - S.dayness * (l.kind === 'lamp' ? 0.6 : 1)) * (l.kind === 'fire' ? G.fire : 1);
      for (const f of world.figList) {
        if (Math.abs(f.x - l.x) > 320) continue;
        const dir = Math.sign(f.x - l.x) || 1,
          gg = world.fx.geom(f),
          h = f.y - gg.top;
        g.save();
        g.translate(f.x, f.y);
        g.transform(1, 0, dir * 0.8, 0.16, 0, 0);
        g.fillStyle = `rgba(20,12,8,${a})`;
        g.beginPath();
        g.ellipse(0, -h / 2, gg.hr, h / 2, 0, 0, 7);
        g.fill();
        g.restore();
      }
    }
    const clipOpen = () => {
      g.save();
      g.beginPath();
      for (const [a, b] of world.baked.openX) g.rect(a, -800, b - a, H + 1600);
      g.clip();
    };
    const band = (fill, lift = 0) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(vx0, H + 600);
      curve((x, y) => {
        const wy = world.terrain.waterY(x);
        g.lineTo(x, wy != null && wy < y ? H + 600 : y - 2 - lift(x));
      });
      g.lineTo(vx1, H + 600);
      g.closePath();
      g.fill();
    };
    if (outdoor && G.wet > 0.02) {
      clipOpen();
      band(`rgba(40,48,70,${G.wet * 0.22})`, () => 0);
      const pa = clamp((G.wet - 0.25) * 1.6, 0, 1);
      for (const p of world.baked.puddles) {
        if (pa <= 0) break;
        if (p.x < vx0 - 60 || p.x > vx1 + 60) continue;
        g.globalAlpha = pa;
        g.fillStyle = '#7d8ea6';
        g.beginPath();
        g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.beginPath();
        g.ellipse(p.x - p.rx * 0.2, p.y - 1, p.rx * 0.5, p.ry * 0.3, 0, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      g.restore();
    }
    g.strokeStyle = 'rgba(230,240,255,.6)';
    g.lineWidth = 1;
    for (const r of P.ripples) {
      g.globalAlpha = r.l / 0.6;
      g.beginPath();
      g.ellipse(r.x, r.y, r.r, r.r * 0.25, 0, 0, 7);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (outdoor && G.snowCover > 0.01) {
      const a = G.snowCover;
      clipOpen();
      band(`rgba(250,251,253,${a * 0.92})`, (x) => 4 + a * 6 + Math.sin(x * 0.05) * a * 3);
      g.restore();
      g.fillStyle = `rgba(252,252,255,${a})`;
      for (const c of geo.colliders)
        if (c.type === 'tri') {
          const th = 4 + a * 8;
          g.beginPath();
          g.moveTo(c.x - c.half, c.eave);
          g.lineTo(c.x, c.peak);
          g.lineTo(c.x + c.half, c.eave);
          g.lineTo(c.x + c.half, c.eave - th * 0.6);
          g.lineTo(c.x, c.peak - th);
          g.lineTo(c.x - c.half, c.eave - th * 0.6);
          g.fill();
        }
      for (const cv of geo.covers) {
        g.beginPath();
        g.moveTo(cv.x0 - 20, cv.y - 150);
        g.lineTo(cv.x1 + 30, cv.y - 76);
        g.lineTo(cv.x1 + 30, cv.y - 76 - 4 - a * 8);
        g.lineTo(cv.x0 - 20, cv.y - 154 - a * 10);
        g.fill();
      }
    }
    if (G.canopySnow > 0.02)
      for (const c of geo.canopies) {
        if (c.cx < vx0 - 300 || c.cx > vx1 + 300) continue;
        const a = G.canopySnow;
        g.fillStyle = `rgba(252,252,255,${clamp(a * 1.2, 0, 1)})`;
        for (let kk = 0; kk < 9; kk++) {
          const ang = Math.PI * (1.1 + kk * 0.1);
          g.beginPath();
          g.ellipse(c.cx + Math.cos(ang) * c.rx * 0.8, c.cy + Math.sin(ang) * c.ry * 0.85, c.rx * 0.15, 4 + a * 9, Math.cos(ang) * 0.3, 0, 7);
          g.fill();
        }
      }
    for (const f of world.figList) {
      const gg = world.fx.geom(f);
      if (f.snow > 0.03) {
        const s = f.snow;
        g.fillStyle = 'rgba(252,252,255,.97)';
        g.strokeStyle = 'rgba(42,29,23,.35)';
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(f.x, gg.hy - gg.hr * 0.92, gg.hr * (0.55 + s * 0.35), 2 + s * gg.hr * 0.25, 0, Math.PI, 0);
        g.fill();
        g.stroke();
        for (const sd of [-1, 1]) {
          g.beginPath();
          g.ellipse(f.x + sd * gg.shW * 0.85, gg.shY - 2, gg.hr * 0.45 * (0.5 + s), 1.5 + s * 5, 0, Math.PI, 0);
          g.fill();
        }
      }
      if (f.wet > 0.2) {
        g.fillStyle = `rgba(200,220,240,${f.wet * 0.7})`;
        for (let kk = 0; kk < 3; kk++) {
          g.beginPath();
          g.ellipse(f.x + (kk - 1) * gg.hr * 0.6, gg.hy + gg.hr * 1.05 + (kk % 2) * 3, 1.4, 2.6, 0, 0, 7);
          g.fill();
        }
      }
    }
    for (const fr of geo.fires) {
      if (fr.x < vx0 - 60 || fr.x > vx1 + 60) continue;
      g.save();
      g.translate(fr.x, fr.y);
      g.fillStyle = '#6a6560';
      for (let kk = -3; kk <= 3; kk++) {
        g.beginPath();
        g.ellipse(kk * 11, -3, 6, 4, 0, 0, 7);
        g.fill();
      }
      g.lineCap = 'round';
      g.strokeStyle = '#2a1d17';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(-22, -4);
      g.lineTo(20, -14);
      g.moveTo(-20, -14);
      g.lineTo(22, -4);
      g.stroke();
      g.strokeStyle = '#7a4a2a';
      g.lineWidth = 6;
      g.stroke();
      g.restore();
    }
    for (const s of P.smoke) {
      g.fillStyle = `rgba(120,120,125,${(0.25 * s.l) / s.l0})`;
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, 7);
      g.fill();
    }
    for (const p of P.puffs) {
      if (p.d > 0) continue;
      g.fillStyle = `rgba(240,244,250,${(0.4 * p.l) / p.l0})`;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(150,200,240,.9)';
    for (const s of P.sweat) {
      g.beginPath();
      g.ellipse(s.x, s.y, 1.6, 2.6, 0, 0, 7);
      g.fill();
    }
    if (P.drops.length) {
      const vx = wind * 420;
      g.strokeStyle = 'rgba(205,215,232,.55)';
      g.lineWidth = 1.2;
      g.beginPath();
      for (const d of P.drops) {
        const kk = d.len / d.vy;
        g.moveTo(d.x, d.y);
        g.lineTo(d.x - vx * kk, d.y - d.len);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(210,225,245,.85)';
    for (const d of P.drips) {
      g.beginPath();
      g.ellipse(d.x, d.y, 1.4, 3, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(225,235,250,.8)';
    for (const s of P.splash) g.fillRect(s.x - 1, s.y - 1, 2, 2);
    if (P.flakes.length) {
      g.fillStyle = 'rgba(255,255,255,.95)';
      g.beginPath();
      for (const f of P.flakes) {
        g.moveTo(f.x + f.r, f.y);
        g.arc(f.x, f.y, f.r, 0, 7);
      }
      g.fill();
    }
    this._screen(g);
    if (outdoor && env.fog > 0.02) {
      for (let kk = 0; kk < 3; kk++) {
        const y = GY - 60 - kk * 90;
        const gr = g.createLinearGradient(0, y - 90, 0, y + 60);
        gr.addColorStop(0, 'rgba(235,238,240,0)');
        gr.addColorStop(0.5, `rgba(235,238,240,${env.fog * (0.55 - kk * 0.1)})`);
        gr.addColorStop(1, 'rgba(235,238,240,0)');
        g.fillStyle = gr;
        g.fillRect(-10, y - 90, W + 20, 150);
      }
    }
    if (outdoor && env.heat > 0.05 && S.dayness > 0.5) {
      const a = env.heat * S.dayness;
      g.fillStyle = `rgba(255,240,200,${a * 0.1})`;
      g.fillRect(0, 0, W, H);
    }
  }
  _drawLight(S, amb, ambIn) {
    const world = this.world;
    const g = this.cx.light,
      geo = world.geo,
      H = world.H,
      GY = world.GY,
      G = world.atmos.G,
      env = world.atmos.env,
      T = world.T;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = world.place.kind === 'indoor' ? ambIn : amb;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    this._world(g);
    if (world.place.kind === 'indoor') {
      g.fillStyle = amb;
      for (const o of geo.openings) {
        archPath(g, o.x, o.top, o.w, o.bottom);
        g.fill();
      }
    } else {
      const mid = mix(amb, ambIn, 0.55);
      for (const z of geo.zones) {
        g.fillStyle = mid;
        g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0);
      }
      for (const w of geo.walls) {
        g.fillStyle = mix(amb, ambIn, 0.35);
        g.fillRect(w.x0, w.top, w.x1 - w.x0, H + 400 - w.top);
        g.fillStyle = amb;
        for (const o of geo.openings) {
          archPath(g, o.x, o.top, o.w, o.bottom);
          g.fill();
        }
      }
    }
    g.globalCompositeOperation = 'lighter';
    const sun = S.dayness * (1 - env.cloud * 0.85);
    if (sun > 0.05 && geo.walls.length)
      for (const o of geo.openings) {
        if (!o.shaft) continue;
        const dx = (S.sx + world.cam.x < o.x ? 1 : -1) * (0.3 + (1 - S.sunAlt) * 0.9),
          len = GY + 40 - o.bottom;
        const gr = g.createLinearGradient(0, o.top, 0, GY + 40);
        gr.addColorStop(0, `rgba(255,236,190,${0.32 * sun})`);
        gr.addColorStop(1, `rgba(255,236,190,${0.08 * sun})`);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(o.x - o.w / 2, o.top + o.w / 2);
        g.lineTo(o.x + o.w / 2, o.top + o.w / 2);
        g.lineTo(o.x + o.w / 2 + dx * len, GY + 40);
        g.lineTo(o.x - o.w / 2 + dx * len, GY + 40);
        g.closePath();
        g.fill();
      }
    for (const l of geo.lights) {
      const fl = 1 + 0.08 * Math.sin(T * 11 + l.x) + 0.05 * Math.sin(T * 23 + l.x),
        kk = l.kind === 'fire' ? G.fire : 1,
        fa = kk * (l.kind === 'lamp' ? 0.55 + 0.45 * (1 - S.dayness) : 0.15 + 0.85 * (1 - S.dayness)),
        r = l.r * fl * (0.6 + 0.4 * kk),
        c = h2r(l.color || '#ffaa5a');
      const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
      gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.85 * fa})`);
      gr.addColorStop(0.45, `rgba(${(c[0] * 0.9) | 0},${(c[1] * 0.7) | 0},${(c[2] * 0.66) | 0},${0.35 * fa})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(l.x - r, l.y - r, r * 2, r * 2);
    }
    if (S.dayness < 0.5)
      for (const w of geo.windowsLit) {
        const a = (0.5 - S.dayness) * 1.4,
          gr2 = g.createRadialGradient(w.x, w.y, 0, w.x, w.y, 90);
        gr2.addColorStop(0, `rgba(255,200,120,${0.5 * a})`);
        gr2.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr2;
        g.fillRect(w.x - 90, w.y - 90, 180, 180);
      }
    g.globalCompositeOperation = 'source-over';
  }
  _drawGlow(S, wind, outdoor) {
    const world = this.world;
    const g = this.cx.glow,
      geo = world.geo,
      W = world.W,
      H = world.H,
      G = world.atmos.G,
      env = world.atmos.env,
      T = world.T,
      P = world.fx.P;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    this._screen(g);
    const clipped = this._skyClip(g),
      clear = 1 - env.cloud * 0.92;
    const skyOpt = world.place.sky || {};
    if ((1 - S.dayness) * clear > 0.02 && skyOpt.stars !== 0) {
      g.fillStyle = '#fffbe8';
      for (const s of this.stars) {
        g.globalAlpha = (1 - S.dayness) * clear * (0.5 + 0.5 * Math.sin(T * 2 + s.p));
        g.fillRect(s.x, s.y, s.s, s.s);
      }
      g.globalAlpha = 1;
    }
    if (S.moonAlt > 0.05 && skyOpt.moon !== 0) {
      const a = clear * (1 - S.dayness) * smooth(0.05, 0.3, S.moonAlt);
      const gr = g.createRadialGradient(S.mx, S.my, 0, S.mx, S.my, 90);
      gr.addColorStop(0, `rgba(220,225,255,${0.35 * a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(S.mx - 90, S.my - 90, 180, 180);
      g.globalAlpha = a * 0.8;
      g.fillStyle = '#eeeadc';
      g.beginPath();
      g.arc(S.mx, S.my, 20, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
    if (S.sunAlt > 0.02 && skyOpt.sun !== 0) {
      const a = clamp(1 - env.cloud * 0.85, 0, 1) * smooth(0.02, 0.2, S.sunAlt),
        low = 1 - smooth(0, 0.35, S.sunAlt),
        col = mix('#fff4c8', '#ff9a50', low),
        R2 = 110 + env.heat * 140;
      const gr = g.createRadialGradient(S.sx, S.sy, 0, S.sx, S.sy, R2);
      gr.addColorStop(0, rgba(col, 0.8 * a));
      gr.addColorStop(0.25, rgba(col, 0.3 * a));
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(S.sx - R2, S.sy - R2, R2 * 2, R2 * 2);
    }
    if (G.bolt && G.boltT > 0) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.shadowColor = '#bcd0ff';
      g.shadowBlur = 18;
      g.beginPath();
      G.bolt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.shadowBlur = 0;
    }
    if (clipped) g.restore();
    this._world(g);
    const fl = T * 9,
      cx0 = world.cam.x - 120,
      cx1 = world.cam.x + W + 120;
    for (const f of geo.flames) {
      if (f.x < cx0 || f.x > cx1) continue;
      const s = f.s,
        kk = f.fire ? G.fire : 1;
      const flame = (w, h, c, ph) => {
        const tip = Math.sin(fl + ph + f.x) * 6 * s + (outdoor && f.fire ? wind * 22 : 0),
          hh = h * s * (1 + 0.15 * Math.sin(fl * 1.3 + ph + f.x)) * kk;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(f.x - w * s, f.y);
        g.quadraticCurveTo(f.x - w * s * 0.9, f.y - hh * 0.55, f.x + tip, f.y - hh);
        g.quadraticCurveTo(f.x + w * s * 0.9, f.y - hh * 0.5, f.x + w * s, f.y);
        g.fill();
      };
      const gr = g.createRadialGradient(f.x, f.y - 20 * s, 0, f.x, f.y - 20 * s, 90 * s);
      gr.addColorStop(0, `rgba(255,160,70,${0.5 * kk})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(f.x - 90 * s, f.y - 110 * s, 180 * s, 180 * s);
      flame(20, 58, '#d8502a', 0);
      flame(14, 42, '#f2902e', 1.3);
      flame(8, 26, '#ffe07a', 2.1);
    }
    g.fillStyle = '#ffb860';
    for (const s of P.sparks) {
      g.globalAlpha = clamp(s.l, 0, 1);
      g.fillRect(s.x, s.y, 2, 2);
    }
    g.globalAlpha = 1;
    if (S.dayness < 0.5)
      for (const w of geo.windowsLit) {
        g.globalAlpha = (0.5 - S.dayness) * 2;
        g.fillStyle = '#ffcf7a';
        g.fillRect(w.x - w.w / 2, w.y - w.w / 2, w.w, w.w);
      }
    g.globalAlpha = 1;
    const ff = outdoor ? (1 - S.dayness) * (1 - env.rain) * (1 - env.snow) * (1 - env.storm) : 0;
    if (ff > 0.05) {
      for (const p of world.baked.fireflies) {
        if (p.x < cx0 || p.x > cx1) continue;
        const x = p.x + Math.sin(T * 0.5 + p.v) * 40,
          y = p.y + Math.cos(T * 0.7 + p.v) * 20,
          b = Math.max(0, Math.sin(T * 2 + p.v * 3));
        g.globalAlpha = ff * b;
        const gr2 = g.createRadialGradient(x, y, 0, x, y, 10);
        gr2.addColorStop(0, 'rgba(220,255,140,.9)');
        gr2.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr2;
        g.fillRect(x - 10, y - 10, 20, 20);
      }
      g.globalAlpha = 1;
    }
    this._screen(g);
    if (G.flash > 0) {
      g.fillStyle = `rgba(220,230,255,${clamp(G.flash, 0, 1) * (outdoor ? 0.35 : 0.18)})`;
      g.fillRect(0, 0, W, H);
    }
  }
}
