// Bhava World: time of day, weather and light. Advances the clock, eases the weather in, picks the
// sky and ambient light colours, throws lightning, and keeps track of how wet, snowy and fire-lit the
// world is. No drawing: the renderer reads `look` and `G`.
import { clamp, smooth, mix, mul, lum, r2h } from './paint.js';
import { realmKeys } from './realms.js';

/** Sky keys through the day: [hour, top of sky, bottom of sky, ambient light]. A place can give its own as sky.keys. */
export const SKY = [
  [0, '#0a1430', '#1e2a4e', '#46549a'],
  [4.6, '#121c40', '#363a64', '#525a94'],
  [5.8, '#4a5a8a', '#e0a088', '#b89aa8'],
  [6.8, '#86a6cc', '#f6cf9e', '#ffd8b8'],
  [9, '#8cb6dc', '#e6eef0', '#fff6ea'],
  [12.5, '#6ea6da', '#d8eaf4', '#ffffff'],
  [16.5, '#86acd2', '#f0deb8', '#fff0dc'],
  [18.3, '#6a6a9a', '#f2a070', '#f6b48c'],
  [19.3, '#2e3462', '#8a5c78', '#9888b0'],
  [20.5, '#121a3c', '#2a3258', '#4e5a98'],
  [24, '#0a1430', '#1e2a4e', '#46549a'],
];
export function skyAt(h, keys) {
  keys = keys || SKY;
  h = ((h % 24) + 24) % 24;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (h >= a[0] && h <= b[0]) { const t = (h - a[0]) / (b[0] - a[0] || 1); return [1, 2, 3].map((k) => mix(a[k], b[k], t)); }
  }
  return keys[0].slice(1);
}

/** Weather presets: how much cloud, rain, snow, fog, heat and storm each one eases towards. */
export const WEATHER = {
  clear: { cloud: 0.1 },
  cloudy: { cloud: 0.75 },
  rain: { cloud: 0.85, rain: 0.6 },
  storm: { cloud: 1, rain: 1, storm: 1 },
  snow: { cloud: 0.7, snow: 0.85 },
  fog: { cloud: 0.45, fog: 0.85 },
  heat: { cloud: 0, heat: 1 },
};
const CALM = { cloud: 0, rain: 0, snow: 0, fog: 0, heat: 0, storm: 0 };

/** Sun and moon at hour h, on a screen W wide with the ground at GY. */
export function sunAt(h, W, GY) {
  const day = h >= 6 && h <= 19, df = (h - 6) / 13, nf = ((h - 19 + 24) % 24) / 11;
  const sunAlt = day ? Math.sin(Math.PI * df) : -Math.sin(Math.PI * nf) * 0.5, moonAlt = day ? 0 : Math.sin(Math.PI * nf);
  return {
    sunAlt, moonAlt, dayness: smooth(-0.12, 0.22, sunAlt),
    sx: W * (0.06 + 0.88 * df), sy: GY - 150 - (GY - 260) * Math.max(sunAlt, -0.3),
    mx: W * (0.06 + 0.88 * nf), my: GY - 150 - (GY - 270) * moonAlt,
  };
}

export class Atmosphere {
  constructor(world, opts = {}) {
    this.world = world;
    this.hour = opts.time ?? 9;
    this.dayRun = false; // when true the clock runs: a whole day in daySeconds
    this.daySeconds = 150;
    this.windBase = opts.wind ?? 0.2;
    this.weather = 'clear';
    this.env = { cloud: 0.1, rain: 0, snow: 0, fog: 0, heat: 0, storm: 0 }; // eased towards WEATHER[weather]
    // ground and fire state: wetness, snow cover, wet / snowy treetops, fire strength, lightning
    this.G = { wet: 0, snowCover: 0, canopyWet: 0, canopySnow: 0, fire: 1, flash: 0, nextBolt: 2, bolt: null, boltT: 0 };
    this.look = null; // this frame's { S sun, top, bot sky colours, amb, ambIn ambient light, wind, outdoor }
  }

