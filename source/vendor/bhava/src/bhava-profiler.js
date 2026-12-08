/*!
 * Bhava Profiler: an on-screen panel with the numbers that matter for smoothness.
 *
 *   import { showProfiler } from 'bhava-js';
 *   showProfiler();                    // top-left panel, refreshed 4 times a second
 *   showProfiler({ key: 'F2', corner: 'top-right' }); // F2 shows and hides it
 *   hideProfiler();
 *   profilerText();                    // the same numbers as text (for logs and tests)
 *   showProfiler({ stats: new Stats() }); // also feed a stats.js graph (mrdoob/stats.js), if you use it
 *
 * It shows: frames per second, frame time (average and the slowest 5 %) against the budget, how
 * much of the frame Bhava's own work takes and where (world, characters, fighters, crowd), the
 * quality level and why, characters drawn / skipped / off screen, memory by kind against the
 * budget, page heap and DOM nodes. It reads numbers the parts keep anyway, so it costs almost
 * nothing, and nothing at all when hidden.
 */
import { frame } from './bhava-frame.js';
import { memory } from './bhava-memory.js';
import { quality } from './bhava-quality.js';

let panel = null, timer = 0, keyOff = null, statsOff = null, statsDom = null;
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

function counts() {
  const c = { updated: 0, skipped: 0, offscreen: 0, characters: 0 };
  for (const s of frame.systems) {
    const st = s.stage;
    if (!st || !st.counts) continue;
    c.updated += st.counts.updated; c.skipped += st.counts.skipped; c.offscreen += st.counts.offscreen; c.characters += st.actors.length;
  }
  return c;
}

/** The profiler's numbers as an object. */
export function profilerData() {
  const s = frame.stats;
  const heap = typeof performance !== 'undefined' && performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
  return {
    fps: s.fps, frameMs: s.frameMs, p95Ms: s.p95Ms, budgetMs: frame.budgetMs, workMs: s.workMs,
    sections: { ...s.sections }, systems: { ...s.systems },
    quality: { mode: quality.mode, level: quality.level, reason: quality.reason },
    characters: counts(), memory: memory.report(), heapMB: heap,
    nodes: typeof document !== 'undefined' ? document.getElementsByTagName('*').length : 0,
  };
}

/** The profiler's numbers as text. */
export function profilerText() {
  const d = profilerData();
  const bar = (v, max, n = 16) => { const k = Math.max(0, Math.min(n, Math.round((v / max) * n))); return '█'.repeat(k) + '░'.repeat(n - k); };
  const L = [];
  L.push(`${Math.round(d.fps)} fps   ${f1(d.frameMs)} ms  (slowest 5%: ${f1(d.p95Ms)})`);
  L.push(`${bar(d.frameMs, d.budgetMs * 2)} budget ${f1(d.budgetMs)} ms`);
  L.push(`Bhava work ${f1(d.workMs)} ms`);
  for (const k in d.sections) if (d.sections[k] > 0.05) L.push(`  ${k.padEnd(12)} ${f1(d.sections[k]).padStart(5)} ms`);
  L.push(`quality ${d.quality.level}${d.quality.mode === 'auto' ? '' : ' (pinned)'} · ${d.quality.reason}`);
  const c = d.characters;
  if (c.characters) L.push(`characters ${c.characters}: drawn ${c.updated} · skipped ${c.skipped} · off screen ${c.offscreen}`);
  const m = d.memory;
  L.push(`memory ${f1(m.totalMB)} / ${m.budgetMB} MB${m.freedMB ? ` (freed ${f1(m.freedMB)})` : ''}`);
  for (const k of Object.keys(m.kinds).sort((a, b) => m.kinds[b].MB - m.kinds[a].MB)) L.push(`  ${k.padEnd(16)} ${String(m.kinds[k].count).padStart(3)} × ${f1(m.kinds[k].MB).padStart(6)} MB`);
  L.push(`${d.heapMB != null ? `heap ${f1(d.heapMB)} MB · ` : ''}DOM nodes ${d.nodes}`);
  return L.join('\n');
}

/** Show the panel. opts { corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right', key, parent } */
export function showProfiler(opts = {}) {
  if (opts.key && !keyOff && typeof addEventListener !== 'undefined') {
    const k = (e) => { if (e.key === opts.key) toggleProfiler({ ...opts, key: null }); };
    addEventListener('keydown', k); keyOff = () => removeEventListener('keydown', k);
  }
  if (panel) return panel;
  if (opts.stats && opts.stats.update) {
    // stats.js draws the fps and frame-time graphs; Bhava's own numbers stay in the panel below it
    statsDom = opts.stats.dom || opts.stats.domElement;
    if (statsDom) { (opts.parent || document.body).appendChild(statsDom); }
    statsOff = frame.on('frame', () => opts.stats.update());
  }
  panel = document.createElement('pre');
  const [v, h] = (opts.corner || 'top-left').split('-');
  panel.className = 'bhava-profiler';
  const off = statsDom ? 56 : 8; // under a stats.js graph
  panel.style.cssText = `position:fixed;${v}:${v === 'top' ? off : 8}px;${h}:8px;z-index:99999;margin:0;padding:8px 10px;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#f4ecd8;background:rgba(24,18,12,.82);border-radius:8px;pointer-events:none;white-space:pre;max-width:46ch`;
  (opts.parent || document.body).appendChild(panel);
  const draw = () => { if (panel) panel.textContent = profilerText(); };
  draw(); timer = setInterval(draw, 250);
  return panel;
}
export function hideProfiler() {
  clearInterval(timer); timer = 0; if (panel) panel.remove(); panel = null;
  if (statsOff) { statsOff(); statsOff = null; } if (statsDom) { statsDom.remove(); statsDom = null; }
}
export function toggleProfiler(opts) { if (panel) hideProfiler(); else showProfiler(opts); }
