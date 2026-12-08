// Type declarations for bhava-js. The library is plain JavaScript; these describe its public API.
// Anything not listed here still works: most option objects accept more keys than are named.

/* ───────────── shared ───────────── */
export type Rasa = 'shringara' | 'hasya' | 'karuna' | 'raudra' | 'veera' | 'bhayanaka' | 'bibhatsa' | 'adbhuta' | 'shanta';
export type Shade = 'harsha' | 'garva' | 'vrida' | 'chinta' | 'vishada' | 'nirveda' | 'glani' | 'shanka' | 'smriti' | 'autsukya' | 'amarsha' | 'dhriti' | 'moha' | 'vitarka' | 'avega' | 'dainya';
/** a rasa, a shade, an English alias ('joy', 'anger', ...) or a preset you defined */
export type Emotion = Rasa | Shade | (string & {});
export type EmotionMix = Partial<Record<Emotion, number>>;
export type Facing = 1 | -1;
export type Off = () => void;
type Listener<T = any> = (e: T) => void;

export interface Emitter {
  on(event: string, fn: Listener): Off;
  emit(event: string, data?: any): void;
}

export const VERSION: string;
export const gsap: any;
export function wait(seconds: number): Promise<void>;
export function clamp(v: number, a: number, b: number): number;
export function lerp(a: number, b: number, t: number): number;
export function approach(v: number, target: number, rate: number, dt: number): number;
export function el(tag: string, attrs?: Record<string, any>, parent?: Element): SVGElement;
export function sequence(steps: Array<() => any | Promise<any>>): Promise<void>;
export function skipUnchangedWrites<T>(fn: () => T): T;

/* ───────────── emotions ───────────── */
export interface PresetParams { [channel: string]: number }
export const PRESETS: Record<string, PresetParams>;
export const NEUTRAL: PresetParams;
export const RASAS: Rasa[];
export const SHADES: Shade[];
export const EXTRAS: string[];
export const EMOTION_ALIASES: Record<string, string>;
export function resolveEmotion(name: Emotion): string;
export function definePreset(name: string, params: PresetParams, opts?: { emote?: string | null; label?: string; face?: Record<string, number> }): void;
export function tunePreset(name: string, params?: PresetParams, opts?: { face?: Record<string, number>; emote?: string; label?: string }): void;
export function blendTarget(weights: EmotionMix): { out: PresetParams; [k: string]: any };

/* ───────────── stage ───────────── */
export interface StageOptions {
  width?: number; height?: number; groundY?: number; background?: string; boil?: boolean; seed?: number;
  /** false: no ticking of its own, call stage.update(dt) */
  autoRun?: boolean;
  step?: 'ones' | 'twos' | 'auto'; quality?: 'auto' | 'high';
  cull?: boolean; cullMargin?: number; offscreenRate?: number; skipUnchanged?: boolean; label?: string;
}
export class Stage implements Emitter {
  constructor(container: HTMLElement, opts?: StageOptions);
  svg: SVGSVGElement; width: number; height: number; groundY: number; time: number; paused: boolean;
  actors: Character[]; worlds: any[]; wind: number;
  view: { x: number; y: number; w: number; h: number };
  counts: { updated: number; skipped: number; offscreen: number };
  backgroundRate: number; smallRate: number; smallPx: number;
  on(event: 'tick', fn: Listener<{ time: number; dt: number }>): Off;
  on(event: string, fn: Listener): Off;
  emit(event: string, data?: any): void;
  update(dt: number): this;
  pause(): void; resume(): void; destroy(): void;
  setBoil(on: boolean): void;
  setStep(s: 'ones' | 'twos' | 'auto'): this;
  setView(x: number, y: number, w: number, h: number): void;
  toLocal(e: { clientX: number; clientY: number }): { x: number; y: number };
}

