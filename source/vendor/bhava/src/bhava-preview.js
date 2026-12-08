/*!
 * Bhava phone preview: see your scene at a phone's screen size, with its pixel ratio cap, at the
 * quality a phone would get, and optionally with a slower processor, while you build on a desktop.
 *
 *   const pv = new PhonePreview(document.getElementById('scene'), { device: 'pixel-7', slow: 2 });
 *   pv.setDevice('iphone-se'); pv.rotate(); pv.setSlow(3);   // 3 = a processor about three times slower
 *   pv.stats   // { fps, frameMs, quality, device, width, height }
 *   pv.destroy();                                         // the element is put back as it was
 *
 * The element is sized to the device's screen in CSS pixels and scaled down to fit its old place.
 * Bhava stages and worlds inside notice the new size by themselves.
 */
import { frame } from './bhava-frame.js';
import { quality } from './bhava-quality.js';

/** screen sizes in CSS pixels (landscape), device pixel ratio, and how much slower than a desktop they run */
export const DEVICES = {
  'iphone-se':   { name: 'iPhone SE', w: 667, h: 375, dpr: 2, cpu: 2.5 },
  'iphone-15':   { name: 'iPhone 15', w: 852, h: 393, dpr: 3, cpu: 1.6 },
  'pixel-7':     { name: 'Pixel 7', w: 915, h: 412, dpr: 2.6, cpu: 2 },
  'budget-android': { name: 'Budget Android', w: 800, h: 360, dpr: 2, cpu: 4 },
  'ipad':        { name: 'iPad', w: 1180, h: 820, dpr: 2, cpu: 1.5 },
};
export function defineDevice(id, spec) { DEVICES[id] = spec; return spec; }

export class PhonePreview {
  constructor(el, { device = 'iphone-15', landscape = true, slow = 1, frameColor = '#1b1510', fit = true } = {}) {
    this.el = el; this.landscape = landscape; this.slow = slow; this.fit = fit;
    this._saved = { style: el.getAttribute('style') || '', parent: el.parentNode, next: el.nextSibling };
    // the phone body
    this.body = document.createElement('div');
    this.body.className = 'bhava-phone';
    this.body.style.cssText = `display:inline-block;padding:14px;border-radius:30px;background:${frameColor};box-shadow:0 8px 30px rgba(0,0,0,.3);transform-origin:0 0;position:relative`;
    this.wrap = document.createElement('div'); this.wrap.style.cssText = 'position:relative;overflow:hidden';
    this.box = document.createElement('div'); this.box.style.cssText = 'position:relative;overflow:hidden;border-radius:16px;background:#000';
    el.parentNode.insertBefore(this.wrap, el); this.wrap.appendChild(this.body); this.body.appendChild(this.box); this.box.appendChild(el);
    this.label = document.createElement('div'); this.label.style.cssText = 'position:absolute;left:18px;bottom:-1px;font:600 10px system-ui;color:#cbb;letter-spacing:.04em';
    this.body.appendChild(this.label);
    this._t = []; this._last = 0;
    this._burn = { name: 'phone-preview', update: () => this._tick() };
    frame.add(this._burn);
    this._raf = requestAnimationFrame(this._loop = (t) => { if (this._last) this._t.push(t - this._last); if (this._t.length > 60) this._t.shift(); this._last = t; this._raf = requestAnimationFrame(this._loop); });
    this._prevDpr = window.__bhavaMaxDpr;
    this.setDevice(device);
  }
  /** frame work done this frame, measured, then repeated (slow - 1) times as busy waiting */
  _tick() {
    if (this.slow <= 1) return;
    const work = Math.min(40, frame.stats?.workMs || 4) * (this.slow - 1), end = performance.now() + work;
    while (performance.now() < end) { /* a slower phone */ }
  }
  setDevice(id) {
    const D = DEVICES[id] || DEVICES['iphone-15']; this.device = id; this.D = D;
    const w = this.landscape ? D.w : D.h, h = this.landscape ? D.h : D.w;
    this.el.style.width = w + 'px'; this.el.style.height = h + 'px'; this.el.style.maxWidth = 'none';
    this.box.style.width = w + 'px'; this.box.style.height = h + 'px';
    window.__bhavaMaxDpr = D.dpr; // stages and worlds that read it cap their canvases like the phone would
    if (this.slow !== 1 || this._autoSlow) this.slow = this._autoSlow ? D.cpu : this.slow;
    this._fitNow();
    this.label.textContent = `${D.name} · ${w}×${h}`;
    dispatchEvent(new Event('resize'));
    return this;
  }
  rotate() { this.landscape = !this.landscape; return this.setDevice(this.device); }
  /** k: how many times slower than this computer (1 = as is); 'device' = the device's own guess */
  setSlow(k) { this._autoSlow = k === 'device'; this.slow = k === 'device' ? this.D.cpu : Math.max(1, +k || 1); return this; }
  _fitNow() {
    const avail = this.wrap.parentNode ? this.wrap.parentNode.clientWidth : innerWidth;
    const total = parseFloat(this.box.style.width) + 28, k = this.fit ? Math.min(1, avail / total) : 1;
    this.body.style.transform = k < 1 ? `scale(${k})` : '';
    this.wrap.style.height = (parseFloat(this.box.style.height) + 28) * k + 'px';
  }
  get stats() {
    const a = this._t.length ? this._t.reduce((s, v) => s + v, 0) / this._t.length : 16.7;
    return { fps: Math.round(1000 / a), frameMs: +a.toFixed(1), quality: quality.level, device: this.D.name, width: parseFloat(this.box.style.width), height: parseFloat(this.box.style.height), slow: this.slow };
  }
  destroy() {
    cancelAnimationFrame(this._raf); frame.remove(this._burn);
    const s = this._saved; this.el.setAttribute('style', s.style);
    s.parent.insertBefore(this.el, this.wrap); this.wrap.remove();
    window.__bhavaMaxDpr = this._prevDpr;
    dispatchEvent(new Event('resize'));
  }
}
