// Type declarations for bhava-js/world (the painted watercolour world).
import type { Figure, CharacterSpec, EmotionMix } from './index';

export type CutKind = 'flash' | 'wipe' | 'whip' | 'closeup';
export interface CameraZone { x0: number; x1: number; offset?: number; lead?: number; y?: number; lock?: number; ease?: number; name?: string; [k: string]: any }
export interface PlaceItem { type: string; x: number; [k: string]: any }
export interface LifeItem { type: string; count?: number; x0?: number; x1?: number; y0?: number; y1?: number; colors?: string[]; color?: string; [k: string]: any }
export interface Place { name?: string; kind?: 'outdoor' | 'indoor' | 'veranda'; realm?: 'underwater' | 'celestial' | 'space' | (string & {}); life?: LifeItem[]; palette?: string; length?: number; time?: number; weather?: string; wind?: number; terrain?: any; items: PlaceItem[]; zones?: CameraZone[]; [k: string]: any }
export interface WorldOptions {
  place?: string | Place; time?: number; scale?: number; pan?: boolean;
  /** false: call world.update(dt) and world.render() yourself */
  autoRun?: boolean;
  quality?: 'auto' | 'high' | 'lite'; renderEvery?: number; maxDpr?: number;
  /** keep painted places on the device (IndexedDB) */
  cache?: boolean;
}
export interface WorldJSON { type: 'world'; version: number; place: Place; hour: number; weather: string; wind: number; cast: object[]; camera: object; zones: CameraZone[] }

export class World {
  constructor(Bhava: any, el: HTMLElement, opts?: WorldOptions);
  el: HTMLElement; stage: any; place: Place; figs: Record<string, Figure>; W: number; H: number; WW: number; SC: number;
  living: Living;
  hour: number; windBase: number; readonly weather: string; readonly length: number; look: 'high' | 'lite';
  cam: { x: number; y: number; follow: string | string[] | null; zone: CameraZone | null; zones: CameraZone[]; snapToFollow(): void; setZones(z: CameraZone[]): any };
  onzone?: (zone: CameraZone | null, previous: CameraZone | null) => void;
  oncut?: (kind: CutKind, phase: 'cover' | 'reveal') => void;
  ontime?: (hour: number) => void; onquality?: (look: 'high' | 'lite') => void; onchange?: () => void;

  update(dt: number): void; render(): void; frame(dt: number): void;
  startLoop(): void; stopLoop(): void; destroy(): void;
  wait(seconds: number): Promise<void>;
  X(v: number): number; groundAt(x: number): number;

  setPlace(place: string | Place, opts?: { keep?: boolean; residents?: boolean }): this;
  /** paint a place ahead of time: on a background thread, from the device cache, or in quiet frames */
  prebake(place: string | Place, opts?: { budgetMs?: number; thread?: 'auto' | 'worker' | 'page' }): Promise<any>;
  isPrebaked(place: string | Place): boolean;
  dropPrebaked(): void;
  loadPlace(place: string | Place): Promise<this>;

  cut(kind: CutKind, opts?: { place?: string | Place; then?: () => any; on?: string | Figure; dir?: 1 | -1; hold?: number; speed?: number }): Promise<this>;
  setZones(zones: CameraZone[]): this;
  camera(target: string | string[] | number | null, opts?: { over?: number }): Promise<void>;

  cast(id: string, opts?: { x?: number; scale?: number; character?: string | CharacterSpec; face?: 1 | -1 }): Figure;
  get(id: string): Figure | undefined;
  remove(id: string, opts?: { fade?: boolean | number }): Promise<void>;
  clearCast(): void;

  setTime(hour: number, opts?: { over?: number }): Promise<void>;
  setWeather(kind: string, opts?: { instant?: boolean }): this;
  setQuality(q: 'auto' | 'high' | 'lite'): this;
  fade(to: number, dur?: number): Promise<void>;
  caption(text: string, opts?: object): any;
  playScene(scene: object): Promise<void>;
  playStory(story: object): Promise<void>;

  setTerrain(t: any): this; raise(x: number, dh: number): this; add(item: PlaceItem): this; undo(): this; toCode(name?: string): string;