/* ───────────── characters ───────────── */
export interface Personality { expressiveness?: number; tempo?: number; energy?: number; mood?: Emotion | null; moodIntensity?: number; settle?: number; hitReaction?: Emotion }
export class Character implements Emitter {
  stage: Stage; x: number; y: number; scale: number; facing: Facing; name: string;
  personality: Required<Personality>;
  current: string | null; mixWeights?: EmotionMix;
  /** level of detail chosen by the stage: 0 full, 1 small, 2 tiny */
  lod: number; rate: number; background: boolean; offscreen: boolean;
  on(event: 'tap' | string, fn: Listener): Off;
  emit(event: string, data?: any): void;
  feel(name: Emotion, intensity?: number, opts?: object): this;
  mix(weights: EmotionMix, opts?: { duration?: number; ease?: string; stagger?: number; raw?: boolean }): this;
  react(name: Emotion, intensity?: number, opts?: object): Promise<void>;
  emote(type: string): this;
  blink(delay?: number): this;
  lookAt(x: number | null, y?: number): this;
  follow(fn: () => { x: number; y: number } | null): this;
  lookAhead(): this;
  glance(target: { x: number; y: number }, dur?: number): this;
  hit(opts?: { from?: { x: number }; x?: number; power?: number }): this;
  watch(world: any, opts?: { react?: boolean; pointer?: boolean }): this;
  hop(opts?: { height?: number; duration?: number }): Promise<void>;
  stomp(): Promise<void>; wave(side?: 'left' | 'right'): Promise<void>; nod(): Promise<void>; shakeHead(): Promise<void>; shrug(): Promise<void>;
  walkTo(x: number, opts?: { speed?: number }): Promise<void>;
  face(dir: Facing): this;
  moveTo(x: number, y: number, duration?: number): Promise<void>;
  say(text: string, opts?: { seconds?: number; [k: string]: any }): Promise<void>;
  hush(): this;
  update(t: number, dt: number): void;
  destroy(): void;
}

export interface CharacterSpec {
  name?: string; body?: Record<string, any>; palette?: Record<string, string>; parts?: Record<string, string>;
  jewellery?: string[]; pose?: string; personality?: Personality; scale?: number; custom?: PartImpl[]; angles?: object;
}
export interface PartImpl { build(fig: Figure, layers: Record<string, SVGGElement>): any; update?(fig: Figure, state: any, joints: any): void; topExtra?: number }
export interface FigureJSON { type: 'figure'; version: number; id: string | null; spec: CharacterSpec; x: number; y: number; facing: Facing; scale: number; emotion: EmotionMix | null; pose: string | null; angle: 'auto' | number | null }

export class Figure extends Character {
  constructor(stage: Stage, spec?: string | CharacterSpec, opts?: { x?: number; y?: number; scale?: number; facing?: Facing; personality?: Personality });
  metrics: { headY: number; headR: number; topY: number };
  angleMode: 'auto' | 'manual';
  currentPose: string;
  motion: { walk: number; [k: string]: number };
  pose(name: string, opts?: { duration?: number; ease?: string }): this;
  turnTo(angle: number, dir?: Facing): this;
  setAngle(angle: number): this;
  buildAngles(): this;
  jump(opts?: { height?: number; distance?: number }): Promise<void>;
  dust(opts?: { count?: number; power?: number; x?: number; y?: number }): void;
  shoot(...args: any[]): Promise<void>;
  strike(move?: string, opts?: { power?: number }): Promise<void>;
  defaultMove(): string;
  toSpec(): CharacterSpec;
  toJSON(): FigureJSON;

