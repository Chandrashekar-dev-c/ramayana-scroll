// Bhava World: baking. A place is painted once, slowly and beautifully, into a few cached canvases:
// parallax backgrounds, the terrain, a back layer (behind the cast), a front layer (in front of the
// cast) and one sprite per swaying tree. Per frame the renderer only moves and lights these.
import { PALETTES, PIECES } from './registry.js';
import { openingGeom } from './pieces.js';
import { BACKDROPS } from './realms.js';
import { mulberry, gauss, pick, vnoise, mix, darken, blob, wash, line } from './paint.js';

/** A blank canvas: a page canvas, or an OffscreenCanvas when baking on a background thread. */
export function newCanvas(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
/** A canvas of w x h world units at k pixels per unit. Drawing on g is in world units. */
export function makeCanvas(w, h, k) {
  const c = newCanvas(Math.max(2, Math.ceil(w * k)), Math.max(2, Math.ceil(h * k)));
  const g = c.getContext('2d');
  g.scale(k, k);
  return { c, g, w, h };
}

/**
 * Cut a wide baked layer into tiles TILE pixels wide (plus a few pixels of overlap), so a frame only
 * touches the tiles on screen. Browsers flush (and on phones, re-upload) every image a frame draws
 * from in full: one five-screen-wide canvas per layer is what made long places slow.
 * Tiles are exact pixel copies, and render.js draws them so the result matches drawing the whole layer.
 */
export const TILE = 1024, TILE_PAD = 4;
export function tile(L, keep) { const g = tileSteps(L, keep); let r; do r = g.next(); while (!r.done); return r.value; }
function* tileSteps(L, keep) {
  const c = L.c, cw = c.width, ch = c.height;
  L.kx = cw / L.w;
  L.tiles = [];
  if (cw <= TILE * 1.25) { L.tiles.push({ c, px0: 0, core0: 0, core1: cw }); return L; }
  for (let core0 = 0; core0 < cw; core0 += TILE) {
    const core1 = Math.min(cw, core0 + TILE), px0 = Math.max(0, core0 - TILE_PAD), px1 = Math.min(cw, core1 + TILE_PAD);
    const t = newCanvas(px1 - px0, ch);
    t.getContext('2d').drawImage(c, px0, 0, px1 - px0, ch, 0, 0, px1 - px0, ch);
    L.tiles.push({ c: t, px0, core0, core1 });
    yield 'tile';
  }
  if (!keep) { c.width = c.height = 1; L.c = null; } // free the big canvas
  return L;
}

/**
 * Paint world.place. Reads w.W, w.H, w.GY, w.WW, w.K (pixels per unit), w.X, w.R, w.terrain.
 * Returns { P palette, geo (what the pieces registered), A (the baked canvases), openX (x ranges open to the sky),
 *           puddles, fireflies, bk (bake resolution) }.
 */
export function bakePlace(w) {
  const g = bakePlaceSteps(w);
  let r;
  do r = g.next(); while (!r.done);
  return r.value;
}

/**
 * The same bake, in small steps: each next() paints a little (a background layer, the terrain, one
 * piece, one layer's tiles) and the last returns what bakePlace returns. Used to bake the next place
 * during quiet moments (world.prebake) without a long frame.
 */
export function* bakePlaceSteps(w) {
  const { W, H, GY, WW, K, terrain } = w,
    pl = w.place;
  const basePal = typeof pl.palette === 'object' ? { ...PALETTES.forest, ...pl.palette } : { ...(PALETTES[pl.palette] || PALETTES.forest) };
  const P = { ...basePal, ...(pl.colors || {}) };
  terrain.prepare(pl);
  const bk = Math.min(K, 7800 / WW, Math.sqrt(11e6 / (WW * (H + 40))));
  const c = {
    P,
    W,
    WW,
    H,
    GY0: GY,
    GY,
    S: 1,
    place: pl,
    X: (v) => w.X(v),
    walls: [],
    openings: [],
    lights: [],
    flames: [],
    fires: [],
    colliders: [],
    canopies: [],
    covers: [],
    zones: [],
    windowsLit: [],
    waterY: null,
  };
  c.openingGeom = (o) => openingGeom(o, c);
  const rnd = mulberry(42);
  const bgDefault = [
    { type: 'hills', color: P.hillFar, height: 215, parallax: 0.12 },
    { type: 'hills', color: P.hillMid, height: 165, parallax: 0.25 },
    { type: 'hills', color: P.meadow, height: 100, parallax: 0.45, trees: true },
  ];
  const bgList = pl.background || bgDefault, bgs = [];
  const bgOne = (b, i) => {
    const p = b.parallax ?? 0.1 + i * 0.15,
      bw = W + (WW - W) * p + 80,
      cvs = makeCanvas(bw, H + 80, Math.min(K, bk * 2)),
      g = cvs.g,
      r = mulberry(11 + i * 17),
      col = b.color ?? P.hillFar,
      top = GY - (b.height ?? 180);
    if (BACKDROPS[b.type]) BACKDROPS[b.type](g, b, { bw, H, GY, top, col, r, P });
    else if (b.type === 'sea') {
      const y = GY - (b.height ?? 120);
      const gr = g.createLinearGradient(0, y, 0, H);
      gr.addColorStop(0, mix(col, '#ffffff', 0.25));
      gr.addColorStop(1, col);
      g.fillStyle = gr;
      g.fillRect(0, y, bw, H + 80 - y);
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1;
      for (let k = 0; k < bw / 14; k++) {
        const x = r() * bw,
          yy = y + 4 + r() * 40;
        g.beginPath();
        g.moveTo(x, yy);
        g.lineTo(x + 10 + r() * 24, yy);
        g.stroke();
      }
    } else if (b.type !== 'none') {
      const pts = [];
      const n = Math.ceil(bw / (b.type === 'peaks' ? 90 : 60));
      for (let k = 0; k <= n; k++) {
        const x = -40 + (k / n) * (bw + 80);
        let y;
        if (b.type === 'peaks') {
          const ph = k % 2;
          y = top + (ph ? 0.75 : 0.05 + r() * 0.2) * (b.height ?? 180) * (ph ? 0.55 : 1);
        } else if (b.type === 'rocky') y = top + Math.sin(k * 0.8) * 20 + gauss(r) * 14;
        else y = top + Math.sin(k * 0.9 + i) * (b.amp ?? 24) + gauss(r) * 6;
        pts.push({ x, y, v: b.type === 'peaks' ? 0.12 : 0.32 });
      }
      pts.push({ x: bw + 60, y: H + 120, v: 0.04 }, { x: -60, y: H + 120, v: 0.04 });
      wash(g, pts, col, r, { alpha: 0.05, under: 0.55, layers: 14 });
      if (b.snow) {
        for (let k = 1; k < pts.length - 2; k++) {
          const pnt = pts[k];
          if (pnt.y < top + (b.height ?? 180) * 0.3)
            wash(
              g,
              [
                { x: pnt.x - 34, y: pnt.y + 30, v: 0.1 },
                { x: pnt.x, y: pnt.y - 2, v: 0.05 },
                { x: pnt.x + 34, y: pnt.y + 30, v: 0.1 },
              ],
              P.snow,
              r,
              { layers: 6, alpha: 0.15, under: 0.6 },
            );
        }
      }
      if (b.trees)
        for (let k = 0; k < bw / 70; k++) {
          const x = r() * bw,
            y = top + 24 + r() * 30,
            rr = 12 + r() * 16;
          wash(g, blob(x, y, rr * 1.1, rr, 9, 0.4), pick(r, P.foliage), r, { layers: 8, alpha: 0.09 });
        }
    }
    return { c: cvs.c, w: bw, h: H + 80, p, vy: b.vparallax ?? p };
  };
  for (let i = 0; i < bgList.length; i++) { bgs.push(bgOne(bgList[i], i)); yield 'background'; }
  const ter = makeCanvas(WW, H + 160, bk),
    tg = ter.g;
  if (pl.kind !== 'indoor') {
    const step = 10,
      curve = [];
    for (let x = -20; x <= WW + 20; x += step) curve.push([x, terrain.groundAt(x)]);
    const surfs = [];
    let cur = null;
    for (const [x] of curve) {
      const s = terrain.surfaceAt(x);
      if (!cur || cur.s !== s) {
        cur = { s, x0: x, x1: x };
        surfs.push(cur);
      }
      cur.x1 = x;
    }
    for (let si = 0; si < surfs.length; si++) {
      const sg = surfs[si];
      const col = P[sg.s] || P.ground,
        M = 70,
        a0 = si === 0 ? sg.x0 : sg.x0 - M,
        a1 = si === surfs.length - 1 ? sg.x1 : sg.x1 + M,
        bottom = H + 160;
      const tmp = makeCanvas(a1 - a0 + 20, H + 160, bk),
        g2 = tmp.g;
      g2.translate(-a0 + 10, 0);
      const pts = [];
      for (const [x, y] of curve) if (x >= a0 - step && x <= a1 + step) pts.push({ x, y: y - 2, v: 0.02 });
      pts.push({ x: a1 + step, y: bottom, v: 0.01 }, { x: a0 - step, y: bottom, v: 0.01 });
      wash(g2, pts, col, rnd, { layers: 10, alpha: 0.08, under: 0.85, v: 0.03, baseDepth: 1, layerDepth: 1, edge: false });
      const deep = pts.map((p) => ({ ...p, y: Math.min(bottom, p.y + 44) }));
      wash(g2, deep, darken(col, sg.s === 'snow' ? 0.92 : 0.86), rnd, { layers: 8, alpha: 0.05, edge: false, v: 0.03, baseDepth: 1, layerDepth: 1 });
      g2.globalCompositeOperation = 'destination-out';
      if (si > 0) {
        for (let yb = 0; yb < H + 160; yb += 24) {
          const j = (vnoise(yb * 0.07 + si * 9) - 0.5) * 40;
          const gr = g2.createLinearGradient(a0 + j, 0, a0 + 2 * M + j, 0);
          gr.addColorStop(0, 'rgba(0,0,0,1)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g2.fillStyle = gr;
          g2.fillRect(a0 - 10, yb, 2 * M + 50, 24);
        }
      }
      if (si < surfs.length - 1) {
        for (let yb = 0; yb < H + 160; yb += 24) {
          const j = (vnoise(yb * 0.07 + si * 5) - 0.5) * 40;
          const gr = g2.createLinearGradient(a1 + j, 0, a1 - 2 * M + j, 0);
          gr.addColorStop(0, 'rgba(0,0,0,1)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g2.fillStyle = gr;
          g2.fillRect(a1 - 2 * M - 40, yb, 2 * M + 50, 24);
        }
      }
      g2.globalCompositeOperation = 'source-over';
      tg.drawImage(tmp.c, a0 - 10, 0, tmp.w, tmp.h);
      sg.col = col;
      yield 'terrain';
    }
    for (const sg of surfs) {
      const col = sg.col;
      for (let k = 0; k < (sg.x1 - sg.x0) / (sg.s === 'grass' ? 9 : 14); k++) {
        const x = sg.x0 + rnd() * (sg.x1 - sg.x0),
          gy = terrain.groundAt(x),
          y = gy + rnd() * (H - GY),
          dep = (y - gy) / (H - GY);
        if (sg.s === 'grass') {
          const len = 4 + rnd() * 12 * (dep + 0.3);
          line(tg, x, y, x + gauss(rnd) * len * 0.4, y - len, rnd() < 0.6 ? darken(col, 0.6) : darken(col, 0.82), 0.9, 0.35, x, y - len * 0.6);
        } else if (sg.s === 'sand') {
          tg.fillStyle = rnd() < 0.5 ? darken(col, 0.85) : mix(col, '#ffffff', 0.4);
          tg.globalAlpha = 0.5;
          tg.fillRect(x, y, 1.6, 1.6);
          tg.globalAlpha = 1;
        } else if (sg.s === 'rock') {
          line(tg, x, y, x + 8 + rnd() * 22, y + gauss(rnd) * 6, darken(col, 0.6), 1, 0.45);
          if (rnd() < 0.2) wash(tg, blob(x, y, 8 + rnd() * 12, 5 + rnd() * 6, 8, 0.3), darken(col, 0.9), rnd, { layers: 4, alpha: 0.12, edge: false });
        } else if (sg.s === 'snow') {
          tg.fillStyle = '#c8d6e6';
          tg.globalAlpha = 0.25;
          tg.beginPath();
          tg.ellipse(x, y, 10 + rnd() * 20, 2 + rnd() * 3, 0, 0, 7);
          tg.fill();
          tg.globalAlpha = 1;
        } else {
          line(tg, x, y, x + 6, y + 1, darken(col, 0.7), 1, 0.3);
        }
      }
      yield 'terrain';
    }
    tg.strokeStyle = 'rgba(42,29,23,.28)';
    tg.lineWidth = 1.4;
    tg.beginPath();
    curve.forEach(([x, y], i) => (i ? tg.lineTo(x, y - 2) : tg.moveTo(x, y - 2)));
    tg.stroke();
  }
  yield 'terrain';
  const back = makeCanvas(WW, H + 40, bk),
    front = makeCanvas(WW, H + 40, bk),
    sway = [];
  let seed = 7;
  for (const it of pl.items) {
    const def = PIECES[it.type];
    if (!def) continue;
    const ctx = { ...c, P: { ...P, ...(it.colors || {}) }, S: it.scale ?? 1, rnd: mulberry((seed += 13) + (it.seed || 0)) };
    const ix = it.x != null ? w.X(it.x) : 0;
    ctx.GY = def.flat || pl.kind === 'indoor' ? GY : terrain.groundAt(ix) + (it.dy ?? 0);
    ctx.waterY = terrain.waterY(ix);
    const layer = it.layer ?? (def.layer === 'auto' ? (it.front ? 'front' : 'back') : def.layer);
    if (layer === 'sway') {
      // headroom: a piece's washes and blobs can spill past its nominal size (tree canopies
      // reached above the sprite and were cut flat), so give every sprite a margin on top and sides
      const s0 = def.size(it, ctx.S), mx = s0.w * 0.12, my = s0.h * 0.2,
        s = { ...s0, w: s0.w + mx * 2, h: s0.h + my, ox: s0.ox + mx, oy: s0.oy + my },
        sp = makeCanvas(s.w, s.h, Math.min(K, 1.5));
      sp.g.translate(s.ox, s.oy);
      if (it.flip) sp.g.scale(-1, 1);
      def.paint(sp.g, { ...it, x: it.x }, { ...ctx, GY: ctx.GY, X: (v) => w.X(v) }, sp.g);
      sway.push({ ...s, c: sp.c, x: ix, y: ctx.GY, k: it.type === 'palm' ? 1.4 : 1 });
    } else {
      const g = layer === 'front' ? front.g : back.g;
      g.save();
      if (it.flip) {
        g.translate(ix * 2, 0);
        g.scale(-1, 1);
      }
      if (
        ctx.S !== 1 &&
        !['tree', 'pine', 'palm', 'bush', 'rock', 'boulder', 'crag', 'cave', 'hut', 'boat', 'flag', 'lamp', 'flowers', 'reeds'].includes(it.type)
      ) {
        g.translate(ix, ctx.GY);
        g.scale(ctx.S, ctx.S);
        g.translate(-ix, -ctx.GY);
      }
      def.paint(g, it, ctx);
      g.restore();
    }
    for (const k of ['walls', 'openings', 'lights', 'flames', 'fires', 'colliders', 'canopies', 'covers', 'zones', 'windowsLit'])
      if (ctx[k] !== c[k]) c[k] = ctx[k];
    yield 'piece';
  }
  if (pl.kind === 'indoor' && !c.walls.length) c.walls.push({ x0: 0, x1: WW, top: 60, base: GY - 34 });
  const covered = [];
  if (pl.kind === 'indoor') covered.push([0, WW]);
  for (const cv of c.covers) covered.push([cv.x0, cv.x1]);
  const open = [];
  let x = 0;
  covered.sort((a, b) => a[0] - b[0]);
  for (const [a, b] of covered) {
    if (a > x) open.push([x, a]);
    x = Math.max(x, b);
  }
  if (x < WW) open.push([x, WW]);
  const puddles = [];
  const pr = mulberry(5);
  for (const [a, b] of open)
    for (let px = a + 120; px < b - 60; px += 180 + pr() * 120) {
      const s = Math.abs(terrain.groundAt(px + 30) - terrain.groundAt(px - 30));
      if (s < 4 && terrain.waterY(px) == null && terrain.surfaceAt(px) !== 'rock')
        puddles.push({ x: px, y: terrain.groundAt(px) + 16 + pr() * 18, rx: 30 + pr() * 30, ry: 5 + pr() * 3 });
    }
  const fireflies = open.length
    ? Array.from({ length: Math.round(16 * (WW / W)) }, () => {
        const fx = w.R() * WW;
        return { x: fx, y: terrain.groundAt(fx) - 40 - w.R() * 200, v: w.R() * 10 };
      })
    : [];
  const keep = !!w.opts.keepBaked;
  for (const L of [...bgs, ter, back, front]) yield* tileSteps(L, keep);
  return { P, geo: c, A: { bgs, ter, back, front, sway }, openX: open, puddles, fireflies, bk };
}

/** Six cloud shapes, each painted light (fair weather) and dark (rain). */
export function cloudSprites(K) {
  const R4 = mulberry(3),
    out = [];
  for (let i = 0; i < 6; i++) {
    const cw = 200 + R4() * 160,
      ch = cw * 0.42;
    const mkc = (top, under) => {
      const c = makeCanvas(cw, ch, K),
        cg = c.g;
      for (let k = 0; k < 7; k++) {
        const x = cw * (0.2 + R4() * 0.6),
          y = ch * (0.45 + gauss(R4) * 0.08),
          r = cw * (0.12 + R4() * 0.08);
        wash(cg, blob(x, y + r * 0.25, r * 1.2, r * 0.5, 10, 0.5), under, R4, { layers: 8, alpha: 0.08, edge: false });
        wash(cg, blob(x, y, r * 1.1, r * 0.6, 10, 0.5), top, R4, { layers: 10, alpha: 0.09, edge: false });
      }
      return c;
    };
    out.push({ light: mkc('#fbfaf6', '#c3cbd3'), dark: mkc('#79808c', '#555b68'), w: cw, h: ch });
  }
  return out;
}
