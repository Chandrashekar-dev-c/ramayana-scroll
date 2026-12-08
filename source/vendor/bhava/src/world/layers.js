// Bhava World: the stack of layers inside your element, bottom to top:
//   0 sky canvas (sky, clouds, parallax hills, terrain, back pieces, swaying trees)
//   1 the characters' SVG stage (host)
//   2 front canvas (pieces in front of the cast: pillars, curtains, roofs)
//   3 fx canvas (shadows, wet ground, snow cover, rain, snow, smoke)
//   4 light canvas, multiplied (ambient light, light shafts, lamp and fire light)
//   5 glow canvas, screened (stars, sun and moon glow, flames, fireflies, lightning)
//   6 paper grain, multiplied
//   7 caption, clock and the stage's effects overlay (speech bubbles stay above the light)
//   8 fade

const LAYER_CSS = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';

export class Layers {
  constructor(el) {
    this.el = el;
    el.innerHTML = '';
    el.style.position = 'relative';
    el.style.isolation = 'isolate';
    el.style.overflow = 'hidden';
    const mk = (tag, z, extra = '') => {
      const e = document.createElement(tag);
      e.style.cssText = `${LAYER_CSS}z-index:${z};${extra}`;
      el.appendChild(e);
      return e;
    };
    this.cv = { sky: mk('canvas', 0) };
    this.host = document.createElement('div');
    this.host.style.cssText = 'position:relative;z-index:1';
    el.appendChild(this.host);
    this.cv.front = mk('canvas', 2);
    this.cv.fx = mk('canvas', 3);
    this.cv.light = mk('canvas', 4, 'mix-blend-mode:multiply');
    this.cv.glow = mk('canvas', 5, 'mix-blend-mode:screen');
    this.grainEl = mk('div', 6, 'mix-blend-mode:multiply;opacity:.22');
    this.fadeEl = mk('div', 8, 'background:#1b1510;opacity:0');
    this.capEl = mk('div', 7, 'inset:auto;top:8px;left:10px;right:80px;height:auto;color:#fff8e8;text-shadow:0 1px 6px rgba(0,0,0,.65)');
    this.clockEl = mk('div', 7, 'inset:auto;top:8px;right:10px;width:auto;height:auto;font:600 12px system-ui;color:#fff8e8;background:rgba(0,0,0,.3);padding:3px 8px;border-radius:999px');
    this.cx = {};
    for (const k in this.cv) this.cx[k] = this.cv[k].getContext('2d');
    this.K = 1;
  }

  /** Put the stage's effects layer (speech bubbles, emotes) in an SVG above the lighting. */
  addOverlay(stage, W, H) {
    const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ov.setAttribute('viewBox', `0 0 ${W} ${H}`);
    ov.style.cssText = LAYER_CSS + 'z-index:7;overflow:hidden';
    this.el.appendChild(ov);
    ov.appendChild(stage.layers.fx);
    this.overlay = ov;
  }

  /** Match the canvases to the element's size. maxDpr caps the pixel density. Returns K, canvas pixels per world unit. */
  size(W, maxDpr = 1.5) {
    const r = this.host.getBoundingClientRect();
    this.DPR = Math.min(devicePixelRatio || 1, maxDpr, globalThis.__bhavaMaxDpr || Infinity); // a phone preview can cap it
    for (const k in this.cv) {
      this.cv[k].width = Math.max(2, Math.round(r.width * this.DPR));
      this.cv[k].height = Math.max(2, Math.round(r.height * this.DPR));
    }
    this.K = this.cv.fx.width / W;
    return this.K;
  }

  /** Paper grain: a 200px noise tile. */
  grain() {
    const c = document.createElement('canvas');
    c.width = c.height = 200;
    const g = c.getContext('2d'), d = g.createImageData(200, 200);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 205 + Math.random() * 50;
      d.data[i] = v; d.data[i + 1] = v * 0.98; d.data[i + 2] = v * 0.93; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    this.grainEl.style.background = `url(${c.toDataURL()})`;
  }

  caption(title, sub = '') {
    const b = document.createElement('b'), s = document.createElement('span');
    b.style.cssText = 'display:block;font:700 clamp(16px,3.4vw,22px) Kalam,Georgia,serif';
    s.style.fontSize = '12px';
    b.innerHTML = title || ''; s.innerHTML = sub || '';
    this.capEl.replaceChildren(b, s);
  }

  clock(text) { if (text !== this._clock) { this._clock = text; this.clockEl.textContent = text; } }

  destroy() { this.el.innerHTML = ''; }
}