  // poses (bhava-poses.js)
  blendPose(weights: Record<string, number>, opts?: { only?: Record<string, 'arms' | 'legs' | 'body' | 'all'>; duration?: number; ease?: string }): Promise<void>;
  sit(opts?: { duration?: number }): Promise<void>; sitChair(opts?: { duration?: number }): Promise<void>; kneel(opts?: { duration?: number }): Promise<void>; standUp(opts?: { duration?: number }): Promise<void>;
  throw(target: { x: number; y?: number } | Figure, opts?: { object?: 'stone' | 'fruit' | 'flower' | string; speed?: number; power?: number }): Promise<Figure | null>;
  // reactions (bhava-reactions.js)
  block(on?: boolean): this;
  dodge(from?: { x: number }, opts?: { distance?: number }): Promise<this>;
  stumble(from?: { x: number }, opts?: { power?: number }): Promise<this>;
  fall(from?: { x: number }, opts?: { stayDown?: boolean }): Promise<this>;
  getUp(): Promise<this>;
  readonly isDown: boolean; readonly isBlocking: boolean;
  reach(hand: 0 | 1, target: { x: number; y: number } | Figure | (() => { x: number; y: number }) | null, opts?: { at?: 'shoulder' | 'head' | 'hand' | 'waist'; approach?: boolean }): this | Promise<this>;
  watchChar(other: Figure | null): this;
  // acting (bhava-acting.js)
  acting?: { walks?: boolean; idle?: boolean };
  lipSync(source: HTMLMediaElement | AudioNode | null): this;
  speak(text: string, opts?: { audio?: HTMLMediaElement | string; emotion?: Emotion }): Promise<void>;
  // story tools (bhava-story.js)
  hold(obj: string | Prop | ((g: SVGGElement, el: Function) => void), opts?: { hand?: 0 | 1 }): Prop;
  holding(hand?: 0 | 1): Prop | null;
  drop(hand?: 0 | 1): Prop | null;
  pickUp(p: Prop, opts?: { hand?: 0 | 1 }): Promise<Prop>;
  give(other: Figure, opts?: { hand?: 0 | 1; to?: 0 | 1; distance?: number }): Promise<Prop | null>;
}

export const CHARACTERS: Record<string, CharacterSpec>;
export function defineCharacter(id: string, spec: CharacterSpec): void;
export function resolveSpec(spec: string | CharacterSpec): any;
export const BODIES: Record<string, object>;
export const PARTS: Record<string, Record<string, PartImpl>>;
export const SLOTS: string[];
export function definePart(slot: string, name: string, impl: PartImpl): void;
export function partNames(slot: string): string[];
export function svgPart(o: { bone?: string; svg: string; x?: number; y?: number; scale?: number; rotate?: number; behind?: boolean }): PartImpl;
export const POSES: Record<string, Record<string, number | string>>;
export const POSE_BASE: Record<string, number | string>;
export function definePose(name: string, values: Record<string, number | string>): void;
export const POSES3: Record<string, Record<string, number>>;
export function definePose3(name: string, values: Record<string, number>): void;
export function defineAnglePart(slot: string, name: string, impl: object): void;
export const WEAPONS: Record<string, object>;
export const MOVES: Record<string, object>;
export function shakeStage(stage: Stage, amount?: number, duration?: number): void;

export class Cast { constructor(stage: Stage, ...args: any[]); [k: string]: any }
export class Story { constructor(...args: any[]); [k: string]: any }
export function defineRelation(type: string, map: object): void;

/* ───────────── arena (game fighters) ───────────── */
export interface ActorOptions {
  x?: number; z?: number; lane?: number; facing?: Facing; team?: string; hp?: number; scale?: number;
  brain?: 'enemy' | 'ally' | ((actor: Actor, dt: number) => void); look?: 'drawn' | 'classic';
  walkSpeed?: number; runSpeed?: number; jumpV?: number; personality?: Personality; angles?: object;
}
export class Actor {
  arena: Arena; name: string; x: number; z: number; facing: Facing; team: string; hp: number; maxHp: number; alive: boolean;
  state: string; grounded: boolean;
  ctrl: { left: number; right: number; up: number; down: number; walk: boolean };
  move(dir: -1 | 0 | 1, walk?: boolean): this; stop(): this; moveDepth(dir: -1 | 0 | 1): this;
  jump(): this; attack(): this; dodge(): this; play(clip: string): this;
  turnTo(deg: number): this; lookAt(pt: { x: number; y: number } | null): this;
  feel(name: Emotion, intensity?: number): this; mix(weights: EmotionMix): this; react(name: Emotion, intensity?: number): this;
  say(text: string, seconds?: number): this;
  takeHit(o: { from?: Actor; dmg?: number; knock?: number; [k: string]: any }): void;
}
export interface ArenaJSON { type: 'arena'; version: number; actors: object[]; light: object | null }
export interface ArenaOptions {
  groundY?: number; depth?: boolean; light?: { x?: number; y?: number; warmth?: number; strength?: number }; showHealth?: boolean;
  renderer?: 'canvas' | 'webgl'; drawHz?: number; dpr?: number; cutout?: boolean;
  /** draw fighters from pre-baked parts; unset: follows the quality level */
  parts?: boolean;
}
export class Arena {
  constructor(stage: Stage, opts?: ArenaOptions);
  stage: Stage; actors: Actor[]; time: number; drawHz: number; dprCap: number; parts: boolean; maxFx: number;
  rendererKind: 'webgl2' | 'webgl1' | 'canvas';
  stats: { fps: number; simMs: number; drawMs: number; frameMs: number };
  on(event: 'hit' | 'ko' | 'gone' | 'react' | 'quality' | 'drawUnder' | 'drawOver' | string, fn: Listener): Off;
  add(spec: string | CharacterSpec, opts?: ActorOptions): Actor;
  remove(a: Actor): void; clear(): void; destroy(): void;
  setLight(o: { x?: number; y?: number; warmth?: number; strength?: number }): this;
  setRenderer(kind: 'webgl' | 'canvas', opts?: object): this;
  bindKeys(actor: Actor, target?: EventTarget): void; unbindKeys(): void;
  modelSheet(canvas: HTMLCanvasElement, spec: string | CharacterSpec, opts?: object): void;
  frame(dt: number): void;
  save(): ArenaJSON; load(j: ArenaJSON): Actor[];
}
export const CLIPS: Record<string, object>;
export function defineClip(name: string, clip: object): void;
export const BRAINS: Record<string, (a: Actor, dt: number) => void>;