  save(): WorldJSON;
  load(j: WorldJSON): this;
}

export const PALETTES: Record<string, object>;
export const PIECES: Record<string, object>;
export const PLACES: Record<string, Place>;
export const SCENES: Record<string, object>;
export const WEATHER: Record<string, object>;
export const SKY: object;
export const CUTS: CutKind[];
export const BAKE_VERSION: number;
export function clearPlaceCache(): Promise<void>;
export function definePalette(name: string, spec: object): object;
export function definePiece(name: string, spec: object): object;
export function definePlace(name: string, spec: Omit<Place, 'name'>): Place;
export function skyAt(hour: number): object;
export function sunAt(hour: number): object;
export class PlaceEditor { constructor(world: World); piece: string; tap(e: PointerEvent): void; nextPalette(): void; undo(): void; code(): string; [k: string]: any }
export const BUILD_PIECES: string[];
export function placeToCode(place: Place, name?: string): string;
export const paint: Record<string, any>;

/* realms, life, steps, level editor */
export const REALMS: Record<string, { keys?: any[]; sky?(r: any, g: CanvasRenderingContext2D, look: any): void; draw?(r: any, look: any): void }>;
export function defineRealm(name: string, def: { keys?: any[]; sky?(r: any, g: CanvasRenderingContext2D, look: any): void; draw?(r: any, look: any): void }): object;
export const BACKDROPS: Record<string, Function>;
export function defineBackdrop(type: string, paint: (g: CanvasRenderingContext2D, b: any, ctx: { bw: number; H: number; GY: number; top: number; col: string; r: () => number; P: Record<string, any> }) => void): void;
export const LIFE: Record<string, { glow?: boolean; draw(g: CanvasRenderingContext2D, item: LifeItem, T: number, renderer: any): void }>;
export function defineLife(type: string, def: { glow?: boolean; draw(g: CanvasRenderingContext2D, item: LifeItem, T: number, renderer: any): void }): object;
export const STEPS: Record<string, (step: any, world: World, story: any) => any>;
export function defineStep(key: string, fn: (step: any, world: World, story: any) => any): void;
/** A place's own residents (place.residents, place.happenings); world.living */
export interface ResidentSpec {
  who?: string | object; animal?: string; x?: number; scale?: number; face?: 1 | -1; pose?: string; feel?: string; halo?: boolean | number;
  routine?: any[]; loop?: boolean; greet?: string | string[]; greetAt?: number; greetEvery?: number;
  wander?: [number, number]; graze?: number | [number, number]; shy?: number; flee?: number; flock?: number; spacing?: number; away?: number | [number, number];
  flyover?: number | [number, number]; first?: number | [number, number]; height?: number; speed?: number;
}
export class Living {
  residents: Array<{ spec: ResidentSpec; fig?: any; animal?: any; npc?: any }>;
  figs: any[];
  populate(place?: any): this;
  clear(): void;
  update(dt: number): void;
}
export const RESIDENT_LOOKS: Record<string, any>;
export function defineResident(id: string, spec: any): any;

export class LevelEditor {
  constructor(world: World, opts?: { markers?: boolean });
  mode: 'piece' | 'select' | 'ground' | 'cast' | 'zone' | 'life';
  piece: string; character: string; life: string; raiseBy: number; zone: Partial<CameraZone>; selected: number;
  readonly selectedItem: PlaceItem | null; readonly pieceTypes: string[]; readonly lifeTypes: string[]; readonly realms: string[]; readonly palettes: string[];
  on(e: 'change' | 'select', fn: (d: any) => void): () => void;
  tap(e: PointerEvent | { clientX: number; clientY: number }): string;
  pick(u: number, within?: number): number; select(i: number): this;
  move(x: number): this; scale(k: number): this; flip(): this; toFront(on?: boolean): this; remove(): this;
  set(o: { palette?: string; realm?: string; length?: number; time?: number; weather?: string; wind?: number; kind?: string }): this;
  clearZones(): this; clearLife(): this; undo(): this;
  save(): WorldJSON; load(j: WorldJSON): this; code(name?: string): string; destroy(): void;
}
