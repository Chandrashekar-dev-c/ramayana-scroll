/*!
 * Bhava Add-ons: one known way to extend Bhava, instead of files quietly patching each other.
 *
 *   import { defineAddon, use, hooks } from 'bhava-js';
 *
 *   export const sparkles = defineAddon({
 *     name: 'sparkles',
 *     requires: ['angles'],                       // other add-ons that must be in first
 *     install(api, opts) {
 *       api.on('figure:update', (fig, t, dt) => { ... });       // known hooks (list below)
 *       api.extend(Figure, { sparkle() { ... } });              // new methods (a clash is an error)
 *       api.wrap(Arena, 'render', (render) => function (dt) {   // change a method, on record
 *         const r = render.call(this, dt); ...; return r;
 *       });
 *       return () => { ... };                                   // optional extra clean-up
 *     },
 *   });
 *   use(sparkles, { colour: 'gold' });
 *   addons.list();      // [{ name, wraps: ['Arena.render'], extends: [...], hooks: [...] }]
 *   remove('sparkles'); // takes its hooks, methods and wraps back out (last in, first out)
 *
 * Known hooks (core code calls them; each costs nothing when no add-on listens):
 *   stage:create (stage)            stage:tick (stage, dt)           stage:destroy (stage)
 *   figure:build (fig)              figure:update (fig, t, dt)       figure:destroy (fig)
 *   arena:create (arena)            actor:add (actor, arena, opts, spec)  actor:remove (actor, arena)
 *   arena:destroy (arena)           world:create (world)             world:place (world, place)
 *   world:update (world, dt)        world:destroy (world)
 * Add-ons may call hooks.emit('their-own:event', ...) for each other.
 *
 * The add-ons that ship with Bhava are written this way too: 'angles', 'combat', 'actor-drawn',
 * 'actor-gl'. One shared registry per page, even when Bhava is bundled more than once.
 */

class Hooks {
  constructor() { this.map = Object.create(null); this.has = Object.create(null); }
  on(name, fn, owner = null) {
    (this.map[name] ||= []).push({ fn, owner });
    this.has[name] = true;
    return () => this.off(name, fn);
  }
  off(name, fn) {
    const l = this.map[name]; if (!l) return;
    this.map[name] = l.filter((h) => h.fn !== fn);
    this.has[name] = this.map[name].length > 0;
  }
  /** call every listener of name with args */
  emit(name, a, b, c, d) {
    if (!this.has[name]) return;
    for (const h of this.map[name].slice()) h.fn(a, b, c, d);
  }
  names() { return Object.keys(this.map).filter((k) => this.has[k]); }
}

const G = typeof globalThis !== 'undefined' ? globalThis : window;
const R = G.__bhavaAddons || (G.__bhavaAddons = { hooks: new Hooks(), installed: new Map(), defs: new Map() });
/** The shared hook registry. */
export const hooks = R.hooks;

const cname = (C) => (C && (C.bhavaName || (C.constructor && C.constructor.bhavaName) || C.name || (C.constructor && C.constructor.name))) || '?';
const protoOf = (C) => (typeof C === 'function' ? C.prototype : C);

/** Describe an add-on. install(api, opts) does the work; it may return a clean-up function. */
export function defineAddon(def) {
  if (!def || !def.name || typeof def.install !== 'function') throw new Error('BhavaAddons: defineAddon needs { name, install }');
  const a = { requires: [], ...def };
  R.defs.set(a.name, a);
  return a;
}

/** Install an add-on (an object from defineAddon, or the name of a defined one). Installing twice does nothing. */
export function use(addon, opts = {}) {
  const def = typeof addon === 'string' ? R.defs.get(addon) : addon;
  if (!def) throw new Error('BhavaAddons: unknown add-on ' + addon);
  if (R.installed.has(def.name)) return R.installed.get(def.name).api;
  for (const r of def.requires) if (!R.installed.has(r)) {
    if (R.defs.has(r)) use(r); else throw new Error(`BhavaAddons: '${def.name}' needs '${r}' first`);
  }
  const rec = { def, opts, undo: [], wraps: [], extends: [], hooks: [], api: null };
  const api = {
    name: def.name,
    on(name, fn) { const off = hooks.on(name, fn, def.name); rec.hooks.push(name); rec.undo.push(off); return off; },
    emit: (...a) => hooks.emit(...a),
    /** add new methods/getters; a name that is already there is an error unless { override: true } */
    extend(C, methods, { override = false } = {}) {
      const P = protoOf(C);
      for (const k of Object.getOwnPropertyNames(methods)) {
        const had = Object.getOwnPropertyDescriptor(P, k);
        if (had && !override) throw new Error(`BhavaAddons: '${def.name}' would replace ${cname(C)}.${k} (use wrap, or { override: true })`);
        Object.defineProperty(P, k, { ...Object.getOwnPropertyDescriptor(methods, k), configurable: true, enumerable: false });
        rec.extends.push(cname(C) + '.' + k);
        rec.undo.push(() => { if (had) Object.defineProperty(P, k, had); else delete P[k]; });
      }
    },
    /** a stand-in for C.prototype: reading works as usual, and every method set on it is recorded
     *  (a new one as extend, a replaced one as an override) so remove() can put things back */
    proto(C) {
      const P = protoOf(C);
      return new Proxy(P, {
        set(_, k, v) {
          const had = Object.getOwnPropertyDescriptor(P, k);
          P[k] = v;
          rec.extends.push(cname(C) + '.' + String(k) + (had ? ' (replaced)' : ''));
          rec.undo.push(() => { if (had) Object.defineProperty(P, k, had); else delete P[k]; });
          return true;
        },
      });
    },
    /** replace C.prototype[k] with make(original); the original is put back on remove */
    wrap(C, k, make) {
      const P = protoOf(C), orig = P[k];
      if (typeof orig !== 'function') throw new Error(`BhavaAddons: ${cname(C)}.${k} is not a method`);
      const w = make(orig);
      w.__bhavaWrap = { addon: def.name, orig };
      P[k] = w;
      rec.wraps.push(cname(C) + '.' + k);
      rec.undo.push(() => {
        if (P[k] === w) P[k] = orig;
        else { // wrapped again since: take this layer out of the chain
          for (let f = P[k]; f && f.__bhavaWrap; f = f.__bhavaWrap.orig) if (f.__bhavaWrap.orig === w) { f.__bhavaWrap.orig = orig; break; }
        }
      });
    },
  };
  rec.api = api;
  R.installed.set(def.name, rec);
  try {
    const clean = def.install(api, opts);
    if (typeof clean === 'function') rec.undo.push(clean);
  } catch (e) { remove(def.name); throw e; }
  hooks.emit('addon:installed', def.name);
  return api;
}

/** Take an add-on back out: its hooks, methods and wraps, last in first out. Add-ons that require it go first. */
export function remove(name) {
  const rec = R.installed.get(name);
  if (!rec) return false;
  for (const [n, r] of R.installed) if (n !== name && r.def.requires.includes(name)) remove(n);
  R.installed.delete(name);
  for (const u of rec.undo.reverse()) { try { u(); } catch (e) { /* already gone */ } }
  hooks.emit('addon:removed', name);
  return true;
}

export const addons = {
  /** installed add-ons and what each changed */
  list: () => [...R.installed.values()].map((r) => ({ name: r.def.name, requires: r.def.requires, hooks: [...new Set(r.hooks)], wraps: r.wraps, extends: r.extends })),
  has: (name) => R.installed.has(name),
  defined: () => [...R.defs.keys()],
  hooks: () => hooks.names(),
};