/* ───────────── crowd ───────────── */
export class CrowdMember {
  x: number; y: number; readonly scale: number;
  react(emotion: Emotion, intensity?: number, opts?: object): this; feel(emotion: Emotion, intensity?: number): this;
  walkTo(x: number, speed?: number): this; setPose(name: string): this; hop(): this; say(text: string, seconds?: number): this;
}
export class Crowd {
  constructor(stage: Stage, opts?: { contagion?: number; wander?: boolean; farScale?: number; renderer?: 'webgl' | 'canvas'; maxPages?: number });
  members: CrowdMember[]; renderer: string; readonly atlasPages: number;
  stats: { members: number; fps: number; [k: string]: number };
  add(specId: string, opts?: { x?: number; y?: number; [k: string]: any }): CrowdMember;
  remove(m: CrowdMember): void; clear(): void; destroy(): void;
  defineSpec(id: string, spec: CharacterSpec): void;
  stimulus(x: number, y: number, emotion: Emotion, intensity?: number): void;
  prewarm(emotions?: Emotion[]): void;
  trimPages(idle?: number): number;
}
export function drawSvg(ctx: CanvasRenderingContext2D, node: Element, opts?: { live?: boolean; parts?: boolean }): void;
export function drawStats(): { read: number; kept: number; hits: number; bakes: number; drawn?: number };
export function releaseDrawing(root: Element): void;
export class GLSprites { constructor(canvas: HTMLCanvasElement, opts?: object); [k: string]: any }
export function glColor(hex: string, a?: number): [number, number, number, number];

