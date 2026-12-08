// Bhava World: the built-in pieces. Each one paints itself once into a baked layer (see bake.js);
// nothing here runs per frame. Pieces also register what the living world needs to know about them:
// walls, openings (light shafts), lights and flames, colliders (rain and snow land on them),
// canopies (shade, drips), covers (roofs), lit windows.
//
// ctx (c) passed to paint(): { P palette, W, WW world width, H, GY ground y here, GY0 flat ground y, S scale, rnd seeded,
//   X(v) 0..1 or units -> units, place, openingGeom(item), waterY, and the arrays above to push into }
import { PIECES, definePiece } from './registry.js';
import './realms.js'; // underwater and celestial realms, more pieces and backdrops (built in, so the worker bakes them too)
import { gauss, pick, mix, darken, blob, rect, archPath, wash, flat, line } from './paint.js';

definePiece('wall', {
  layer: 'back',
  flat: true,
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x0 = it.x0 != null ? c.X(it.x0) : 0,
      x1 = it.x1 != null ? c.X(it.x1) : c.WW,
      top = it.top ?? 60,
      base = GY - 34;
    c.walls.push({ x0, x1, top, base, ceiling: it.ceiling !== false });
    if (it.ceiling !== false) {
      flat(g, rect(x0, 0, x1, top), P.ceiling, rnd, { under: 0.9 });
      for (let x = x0 + 30; x < x1; x += 110) flat(g, rect(x - 8, 0, x + 8, top), darken(P.ceiling, 0.8), rnd);
    }
    wash(g, rect(x0, top, x1, base, 0.02), P.wall, rnd, { layers: 14, alpha: 0.08, v: 0.03, under: 0.8, baseDepth: 2, layerDepth: 1 });
    flat(g, rect(x0, base - 70, x1, base), P.wallDark, rnd);
    flat(g, rect(x0, top, x1, top + 16), P.trim, rnd);
    for (let x = x0 + 14; x < x1; x += 28) {
      g.fillStyle = P.gold;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.arc(x, top + 8, 3.2, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    flat(g, rect(x0, base - 74, x1, base - 68), P.trim, rnd);
    for (let i = 0; i < (x1 - x0) / 26; i++) {
      const x = x0 + rnd() * (x1 - x0),
        y = top + 20 + rnd() * (base - top - 100);
      g.globalAlpha = 0.05;
      g.fillStyle = darken(P.wall, 0.8);
      g.beginPath();
      g.ellipse(x, y, 20 + rnd() * 40, 8 + rnd() * 14, 0, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    const holes = c.place.items
      .filter((o) => ['window', 'arch', 'door'].includes(o.type))
      .map((o) => c.openingGeom(o))
      .filter((o) => o.x >= x0 && o.x <= x1);
    g.save();
    g.globalCompositeOperation = 'destination-out';
    for (const h of holes) {
      archPath(g, h.x, h.top, h.w, h.bottom);
      g.fill();
    }
    g.restore();
  },
});
export function openingGeom(o, c) {
  const base = c.GY0 - 34,
    x = c.X(o.x);
  if (o.type === 'window') {
    const w = o.w ?? 92,
      h = o.h ?? 132,
      top = o.y ?? base - 250;
    return { x, w, top, bottom: top + h, kind: 'window', shaft: true };
  }
  if (o.type === 'arch') {
    const w = o.w ?? 170,
      h = o.h ?? 290;
    return { x, w, top: base - h, bottom: base, kind: 'arch', shaft: true };
  }
  const w = o.w ?? 86,
    h = o.h ?? 196;
  return { x, w, top: base - h, bottom: base, kind: 'door' };
}
const frame = (g, it, c, jali) => {
  const { P, rnd } = c,
    o = c.openingGeom(it);
  c.openings.push(o);
  const fw = 10;
  g.save();
  g.lineJoin = 'round';
  g.strokeStyle = darken(P.wood, 0.6);
  g.lineWidth = fw + 3;
  archPath(g, o.x, o.top, o.w + fw, o.bottom);
  g.stroke();
  g.strokeStyle = o.kind === 'door' ? P.wood : P.trim;
  g.lineWidth = fw;
  g.stroke();
  g.strokeStyle = P.gold;
  g.lineWidth = 1.6;
  g.globalAlpha = 0.8;
  archPath(g, o.x, o.top, o.w - fw * 0.6, o.bottom);
  g.stroke();
  g.globalAlpha = 1;
  if (jali) {
    g.save();
    archPath(g, o.x, o.top, o.w, o.bottom);
    g.clip();
    g.strokeStyle = darken(P.wood, 0.8);
    g.lineWidth = 2;
    g.globalAlpha = 0.7;
    for (let d = -o.w; d < o.w + (o.bottom - o.top); d += 18) {
      g.beginPath();
      g.moveTo(o.x - o.w / 2 + d, o.top);
      g.lineTo(o.x - o.w / 2 + d - (o.bottom - o.top), o.bottom);
      g.stroke();
      g.beginPath();
      g.moveTo(o.x - o.w / 2 + d - (o.bottom - o.top), o.top);
      g.lineTo(o.x - o.w / 2 + d, o.bottom);
      g.stroke();
    }
    g.restore();
  }
  if (o.kind !== 'door') flat(g, rect(o.x - o.w / 2 - 10, o.bottom, o.x + o.w / 2 + 10, o.bottom + 8), P.stone, rnd);
  g.restore();
};
definePiece('window', {
  layer: 'back',
  flat: true,
  paint(g, it, c) {
    frame(g, it, c, it.jali !== false);
  },
});
definePiece('arch', {
  layer: 'back',
  flat: true,
  paint(g, it, c) {
    frame(g, it, c, false);
  },
});
definePiece('door', {
  layer: 'back',
  flat: true,
  paint(g, it, c) {
    frame(g, it, c, false);
    const o = c.openings[c.openings.length - 1];
    if (it.open === false) flat(g, rect(o.x - o.w / 2, o.top + o.w / 2, o.x + o.w / 2, o.bottom), c.P.wood, c.rnd);
  },
});
definePiece('floor', {
  layer: 'back',
  flat: true,
  paint(g, it, c) {
    const { P, H, GY, rnd } = c,
      base = GY - 34,
      x0 = it.x0 != null ? c.X(it.x0) : 0,
      x1 = it.x1 != null ? c.X(it.x1) : c.WW;
    wash(g, rect(x0, base, x1, H + 10), P.floor, rnd, { layers: 12, alpha: 0.08, v: 0.02, under: 0.85, baseDepth: 2, layerDepth: 1 });
    const vx = (x0 + x1) / 2,
      vy = base - 260;
    g.strokeStyle = P.floorLine;
    g.lineWidth = 1;
    g.globalAlpha = 0.35;
    for (let y = base + 6, s = 6; y < H; y += s, s *= 1.35) {
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
    }
    for (let x = x0 - c.W; x < x1 + c.W; x += 70) {
      g.beginPath();
      g.moveTo(vx + (x - vx) * ((base - vy) / (H - vy)), base);
      g.lineTo(x, H);
      g.stroke();
    }
    g.globalAlpha = 1;
  },
});
definePiece('rug', {
  layer: 'back',
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x = c.X(it.x),
      w = it.w ?? 320,
      y0 = GY - 20,
      y1 = GY + 40;
    flat(
      g,
      [
        { x: x - w / 2 + 30, y: y0, v: 0.02 },
        { x: x + w / 2 - 30, y: y0, v: 0.02 },
        { x: x + w / 2, y: y1, v: 0.02 },
        { x: x - w / 2, y: y1, v: 0.02 },
      ],
      it.color ?? P.cloth,
      rnd,
      { under: 0.85 },
    );
    g.strokeStyle = P.gold;
    g.lineWidth = 3;
    g.globalAlpha = 0.8;
    g.beginPath();
    g.moveTo(x - w / 2 + 40, y0 + 6);
    g.lineTo(x + w / 2 - 40, y0 + 6);
    g.lineTo(x + w / 2 - 12, y1 - 6);
    g.lineTo(x - w / 2 + 12, y1 - 6);
    g.closePath();
    g.stroke();
    g.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      g.fillStyle = P.cloth2;
      g.globalAlpha = 0.7;
      g.beginPath();
      g.ellipse(x + (i - 2) * w * 0.16, (y0 + y1) / 2, 9, 5, 0, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  },
});
definePiece('throne', {
  layer: 'back',
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x = c.X(it.x),
      b = GY - 24,
      s = it.s ?? 1;
    g.save();
    g.translate(x, b);
    g.scale(s, s);
    wash(
      g,
      [
        { x: -70, y: 0, v: 0.02 },
        { x: -70, y: -150, v: 0.02 },
        { x: -40, y: -200, v: 0.05 },
        { x: 0, y: -222, v: 0.05 },
        { x: 40, y: -200, v: 0.05 },
        { x: 70, y: -150, v: 0.02 },
        { x: 70, y: 0, v: 0.02 },
      ],
      P.gold,
      rnd,
      { layers: 12, alpha: 0.1, v: 0.04, under: 0.75, baseDepth: 2 },
    );
    flat(
      g,
      [
        { x: -48, y: -60, v: 0.02 },
        { x: -48, y: -150, v: 0.02 },
        { x: 0, y: -190, v: 0.04 },
        { x: 48, y: -150, v: 0.02 },
        { x: 48, y: -60, v: 0.02 },
      ],
      it.color ?? P.cloth,
      rnd,
    );
    flat(g, rect(-80, -70, 80, -46), it.color ?? P.cloth, rnd);
    flat(g, rect(-86, -48, 86, -30), P.gold, rnd);
    flat(g, rect(-80, -30, -66, 0), P.gold, rnd);
    flat(g, rect(66, -30, 80, 0), P.gold, rnd);
    g.fillStyle = '#3a7a6a';
    g.beginPath();
    g.arc(0, -205, 6, 0, 7);
    g.fill();
    g.restore();
  },
});
definePiece('banner', {
  layer: 'back',
  paint(g, it, c) {
    const { P, rnd } = c,
      x = c.X(it.x),
      wall = c.walls[0],
      top = it.y ?? (wall ? wall.top : 60) + 18,
      h = it.h ?? 150,
      w = it.w ?? 44;
    flat(
      g,
      [
        { x: x - w / 2, y: top, v: 0.02 },
        { x: x + w / 2, y: top, v: 0.02 },
        { x: x + w / 2, y: top + h, v: 0.03 },
        { x, y: top + h + 24, v: 0.03 },
        { x: x - w / 2, y: top + h, v: 0.03 },
      ],
      it.color ?? P.cloth2,
      rnd,
      { under: 0.8 },
    );
    g.strokeStyle = P.gold;
    g.lineWidth = 2;
    g.globalAlpha = 0.9;
    g.strokeRect(x - w / 2 + 5, top + 6, w - 10, h - 10);
    g.globalAlpha = 1;
    g.fillStyle = P.gold;
    g.beginPath();
    g.arc(x, top + h * 0.45, 8, 0, 7);
    g.fill();
  },
});
definePiece('lamp', {
  layer: 'back',
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x = c.X(it.x),
      h = (it.h ?? 150) * c.S,
      b = GY - 14;
    flat(
      g,
      [
        { x: x - 26, y: b, v: 0.02 },
        { x: x + 26, y: b, v: 0.02 },
        { x: x + 12, y: b - 14, v: 0.02 },
        { x: x - 12, y: b - 14, v: 0.02 },
      ],
      P.gold,
      rnd,
    );
    line(g, x, b - 14, x, b - h + 10, darken(P.gold, 0.6), 7, 1);
    line(g, x, b - 14, x, b - h + 10, P.gold, 4.5, 1);
    for (let k = 1; k < 4; k++) {
      g.fillStyle = P.gold;
      g.beginPath();
      g.ellipse(x, b - 14 - ((h - 24) * k) / 4, 7, 3, 0, 0, 7);
      g.fill();
    }
    flat(
      g,
      [
        { x: x - 22, y: b - h + 8, v: 0.02 },
        { x: x + 22, y: b - h + 8, v: 0.02 },
        { x: x + 12, y: b - h + 18, v: 0.02 },
        { x: x - 12, y: b - h + 18, v: 0.02 },
      ],
      P.gold,
      rnd,
    );
    c.lights.push({ x, y: b - h, r: it.r ?? 230, kind: 'lamp', color: it.light });
    c.flames.push({ x, y: b - h + 6, s: 0.45 });
  },
});
definePiece('pillar', {
  layer: 'auto',
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x = c.X(it.x),
      w = it.w ?? 38,
      front = !!it.front,
      b = front ? GY + 40 : GY - 30,
      wall = c.walls[0],
      top = it.top ?? (front ? (c.place.kind === 'indoor' ? 0 : GY - 460) : wall ? wall.top : GY - 420);
    const col = it.color ?? P.stone;
    flat(g, rect(x - w / 2 - 10, b - 22, x + w / 2 + 10, b), col, rnd);
    flat(g, rect(x - w / 2, top + 26, x + w / 2, b - 22), col, rnd, { under: 0.85 });
    for (let k = -1; k <= 1; k++) line(g, x + k * w * 0.25, top + 34, x + k * w * 0.25, b - 28, darken(col, 0.8), 1.2, 0.6);
    flat(g, rect(x - w / 2 - 12, top, x + w / 2 + 12, top + 26), col, rnd);
    flat(g, rect(x - w / 2 - 2, top + 26, x + w / 2 + 2, top + 34), P.gold, rnd);
    flat(g, rect(x - w / 2 - 2, b - 30, x + w / 2 + 2, b - 22), P.gold, rnd);
    if (front) {
      g.globalAlpha = 0.25;
      g.fillStyle = '#2a1d17';
      g.fillRect(x + w / 2 - 8, top + 26, 8, b - top - 48);
      g.globalAlpha = 1;
    }
  },
});
definePiece('curtain', {
  layer: 'front',
  flat: true,
  paint(g, it, c) {
    const { P, rnd } = c,
      W = c.WW,
      left = (it.side ?? 'left') === 'left',
      x0 = left ? 0 : W,
      d = left ? 1 : -1,
      wall = c.walls[0],
      top = wall ? wall.top : 40,
      len = it.len ?? c.GY * 0.62,
      col = it.color ?? P.cloth;
    flat(
      g,
      [
        { x: x0, y: 0, v: 0.03 },
        { x: x0 + d * 170, y: 0, v: 0.03 },
        { x: x0 + d * 120, y: top + 40, v: 0.06 },
        { x: x0 + d * 60, y: top + len * 0.55, v: 0.06 },
        { x: x0 + d * 36, y: top + len, v: 0.06 },
        { x: x0, y: top + len, v: 0.03 },
      ],
      col,
      rnd,
      { under: 0.85 },
    );
    for (let k = 1; k < 4; k++) line(g, x0 + d * k * 30, 6, x0 + d * k * 18, top + len * 0.9, darken(col, 0.75), 1.4, 0.5, x0 + d * k * 36, top + len * 0.4);
    flat(g, rect(left ? 0 : W - 60, top + len * 0.42, left ? 60 : W, top + len * 0.42 + 12), P.gold, rnd);
  },
});
definePiece('mat', {
  layer: 'back',
  paint(g, it, c) {
    const { GY, rnd } = c,
      x = c.X(it.x),
      w = it.w ?? 200,
      col = it.color ?? '#c8a85a';
    flat(
      g,
      [
        { x: x - w / 2 + 20, y: GY - 12, v: 0.02 },
        { x: x + w / 2 - 20, y: GY - 12, v: 0.02 },
        { x: x + w / 2, y: GY + 22, v: 0.02 },
        { x: x - w / 2, y: GY + 22, v: 0.02 },
      ],
      col,
      rnd,
      { under: 0.8 },
    );
    g.strokeStyle = darken(col, 0.75);
    g.globalAlpha = 0.5;
    g.lineWidth = 1;
    for (let k = -w / 2 + 10; k < w / 2; k += 9) {
      g.beginPath();
      g.moveTo(x + k * 0.85, GY - 12);
      g.lineTo(x + k, GY + 22);
      g.stroke();
    }
    g.globalAlpha = 1;
  },
});
definePiece('roof', {
  layer: 'front',
  paint(g, it, c) {
    const { P, rnd } = c,
      x0 = c.X(it.x0 ?? 0),
      x1 = c.X(it.x1 ?? 0.6),
      y = it.y ?? c.GY - 330,
      col = it.color ?? P.thatch;
    c.covers.push({ x0, x1, y: y + 6 });
    c.zones.push({ x0, x1, y0: y, y1: c.H + 400 });
    wash(
      g,
      [
        { x: x0 - 20, y: y - 150, v: 0.05 },
        { x: x1 + 30, y: y - 70, v: 0.08 },
        { x: x1 + 40, y: y + 8, v: 0.12 },
        { x: x0 - 20, y: y + 12, v: 0.05 },
      ],
      col,
      rnd,
      { layers: 16, alpha: 0.1, under: 0.85, v: 0.1 },
    );
    for (let k = 0; k < 26; k++) {
      const f = rnd();
      line(g, x0 + f * (x1 - x0), y - 150 + f * 80 + rnd() * 10, x0 + f * (x1 - x0) + 20, y + 4, darken(col, 0.72), 1, 0.35);
    }
    for (let x = x0; x < x1 + 30; x += 7) {
      const l = 8 + rnd() * 14;
      line(g, x, y, x + rnd() * 3, y + l, darken(col, 0.7), 1.2, 0.6);
    }
    flat(
      g,
      [
        { x: x0 - 20, y: y - 12, v: 0.02 },
        { x: x1 + 34, y: y - 12, v: 0.02 },
        { x: x1 + 34, y: y - 2, v: 0.02 },
        { x: x0 - 20, y: y - 2, v: 0.02 },
      ],
      P.wood,
      rnd,
    );
  },
});
definePiece('post', {
  layer: 'front',
  paint(g, it, c) {
    const { P, GY, rnd } = c,
      x = c.X(it.x),
      top = it.top ?? GY - 330;
    flat(
      g,
      [
        { x: x - 9, y: top, v: 0.02 },
        { x: x + 9, y: top, v: 0.02 },
        { x: x + 11, y: GY + 40, v: 0.02 },
        { x: x - 11, y: GY + 40, v: 0.02 },
      ],
      it.color ?? P.wood,
      rnd,
      { under: 0.85 },
    );
    line(g, x - 3, top + 10, x - 4, GY + 30, darken(P.wood, 1.4), 1.2, 0.5);
  },
});
definePiece('tree', {
  layer: 'sway',
  paint(g, it, c) {
    const th = (it.h ?? 380) * c.S,
      R3 = c.rnd,
      tw = th * 0.035,
      P = c.P;
    for (let b = 0; b < 4; b++) {
      const k = 0.45 + R3() * 0.3,
        d = R3() < 0.5 ? -1 : 1;
      line(g, 0, -th * k, d * th * (0.12 + R3() * 0.1), -th * k - th * (0.08 + R3() * 0.08), P.wood, th * 0.012, 0.85);
    }
    const side = (sx, ex) =>
      Array.from({ length: 7 }, (_, i) => {
        const f = i / 6;
        return { x: sx + (ex - sx) * f + Math.sin(f * 3) * tw * 0.2, y: -th * 0.62 * f, v: 0.04 };
      });
    wash(g, [...side(-tw, -tw * 0.45), ...side(tw, tw * 0.4).reverse()], P.wood, R3, { layers: 14, alpha: 0.1, v: 0.04, under: 0.6, baseDepth: 2 });
    const rx = th * 0.42,
      ry = th * 0.3,
      fol = (it.colors && it.colors.foliage) || (it.color ? [it.color, darken(it.color, 0.85), mix(it.color, '#ffffff', 0.15)] : P.foliage);
    for (let i = 0; i < 18; i++) {
      const a = R3() * Math.PI * 2,
        rr = Math.sqrt(R3());
      const r = th * (0.07 + R3() * 0.06);
      wash(g, blob(Math.cos(a) * rx * 0.7 * rr, -th * 0.72 + Math.sin(a) * ry * 0.7 * rr, r * 1.2, r, 10, 0.45), pick(R3, fol), R3, {
        layers: 12,
        alpha: 0.08,
      });
    }
    c.colliders.push({ type: 'ellipse', cx: c.X(it.x), cy: c.GY - th * 0.72, rx, ry });
    c.canopies.push({ cx: c.X(it.x), cy: c.GY - th * 0.72, rx, ry });
  },
  size: (it, S) => {
    const th = (it.h ?? 380) * S;
    return { w: th * 1.1, h: th * 1.05, ox: th * 0.55, oy: th };
  },
});
definePiece('pine', {
  layer: 'sway',
  paint(g, it, c) {
    const h = (it.h ?? 300) * c.S,
      R3 = c.rnd,
      P = c.P,
      col = it.color ?? P.foliage[0];
    flat(g, rect(-h * 0.025, -h * 0.25, h * 0.025, 0), P.wood, R3);
    for (let k = 0; k < 5; k++) {
      const y0 = -h * 0.18 - k * h * 0.16,
        w = h * (0.3 - k * 0.05);
      wash(
        g,
        [
          { x: -w, y: y0, v: 0.08 },
          { x: 0, y: y0 - h * 0.3, v: 0.05 },
          { x: w, y: y0, v: 0.08 },
        ],
        k % 2 ? col : darken(col, 0.88),
        R3,
        { layers: 10, alpha: 0.1, under: 0.6, v: 0.1 },
      );
    }
    c.colliders.push({ type: 'ellipse', cx: c.X(it.x), cy: c.GY - h * 0.55, rx: h * 0.26, ry: h * 0.4 });
    c.canopies.push({ cx: c.X(it.x), cy: c.GY - h * 0.55, rx: h * 0.26, ry: h * 0.4, pine: true });
  },
  size: (it, S) => {
    const h = (it.h ?? 300) * S;
    return { w: h * 0.8, h: h * 1.05, ox: h * 0.4, oy: h };
  },
});
definePiece('palm', {
  layer: 'sway',
  paint(g, it, c) {
    const h = (it.h ?? 330) * c.S,
      R3 = c.rnd,
      P = c.P,
      lean = (it.lean ?? 0.12) * h,
      fol = it.color ? [it.color, darken(it.color, 0.85)] : P.foliage;
    const pts = [],
      w = h * 0.022;
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      pts.push({ x: lean * f * f - w * (1 - f * 0.4), y: -h * f, v: 0.03 });
    }
    for (let i = 8; i >= 0; i--) {
      const f = i / 8;
      pts.push({ x: lean * f * f + w * (1 - f * 0.4), y: -h * f, v: 0.03 });
    }
    wash(g, pts, P.wood, R3, { layers: 12, alpha: 0.1, v: 0.03, under: 0.55, baseDepth: 2 });
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i / 8 - 0.5) * Math.PI * 1.7,
        L = h * (0.32 + R3() * 0.1),
        tx = lean,
        ty = -h,
        ex = tx + Math.cos(a) * L,
        ey = ty + Math.sin(a) * L * 0.5 + L * 0.32,
        mx = tx + Math.cos(a) * L * 0.5,
        my = ty + Math.sin(a) * L * 0.42 - h * 0.03,
        ww = h * 0.028;
      wash(
        g,
        [
          { x: tx, y: ty, v: 0.05 },
          { x: mx, y: my - ww, v: 0.05 },
          { x: ex, y: ey, v: 0.05 },
          { x: mx, y: my + ww, v: 0.05 },
        ],
        pick(R3, fol),
        R3,
        { layers: 8, alpha: 0.12, v: 0.08, baseDepth: 2 },
      );
    }
    c.colliders.push({ type: 'ellipse', cx: c.X(it.x) + lean, cy: c.GY - h, rx: h * 0.3, ry: h * 0.12 });
  },
  size: (it, S) => {
    const h = (it.h ?? 330) * S;
    return { w: h * 1.0, h: h * 1.25, ox: h * 0.45, oy: h * 1.2 };
  },
});
definePiece('bush', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      s = (it.s ?? 1) * c.S,
      fol = it.color ? [it.color, darken(it.color, 0.85)] : c.P.foliage;
    for (let i = 0; i < 5; i++) {
      const r = (18 + c.rnd() * 14) * s;
      wash(g, blob(x + gauss(c.rnd) * 22 * s, c.GY - 6 - r * 0.7, r * 1.2, r, 10, 0.45), pick(c.rnd, fol), c.rnd, { layers: 10, alpha: 0.09 });
    }
  },
});
definePiece('flowers', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      w = (it.w ?? 90) * c.S,
      cols = (it.colors && it.colors.flowers) || c.P.flowers;
    for (let i = 0; i < w / 5; i++) {
      const fx = x + (c.rnd() - 0.5) * w,
        fy = c.GY - 2 - c.rnd() * 14;
      line(g, fx, c.GY + 2, fx, fy, darken(c.P.grass, 0.7), 0.9, 0.6);
      g.fillStyle = pick(c.rnd, cols);
      g.beginPath();
      g.arc(fx, fy, 2 + c.rnd() * 1.5, 0, 7);
      g.fill();
    }
  },
});
definePiece('reeds', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      w = (it.w ?? 80) * c.S;
    for (let i = 0; i < w / 4; i++) {
      const fx = x + (c.rnd() - 0.5) * w,
        l = 30 + c.rnd() * 50;
      line(g, fx, c.GY + 4, fx + gauss(c.rnd) * 6, c.GY - l, c.rnd() < 0.5 ? '#6e7a3a' : '#8a8a48', 1.4, 0.8, fx, c.GY - l * 0.5);
      if (c.rnd() < 0.3) {
        g.fillStyle = '#6a4a2a';
        g.beginPath();
        g.ellipse(fx, c.GY - l + 6, 2.2, 6, 0, 0, 7);
        g.fill();
      }
    }
  },
});
definePiece('rock', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      s = (it.s ?? 1) * c.S,
      col = it.color ?? c.P.rock;
    for (let i = 0; i < 2 + ((c.rnd() * 2) | 0); i++) {
      const rx = (26 + c.rnd() * 22) * s,
        ry = rx * 0.65,
        cx2 = x + gauss(c.rnd) * 22 * s,
        cy = c.GY - 4 - ry * 0.8;
      wash(g, blob(cx2, cy, rx, ry, 9, 0.25), col, c.rnd, { layers: 10, alpha: 0.1, under: 0.6 });
      wash(g, blob(cx2 + rx * 0.25, cy + ry * 0.3, rx * 0.7, ry * 0.5, 8, 0.3), darken(col, 0.78), c.rnd, { layers: 6, alpha: 0.08, edge: false });
      wash(g, blob(cx2 - rx * 0.3, cy - ry * 0.35, rx * 0.4, ry * 0.25, 8, 0.3), mix(col, '#ffffff', 0.3), c.rnd, { layers: 5, alpha: 0.06, edge: false });
    }
  },
});
definePiece('boulder', {
  layer: 'auto',
  paint(g, it, c) {
    PIECES.rock.paint(g, { ...it, s: it.s ?? 2.4 }, c);
  },
});
definePiece('crag', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      h = (it.h ?? 220) * c.S,
      w = (it.w ?? 90) * c.S,
      col = it.color ?? c.P.rock,
      rnd = c.rnd,
      b = c.GY + 6;
    const pts = [{ x: x - w / 2, y: b, v: 0.05 }];
    for (let k = 1; k < 6; k++) {
      const f = k / 6;
      pts.push({ x: x - w / 2 + w * 0.25 * f + gauss(rnd) * 6, y: b - h * f, v: 0.08 });
    }
    pts.push({ x: x + gauss(rnd) * 8, y: b - h, v: 0.05 });
    for (let k = 5; k > 0; k--) {
      const f = k / 6;
      pts.push({ x: x + w / 2 - w * 0.3 * f + gauss(rnd) * 6, y: b - h * f, v: 0.08 });
    }
    pts.push({ x: x + w / 2, y: b, v: 0.05 });
    wash(g, pts, col, rnd, { layers: 14, alpha: 0.09, under: 0.7, v: 0.1 });
    wash(
      g,
      pts.map((p) => ({ ...p, x: x + (p.x - x) * 0.45 + w * 0.18 })),
      darken(col, 0.8),
      rnd,
      { layers: 8, alpha: 0.07, edge: false },
    );
    for (let k = 0; k < 6; k++) {
      const y = b - h * (0.15 + rnd() * 0.7);
      line(g, x - w * 0.25 + rnd() * w * 0.2, y, x + rnd() * w * 0.3, y + 8 + rnd() * 14, darken(col, 0.6), 1, 0.5);
    }
    if (it.snow) {
      wash(
        g,
        [
          { x: x - w * 0.15, y: b - h * 0.85, v: 0.1 },
          { x: x + gauss(rnd) * 4, y: b - h - 3, v: 0.05 },
          { x: x + w * 0.18, y: b - h * 0.82, v: 0.1 },
        ],
        c.P.snow,
        rnd,
        { layers: 8, alpha: 0.15, under: 0.7 },
      );
    }
  },
});
definePiece('cave', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      w = (it.w ?? 110) * c.S,
      h = (it.h ?? 120) * c.S,
      b = c.GY + 4;
    wash(g, blob(x, b - h * 0.45, w * 0.75, h * 0.65, 12, 0.15), c.P.rock, c.rnd, { layers: 10, alpha: 0.1, under: 0.7 });
    wash(
      g,
      [
        { x: x - w / 2, y: b, v: 0.03 },
        { x: x - w * 0.45, y: b - h * 0.6, v: 0.08 },
        { x, y: b - h, v: 0.05 },
        { x: x + w * 0.45, y: b - h * 0.6, v: 0.08 },
        { x: x + w / 2, y: b, v: 0.03 },
      ],
      '#1e1712',
      c.rnd,
      { layers: 10, alpha: 0.14, under: 0.85, v: 0.08 },
    );
  },
});
definePiece('hut', {
  layer: 'back',
  paint(g, it, c) {
    const { P, rnd } = c,
      x = c.X(it.x),
      hw = (it.w ?? 150) * c.S,
      b = c.GY - 4;
    wash(g, rect(x - hw * 0.42, b - hw * 0.5, x + hw * 0.42, b), it.color ?? P.wall, rnd, { layers: 12, alpha: 0.09, v: 0.05, under: 0.6, baseDepth: 2 });
    flat(g, rect(x - hw * 0.09, b - hw * 0.33, x + hw * 0.09, b), '#5a4030', rnd);
    flat(g, rect(x + hw * 0.18, b - hw * 0.36, x + hw * 0.32, b - hw * 0.22), '#4a3a2c', rnd);
    wash(
      g,
      [
        { x: x - hw * 0.6, y: b - hw * 0.4, v: 0.1 },
        { x, y: b - hw, v: 0.1 },
        { x: x + hw * 0.6, y: b - hw * 0.4, v: 0.1 },
      ],
      P.thatch,
      rnd,
      { layers: 14, alpha: 0.1, under: 0.55, v: 0.12 },
    );
    for (let i = 0; i < 14; i++) {
      const f = rnd();
      line(g, x - hw * 0.6 + f * hw * 1.2, b - hw * 0.42, x + (f - 0.5) * hw * 0.3, b - hw * 0.96, darken(P.thatch, 0.75), 0.8, 0.3);
    }
    c.colliders.push({ type: 'tri', x, half: hw * 0.6, peak: b - hw, eave: b - hw * 0.4 });
    c.windowsLit.push({ x: x + hw * 0.25, y: b - hw * 0.29, w: hw * 0.14 });
  },
});
definePiece('boat', {
  layer: 'back',
  paint(g, it, c) {
    const { P, rnd } = c,
      x = c.X(it.x),
      w = (it.w ?? 170) * c.S,
      b = (c.waterY != null && c.waterY < c.GY ? c.waterY : c.GY) + 6,
      col = it.color ?? P.wood;
    wash(
      g,
      [
        { x: x - w / 2, y: b - 34, v: 0.03 },
        { x: x + w / 2, y: b - 38, v: 0.03 },
        { x: x + w * 0.36, y: b, v: 0.05 },
        { x: x - w * 0.36, y: b, v: 0.05 },
      ],
      col,
      rnd,
      { layers: 12, alpha: 0.1, under: 0.8, v: 0.04 },
    );
    line(g, x - w / 2 + 6, b - 30, x + w / 2 - 6, b - 34, darken(col, 0.6), 2, 0.8);
    if (it.mast !== false) {
      line(g, x, b - 34, x, b - 160 * c.S, darken(col, 0.8), 4, 1);
      flat(
        g,
        [
          { x: x + 3, y: b - 155 * c.S, v: 0.04 },
          { x: x + 70 * c.S, y: b - 60 * c.S, v: 0.06 },
          { x: x + 3, y: b - 50 * c.S, v: 0.04 },
        ],
        it.sail ?? '#efe3c8',
        rnd,
        { under: 0.85 },
      );
    }
  },
});
definePiece('flag', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x),
      h = (it.h ?? 170) * c.S,
      col = it.color ?? c.P.cloth2;
    line(g, x, c.GY, x, c.GY - h, c.P.wood, 3.4, 1);
    flat(
      g,
      [
        { x, y: c.GY - h, v: 0.04 },
        { x: x + 70 * c.S, y: c.GY - h + 16, v: 0.08 },
        { x, y: c.GY - h + 34, v: 0.04 },
      ],
      col,
      c.rnd,
      { under: 0.85 },
    );
    g.fillStyle = c.P.gold;
    g.beginPath();
    g.arc(x, c.GY - h - 3, 4, 0, 7);
    g.fill();
  },
});
definePiece('fire', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x);
    c.lights.push({ x, y: c.GY - 30, r: 320, kind: 'fire', color: it.light });
    c.flames.push({ x, y: c.GY - 10, s: it.s ?? 1, fire: true });
    c.fires.push({ x, y: c.GY });
  },
});

/** The pieces that ship with Bhava (a background-thread bake knows these; your own pieces bake on the page). */
export const BUILTIN_PIECES = new Set(Object.keys(PIECES));
