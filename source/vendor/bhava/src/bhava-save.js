/*!
 * Bhava Save: characters and fights as plain JSON, to save a game and load it again.
 *
 *   const json = figure.toJSON();                 // { type: 'figure', spec, x, y, facing, scale, emotion, pose }
 *   const f = figureFromJSON(stage, json);        // the same character, standing where it stood
 *   const save = arena.save();                    // every fighter: who, where, team, health, brain
 *   arena.load(save);                             // clears the arena and puts them back
 *   localStorage.setItem('slot1', JSON.stringify(world.save()));   // the painted world: bhava-js/world
 *
 * Only what a game needs to carry on is saved (who, where, how they feel, what they hold), not every
 * tween in flight: a loaded character settles into its saved emotion and pose in a moment.
 * Written as an add-on (bhava-addons.js): it adds Figure.toJSON, Arena.save and Arena.load.
 */
import { Figure } from './bhava-figure.js';
import { Arena } from './bhava-actor.js';
import { defineAddon, use } from './bhava-addons.js';

export const SAVE_VERSION = 1;
const r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);

/** A Figure as JSON. */
export function figureToJSON(f) {
  return {
    type: 'figure', version: SAVE_VERSION,
    id: f._specId ?? null,
    spec: f.toSpec(),
    x: r2(f.x), y: r2(f.y), facing: f.facing, scale: r2(f.scale),
    emotion: f.mixWeights ? { ...f.mixWeights } : f.current ? { [f.current]: 1 } : null,
    pose: f.currentPose && f.currentPose !== 'stand' ? f.currentPose : null,
    angle: f.angleMode === 'auto' ? 'auto' : f.angle ?? null,
  };
}

/** Make the Figure a JSON describes (from figureToJSON) on a stage. */
export function figureFromJSON(stage, j, opts = {}) {
  if (!j || j.type !== 'figure') throw new Error('BhavaSave: not a figure');
  const spec = j.id && !opts.fullSpec ? j.id : j.spec;
  const f = new Figure(stage, spec, { x: j.x, scale: j.scale, ...opts });
  if (j.y != null) f.y = j.y;
  if (j.facing && f.face) f.face(j.facing);
  if (j.pose) f.pose(j.pose, { duration: 0.01 });
  if (j.emotion) f.mix(j.emotion, { duration: 0.01 });
  if (j.angle === 'auto') f.angleMode = 'auto';
  else if (typeof j.angle === 'number' && f.setAngle) f.setAngle(j.angle);
  return f;
}

/** An Arena's fighters as JSON. */
export function arenaToJSON(arena) {
  return {
    type: 'arena', version: SAVE_VERSION,
    actors: arena.actors.filter((a) => !a._gone).map((a) => {
      const o = a._saveOpts || {};
      return {
        spec: o.spec ?? a.spec.name, x: r2(a.x), z: r2(a.z), lane: a.lane, facing: a.facing, team: a.team,
        hp: r2(a.hp), maxHp: a.maxHp, brain: o.brain ?? null, look: a.look ?? null, scale: r2(a.scale),
        emotion: a.emoW ? { ...a.emoW } : null,
      };
    }),
    light: arena.light ? { ...arena.light } : null,
  };
}

/** Put an Arena's fighters back from arenaToJSON (clears it first). Returns the actors. */
export function arenaFromJSON(arena, j) {
  if (!j || j.type !== 'arena') throw new Error('BhavaSave: not an arena');
  arena.clear();
  if (j.light && arena.setLight) arena.setLight(j.light);
  return j.actors.map((s) => {
    const a = arena.add(s.spec, { x: s.x, z: s.z, lane: s.lane, facing: s.facing, team: s.team, hp: s.maxHp, brain: s.brain ?? undefined, look: s.look ?? undefined, scale: s.scale });
    a.hp = s.hp;
    if (s.emotion && a.mix) a.mix(s.emotion);
    return a;
  });
}

use(defineAddon({
  name: 'save',
  install(api) {
    // remember what each fighter was made from (a brain is a function; its name is what is saved)
    api.on('actor:add', (a, arena, opts, spec) => {
      a._saveOpts = { spec: spec ?? a.spec.name, brain: typeof opts.brain === 'string' ? opts.brain : null };
    });
    api.on('figure:build', (f) => { const s = f.opts && f.opts.specIn; if (typeof s === 'string') f._specId = s; });
    api.extend(Figure, { toJSON() { return figureToJSON(this); } });
    api.extend(Arena, { save() { return arenaToJSON(this); }, load(j) { return arenaFromJSON(this, j); } });
  },
}));