/* ───────────── frame, memory, quality, profiler ───────────── */
export interface FrameSystem { name?: string; fixed?: boolean; update(dt: number, alpha?: number): void }
export class Frame {
  systems: FrameSystem[]; time: number; count: number; budgetMs: number; fixedStep: number;
  stats: { fps: number; frameMs: number; p95Ms: number; workMs: number; sections: Record<string, number>; systems: Record<string, number> };
  add(sys: FrameSystem): FrameSystem; remove(sys: FrameSystem): void;
  tick(dt: number): void; start(): this; stop(): this;
  useOwnLoop(gsap?: any): this; useAutoLoop(): this;
  mark(name: string, ms: number): void;
  on(event: 'frame', fn: Listener): Off;
}
export const frame: Frame;
export interface MemoryHandle { kind: string; bytes: number; touch(): this; resize(bytes?: number): this; pin(on?: boolean): this; release(): void }
export class Memory {
  budgetMB: number; readonly totalMB: number;
  register(kind: string, bytes: number, opts?: { owner?: any; label?: string; pinned?: boolean; free?: (h: MemoryHandle) => void }): MemoryHandle;
  track(kind: string, canvas: HTMLCanvasElement | OffscreenCanvas, opts?: { owner?: any; label?: string; pinned?: boolean; free?: (h: MemoryHandle) => void }): MemoryHandle;
  trim(targetBytes?: number): number;
  releaseAll(match: any, free?: boolean): void;
  report(): { totalMB: number; budgetMB: number; freedMB: number; kinds: Record<string, { count: number; MB: number }> };
  on(event: 'trim' | 'pressure', fn: Listener): Off;
}
export const memory: Memory;
export function canvasBytes(c: { width: number; height: number } | null): number;
export function freeCanvas(c: any): void;
export type QualityLevel = 'high' | 'medium' | 'low';
export interface QualityLevelSettings { boil: boolean; twos: boolean; world: 'high' | 'lite'; drawHz: number; dpr: number; backgroundRate: number; smallRate: number; smallPx: number; parts: boolean }
export class Quality {
  LEVELS: Record<QualityLevel, QualityLevelSettings>;
  mode: QualityLevel | 'auto' | 'off'; level: QualityLevel; reason: string; readonly active: boolean;
  set(mode: QualityLevel | 'auto' | 'off'): this;
  manage(kind: 'stage' | 'world' | 'arena', item: any): Off;
  on(event: 'change', fn: Listener<{ level: QualityLevel; reason: string }>): Off;
}
export const quality: Quality;
export const LEVELS: Record<QualityLevel, QualityLevelSettings>;
export function showProfiler(opts?: { corner?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'; key?: string; stats?: any }): HTMLElement;
export function hideProfiler(): void;
export function toggleProfiler(opts?: object): void;
export function profilerText(): string;
export function profilerData(): object;

/* ───────────── add-ons ───────────── */
export type HookName = 'stage:create' | 'stage:tick' | 'stage:destroy' | 'figure:build' | 'figure:update' | 'figure:destroy'
  | 'arena:create' | 'actor:add' | 'actor:remove' | 'arena:destroy' | 'world:create' | 'world:place' | 'world:update' | 'world:destroy' | (string & {});
export interface AddonApi {
  name: string;
  on(hook: HookName, fn: (...args: any[]) => void): Off;
  emit(hook: HookName, ...args: any[]): void;
  extend(C: Function | object, methods: Record<string, any>, opts?: { override?: boolean }): void;
  wrap<F extends (...a: any[]) => any>(C: Function | object, method: string, make: (original: F) => F): void;
  proto<T extends Function>(C: T): any;
}
export interface Addon<O = any> { name: string; requires: string[]; install(api: AddonApi, opts: O): void | (() => void) }
export function defineAddon<O = any>(def: { name: string; requires?: string[]; install(api: AddonApi, opts: O): void | (() => void) }): Addon<O>;
export function use<O = any>(addon: Addon<O> | string, opts?: O): AddonApi;
export function remove(name: string): boolean;
export const hooks: { on(name: HookName, fn: (...a: any[]) => void): Off; off(name: HookName, fn: Function): void; emit(name: HookName, ...a: any[]): void; names(): string[]; has: Record<string, boolean> };
export const addons: {
  list(): Array<{ name: string; requires: string[]; hooks: string[]; wraps: string[]; extends: string[] }>;
  has(name: string): boolean; defined(): string[]; hooks(): string[];
};

/* ───────────── repeatable runs ───────────── */
export interface Recording { version: 1; seed: number; dt: number; frames: number; events: Array<[number, string, any]> }
export function seededRandom(seed: number): () => number;
export function seed(n?: number | null): number | null;
export function currentSeed(): number | null;
export function record(opts?: { seed?: number; dt?: number; keys?: EventTarget; pointer?: Element }): { input(name: string, value?: any): void; readonly frames: number; stop(): Recording };
export function replay(run: Recording, opts?: { keys?: EventTarget; pointer?: Element; onInput?: (name: string, value: any, frame: number) => void; onFrame?: (i: number) => void; realtime?: boolean; frames?: number; holdQuality?: boolean }): Promise<{ frames: number; seed: number }>;
export function measure(step: (i: number) => void, opts?: { frames?: number; warmup?: number; raf?: boolean }): Promise<{ frames: number; avgMs: number; p95Ms: number; maxMs: number; memoryMB: number; memoryGrowthMB: number; heapMB: number | null }>;

/* ───────────── save ───────────── */
export const SAVE_VERSION: number;
export function figureToJSON(f: Figure): FigureJSON;
export function figureFromJSON(stage: Stage, j: FigureJSON, opts?: object): Figure;
export function arenaToJSON(arena: Arena): ArenaJSON;
export function arenaFromJSON(arena: Arena, j: ArenaJSON): Actor[];

/* ───────────── look ───────────── */
export const PALETTES: Record<string, Record<string, string>>;
export function drawMark(ctx: CanvasRenderingContext2D, type: string, hx?: number, hy?: number, t?: number): void;
export function faceExtra(weights?: EmotionMix): Record<string, number>;

/* ───────────── poses, reactions, acting ───────────── */
export const POSE_VIEWS: Record<string, number>;
export function defineFullPose(name: string, front: Record<string, number | string>, turned?: Record<string, number>, opts?: { view?: number }): void;
export function viseme(c: string): [number, number];
export const WALK_STYLES: Record<string, { speed: number; stride: number; swing: number; lean: number; nod: number }>;
export const IDLE_LOOPS: Record<string, string[]>;
export function setActing(stage: Stage, opts?: { walks?: boolean; idle?: boolean }): void;

/* ───────────── animals ───────────── */
export type AnimalMood = 'calm' | 'alert' | 'afraid' | 'angry' | 'happy';
export interface AnimalSpec { kind: 'quad' | 'bird'; name: string; scale?: number; colors: Record<string, string>; [k: string]: any }
export const ANIMALS: Record<string, AnimalSpec>;
export function defineAnimal(id: string, spec: AnimalSpec): AnimalSpec;
export class Animal {
  constructor(stage: Stage, spec?: string | AnimalSpec, opts?: { x?: number; y?: number; scale?: number; facing?: Facing; action?: string; background?: boolean; rate?: number });
  x: number; y: number; scale: number; facing: Facing; action: string; speed: number; rider: Figure | null;
  readonly seat: { x: number; y: number }; readonly headPos: { x: number; y: number };
  on(e: 'tap' | 'startle' | 'land' | 'hit', fn: (d: any) => void): Off;
  mood(name: AnimalMood): this; stand(): this; graze(): this; walk(dir?: Facing): this; run(dir?: Facing): this;
  walkTo(x: number, opts?: { run?: boolean }): Promise<this>;
  startle(from?: { x: number }, opts?: { distance?: number }): Promise<any>;
  hit(opts?: { from?: { x: number } }): this;
  fly(): this; glide(): this; wings(pose?: 'spread' | 'fold'): this;
  flyTo(x: number, y: number, opts?: { speed?: number }): Promise<void>;
  land(x?: number): Promise<this>;
  mount(rider: Figure): this; dismount(dx?: number): this;
  destroy(): void;
}
export class AnimalLoops {
  constructor(stage: Stage, opts?: { layer?: 'back' | 'front'; px?: number });
  add(id: string, opts?: { x?: number; y?: number; action?: 'stand' | 'walk' | 'run' | 'graze' | 'fly' | 'glide'; scale?: number; speed?: number; facing?: Facing; wrap?: boolean }): object;
  remove(item: object): void; destroy(): void;
}

/* ───────────── NPCs ───────────── */
export type NPCStep = { walkTo: number | [number, number] | ((f: Figure) => number); speed?: number } | { wait: number | [number, number] } | { feel: Emotion; intensity?: number }
  | { say: string | string[]; hold?: number } | { pose: string; duration?: number } | { standUp: true } | { face: Facing } | { lookAt: Figure | null }
  | { act: string; args?: any[] } | { until: (f: Figure) => boolean } | { do: (f: Figure, npc: NPC) => any } | { pick: NPCStep[] };
export class NPC {
  constructor(fig: Figure, steps?: NPCStep[], opts?: { loop?: boolean; name?: string; start?: boolean });
  readonly asleep: boolean; steps: NPCStep[]; loop: boolean;
  start(): this; stop(): this; pause(): this; resume(): this;
  interrupt(fn: (fig: Figure, npc: NPC) => any): Promise<void>;
}
export function npc(fig: Figure, steps: NPCStep[], opts?: { loop?: boolean; name?: string; start?: boolean }): NPC;
export class Group {
  constructor(stage: Stage, members?: Figure[], opts?: { formation?: 'line' | 'file' | 'cluster'; spacing?: number; leader?: Figure });
  members: Figure[]; leader: Figure; formation: string; spacing: number;
  add(f: Figure): this; remove(f: Figure): this;
  walkTo(x: number, opts?: { speed?: number; stagger?: number }): Promise<void[]>;
  follow(target: { x: number }, opts?: { gap?: number; speed?: number }): this; unfollow(): this;
  feel(name: Emotion, intensity?: number): this; face(dir: Facing): this; say(text: string, opts?: { who?: Figure }): Promise<void> | undefined;
  each(fn: (f: Figure) => void): this; stop(): void;
}
export function group(stage: Stage, members: Figure[], opts?: { formation?: 'line' | 'file' | 'cluster'; spacing?: number; leader?: Figure }): Group;
export function npcs(stage: Stage): { sleepBeyond: number; checkEvery: number; readonly stats: { npcs: number; asleep: number; awake: number }; manage(f: Figure): any; release(f: Figure): any; wait(s: number): Promise<void> };

/* ───────────── story tools ───────────── */
export const PROPS: Record<string, (g: SVGGElement, el: Function) => void>;
export function defineProp(name: string, draw: (g: SVGGElement, el: Function) => void): void;
export function handPos(fig: Figure, hand?: 0 | 1): { x: number; y: number } | null;
export class Prop { constructor(stage: Stage, kind?: string | Function, opts?: { x?: number; y?: number; scale?: number }); x: number; y: number; holder: Figure | null; flyTo(x: number, y: number, opts?: { duration?: number; arc?: number; ease?: string }): Promise<void>; destroy(): void }
export type MomentKind = 'embrace' | 'greet' | 'blessing' | 'console' | 'farewell' | 'argue' | (string & {});
export const MOMENTS: Record<string, (a: Figure, b: Figure, opts: any) => Promise<void>>;
export function defineMoment(name: string, fn: (a: Figure, b: Figure, opts: any) => Promise<void>): void;
export function moment(kind: MomentKind, a: Figure, b: Figure, opts?: { emotion?: Emotion; hold?: number; to?: number; lines?: string[]; intensity?: number }): Promise<void>;
export type DivineKind = 'flowerRain' | 'halo' | 'lightColumn' | 'descend' | 'vanish' | 'sparkle' | 'radiance' | (string & {});
export const DIVINE: Record<string, (stage: Stage, opts: any) => any>;
export function defineDivine(name: string, fn: (stage: Stage, opts: any) => any): void;
export function divine(stage: Stage | { stage: Stage }, kind: 'halo', opts: { on: Figure; size?: number }): { remove(): void };
export function divine(stage: Stage | { stage: Stage }, kind: DivineKind, opts?: { on?: Figure; x?: number; duration?: number; count?: number; at?: { x: number; y: number }; [k: string]: any }): Promise<void>;
export type LightMood = 'none' | 'dawn' | 'golden' | 'romance' | 'tense' | 'sorrow' | 'fear' | 'battle' | 'divine' | (string & {});
export const LIGHT_MOODS: Record<string, { tint?: string; alpha?: number; blend?: string; time?: number; weather?: string; wind?: number }>;
export function defineMood(name: string, spec: { tint?: string; alpha?: number; blend?: string; time?: number; weather?: string; wind?: number }): void;
export function lightingMood(target: Stage | object, name?: LightMood, opts?: { duration?: number; world?: boolean }): Promise<void>;

/* ───────────── phone preview ───────────── */
export interface Device { name: string; w: number; h: number; dpr: number; cpu: number }
export const DEVICES: Record<string, Device>;
export function defineDevice(id: string, spec: Device): Device;
export class PhonePreview {
  constructor(el: HTMLElement, opts?: { device?: string; landscape?: boolean; slow?: number; frameColor?: string; fit?: boolean });
  setDevice(id: string): this; rotate(): this; setSlow(k: number | 'device'): this;
  readonly stats: { fps: number; frameMs: number; quality: string; device: string; width: number; height: number; slow: number };
  destroy(): void;
}