  setWeather(k, instant) { this.weather = k; if (instant) Object.assign(this.env, CALM, WEATHER[k]); }
  /** A new place starts dry and without snow. */
  resetGround() { Object.assign(this.G, { wet: 0, snowCover: 0, canopyWet: 0, canopySnow: 0 }); }

  update(dt) {
    const w = this.world, env = this.env, G = this.G, W = w.W, GY = w.GY, R = w.R, place = w.place;
    if (this.dayRun) this.hour = (this.hour + (dt * 24) / this.daySeconds) % 24;
    const tgt = { ...CALM, ...WEATHER[this.weather] };
    for (const k in env) env[k] += (tgt[k] - env[k]) * Math.min(1, dt * 0.6);
    const wind = this.windBase + env.storm * 0.7;

    // sky and ambient light: the day's keys, greyed by cloud, darkened by storm, whitened by fog
    const S = sunAt(this.hour, W, GY), sky = place.sky || {};
    const [t0, b0, a0] = skyAt(this.hour, realmKeys(place)), gL = lum(a0), gr3 = (r, g, b) => r2h([r * gL, g * gL, b * gL]);
    let top = mix(t0, gr3(150, 158, 168), env.cloud * 0.7), bot = mix(b0, gr3(200, 204, 208), env.cloud * 0.65);
    top = mix(top, gr3(60, 66, 80), env.storm * 0.55);
    bot = mix(bot, gr3(110, 116, 128), env.storm * 0.5);
    top = mix(top, gr3(215, 220, 222), env.fog * 0.5);
    bot = mix(bot, gr3(225, 228, 228), env.fog * 0.7);
    if (sky.tint) { top = mix(top, sky.tint, sky.amount ?? 0.25); bot = mix(bot, sky.tint, (sky.amount ?? 0.25) * 0.7); }
    let amb = mix(a0, gr3(219, 224, 235), env.cloud * 0.45);
    amb = mix(amb, '#5a6070', env.storm * 0.3 * S.dayness);
    amb = mix(amb, '#fff3da', env.heat * 0.5 * S.dayness);
    const lt = place.light || {};
    if (lt.tint) amb = mix(amb, lt.tint, lt.amount ?? 0.2);
    if (G.flash > 0) amb = mix(amb, '#ffffff', clamp(G.flash, 0, 1));
    const k = lt.interior ?? 0.58, ambIn = mul(amb, [k * 1.03, k * 0.95, k * 0.86]);

    // lightning
    if (env.storm > 0.5) {
      G.nextBolt -= dt;
      if (G.nextBolt <= 0) {
        const x0 = W * (0.1 + R() * 0.8), pts = [[x0, 0]];
        let x = x0, y = 0;
        while (y < GY - 240) { y += 25 + R() * 35; x += (R() - 0.5) * 60; pts.push([x, y]); }
        G.bolt = pts; G.boltT = 0.28; G.flash = 1.2; G.nextBolt = 3 + R() * 5;
        w.onlightning && w.onlightning(x + w.cam.x);
      }
    }
    G.flash = Math.max(0, G.flash - dt * (G.flash > 0.6 ? 2 : 3.2));
    G.boltT -= dt;

    // the ground gets wet and dries, snow settles and melts, rain damps the fire
    G.wet = clamp(G.wet + dt * (env.rain * 0.12 - 0.018 * (0.3 + S.dayness + env.heat * 2)), 0, 1);
    G.snowCover = clamp(G.snowCover + dt * (env.snow * 0.05 - (env.rain * 0.05 + (1 - env.snow) * 0.012 * (0.4 + S.dayness) + env.heat * 0.1)), 0, 1);
    G.canopyWet = clamp(G.canopyWet + dt * (env.rain > 0.05 ? 0.5 : -0.05), 0, 1);
    G.canopySnow = clamp(G.canopySnow + dt * (env.snow * 0.04 - (1 - env.snow) * 0.02 - env.rain * 0.05), 0, 1);
    G.fire += (clamp(1 - env.rain * 0.65 - env.snow * 0.15, 0.25, 1) - G.fire) * dt * 0.8;

    this.look = { S, top, bot, amb, ambIn, wind, outdoor: place.kind !== 'indoor' };
    return wind;
  }
}
