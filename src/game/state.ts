import type { Warband, UnitProfile } from '../data/types';
import { SCENARIOS } from '../data/rules';
import type { Activation } from './activation';
import type { TerrainPiece } from './terrain';

export const TABLE_SIZE = 36; // pouces
export const MM = 1 / 25.4;   // 1 mm en pouces

export type Control = 'joueur' | 'adversaire' | 'automa';
export type Phase = 'deploiement' | 'initiative' | 'activation' | 'moral';

export interface MiniState {
  uid: string;
  side: 0 | 1;
  profileId: string;
  x: number;
  z: number;
  rot: number;
  placed: boolean;
  activated: boolean;
  down: boolean;
  ooa: boolean;
  blood: number;
  blessing: number;
  used: string[];
}

export interface SideState { warband: Warband; control: Control; shaken: boolean }
export interface Objective { id: string; x: number; z: number; label: string; /** Figurine qui le porte (reliquaire). */ carrier?: string; /** Retiré de la table. */ gone?: boolean }
export interface LogEntry { t: number; turn: number; text: string; kind?: 'info' | 'jet' | 'capacite' | 'combat' | 'tour' }

export type GroundType = 'boue' | 'plaine' | 'neige' | 'desert' | 'cendres';
export const GROUND_LABEL: Record<GroundType, string> = { boue: 'Boue', plaine: 'Plaine herbeuse', neige: 'Neige', desert: 'Désert', cendres: 'Terre brûlée' };

export interface GameState {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  scenarioId: string;
  turn: number;
  phase: Phase;
  initiative: 0 | 1 | null;
  sides: [SideState, SideState];
  minis: MiniState[];
  objectives: Objective[];
  log: LogEntry[];
  /** Figurine en cours d'activation et ACTIONS déjà faites. */
  activation?: Activation | null;
  /** Décors posés sur la table. */
  terrain?: TerrainPiece[];
  /** Camp de la dernière figurine activée (activations alternées). */
  lastSide?: 0 | 1 | null;
  camera?: { pos: [number, number, number]; target: [number, number, number] };
  /** Type de sol de la table (boue par défaut). */
  ground?: GroundType;
  /** Points de victoire de chaque camp. */
  vp?: [number, number];
  /** Objectif prioritaire secret de chaque camp (scénario XI). */
  secret?: [string | null, string | null];
  /** La partie est terminée (dernier tour du scénario joué). */
  finished?: boolean;
  /** Partie de campagne : campagne et numéro de la partie. */
  campaign?: { id: string; n: number };
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export function newGame(a: Warband, b: Warband, scenarioId = 'libre', control: Control = 'adversaire'): GameState {
  const sc = SCENARIOS.find(s => s.id === scenarioId) ?? SCENARIOS[0];
  const g: GameState = {
    version: 1, id: uid(), name: `${a.name} contre ${b.name}`,
    createdAt: Date.now(), updatedAt: Date.now(),
    scenarioId: sc.id, turn: 1, phase: 'deploiement', initiative: null,
    sides: [
      { warband: structuredClone(a), control: 'joueur', shaken: false },
      { warband: structuredClone(b), control, shaken: false },
    ],
    minis: [], objectives: (sc.objectives ?? []).map(o => ({ id: uid(), x: o.x, z: o.z, label: o.label ?? 'Objectif' })),
    log: [], vp: [0, 0],
  };
  if (sc.id === 's11' && g.objectives.length) {
    const pick = () => g.objectives[Math.floor(Math.random() * g.objectives.length)].id;
    g.secret = [pick(), pick()];
  }
  ([0, 1] as const).forEach(side => {
    const units = g.sides[side].warband.units;
    // Déploiement par défaut : en lignes centrées dans sa zone (côté 0 en bas, côté 1 en haut), socles espacés de ½”.
    const rows: { u: UnitProfile; w: number }[][] = [[]];
    let width = 0;
    for (const u of units) {
      const w = u.base * MM + 0.5;
      if (width + w > TABLE_SIZE - 2 && rows[rows.length - 1].length) { rows.push([]); width = 0; }
      rows[rows.length - 1].push({ u, w }); width += w;
    }
    const pos = new Map<UnitProfile, { x: number; z: number }>();
    let depth = 1.5;
    for (const row of rows) {
      const total = row.reduce((t, r) => t + r.w, 0), rowDepth = Math.max(...row.map(r => r.u.base * MM)) + 0.5;
      let x = (TABLE_SIZE - total) / 2;
      for (const r of row) { pos.set(r.u, { x: x + r.w / 2, z: side === 0 ? TABLE_SIZE - depth - rowDepth / 2 : depth + rowDepth / 2 }); x += r.w; }
      depth += rowDepth;
    }
    units.forEach(u => {
      const { x, z } = pos.get(u)!;
      g.minis.push({ uid: uid(), side, profileId: u.id, x, z, rot: side === 0 ? 0 : Math.PI, placed: true,
        activated: false, down: false, ooa: false, blood: 0, blessing: blessedCount(u), used: [] });
    });
  });
  g.log.push({ t: Date.now(), turn: 1, kind: 'tour', text: `Nouvelle partie : ${sc.num !== '—' ? sc.num + ' · ' : ''}${sc.name}.${sc.summary ? ` ${sc.summary}` : ''}` });
  return g;
}

function blessedCount(u: UnitProfile): number {
  const kw = (u.keywords ?? []).find(k => /^BÉNI/i.test(k));
  const m = kw?.match(/\((\d+)\)/);
  return m ? Math.min(6, +m[1]) : 0;
}

export function profileOf(g: GameState, m: MiniState): UnitProfile {
  const p = g.sides[m.side].warband.units.find(u => u.id === m.profileId);
  if (!p) throw new Error('Profil introuvable : ' + m.profileId);
  return p;
}

/** Rayon du socle (le plus grand pour un ovale). */
export const baseRadius = (p: UnitProfile) => (p.base * MM) / 2;

/** Rayon du socle de `m` dans la direction (dx, dz). Socle ovale : longueur dans l'axe de la figurine. */
export function radiusToward(g: GameState, m: MiniState, dx: number, dz: number): number {
  const p = profileOf(g, m);
  const a = (p.base * MM) / 2;
  if (!p.baseW || p.baseW >= p.base) return a;
  const b = (p.baseW * MM) / 2;
  const len = Math.hypot(dx, dz); if (len < 1e-9) return b;
  // Angle entre la direction et l'axe de la figurine (rotation.y = rot : avant = (sin rot, cos rot)).
  const cos = (dx * Math.sin(m.rot) + dz * Math.cos(m.rot)) / len, sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  return (a * b) / Math.hypot(b * cos, a * sin);
}

/** Distance socle à socle entre `a` (placée en ax, az) et `b`. Négative si les socles se chevauchent. */
export function baseGapSigned(g: GameState, a: MiniState, b: MiniState, ax = a.x, az = a.z): number {
  const dx = b.x - ax, dz = b.z - az;
  return Math.hypot(dx, dz) - radiusToward(g, { ...a, x: ax, z: az }, dx, dz) - radiusToward(g, b, -dx, -dz);
}
export const baseGap = (g: GameState, a: MiniState, b: MiniState, ax = a.x, az = a.z) => Math.max(0, baseGapSigned(g, a, b, ax, az));

// ---------------------------------------------------------------------------
// Magasin : un seul état, des abonnés, annulation et sauvegarde automatique.
// ---------------------------------------------------------------------------

type Listener = (g: GameState) => void;
const LS_INDEX = 'tc-saves-index';
const LS_SAVE = (id: string) => 'tc-save-' + id;
const LS_CURRENT = 'tc-current';

export interface SaveMeta { id: string; name: string; updatedAt: number; turn: number; scenarioId: string }

class Store {
  g: GameState | null = null;
  private listeners: Listener[] = [];
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private saveTimer = 0;

  subscribe(fn: Listener) { this.listeners.push(fn); }

  load(g: GameState) {
    this.g = g;
    this.undoStack = [];
    this.redoStack = [];
    localStorage.setItem(LS_CURRENT, g.id);
    this.persistNow();
    this.emit();
  }

  /** Modifie l'état. `log` ajoute une ligne au journal. `undoable` : false pour les changements de caméra. */
  commit(mut: (g: GameState) => void, log?: string | LogEntry, undoable = true) {
    if (!this.g) return;
    if (undoable) {
      this.undoStack.push(JSON.stringify(this.g));
      if (this.undoStack.length > 100) this.undoStack.shift();
      this.redoStack = [];
    }
    mut(this.g);
    if (log) {
      const e: LogEntry = typeof log === 'string' ? { t: Date.now(), turn: this.g.turn, text: log } : log;
      this.g.log.push(e);
      if (this.g.log.length > 500) this.g.log.splice(0, this.g.log.length - 500);
    }
    this.g.updatedAt = Date.now();
    this.schedulePersist();
    if (undoable) this.emit();
  }

  undo() { this.swap(this.undoStack, this.redoStack); }
  redo() { this.swap(this.redoStack, this.undoStack); }
  private swap(from: string[], to: string[]) {
    if (!this.g || !from.length) return;
    to.push(JSON.stringify(this.g));
    this.g = JSON.parse(from.pop()!);
    this.schedulePersist();
    this.emit();
  }

  emit() { if (this.g) this.listeners.forEach(fn => fn(this.g!)); }

  private schedulePersist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.persistNow(), 400);
  }

  persistNow() {
    if (!this.g) return;
    try {
      localStorage.setItem(LS_SAVE(this.g.id), JSON.stringify(this.g));
      const idx = listSaves().filter(s => s.id !== this.g!.id);
      idx.unshift({ id: this.g.id, name: this.g.name, updatedAt: this.g.updatedAt, turn: this.g.turn, scenarioId: this.g.scenarioId });
      localStorage.setItem(LS_INDEX, JSON.stringify(idx));
      document.dispatchEvent(new CustomEvent('tc-saved'));
    } catch (e) {
      console.error('Sauvegarde impossible', e);
    }
  }
}

export const store = new Store();
window.addEventListener('beforeunload', () => store.persistNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) store.persistNow(); });

export function listSaves(): SaveMeta[] {
  try { return JSON.parse(localStorage.getItem(LS_INDEX) ?? '[]'); } catch { return []; }
}
export function readSave(id: string): GameState | null {
  try { const raw = localStorage.getItem(LS_SAVE(id)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function deleteSave(id: string) {
  localStorage.removeItem(LS_SAVE(id));
  localStorage.setItem(LS_INDEX, JSON.stringify(listSaves().filter(s => s.id !== id)));
}
export function currentSaveId(): string | null { return localStorage.getItem(LS_CURRENT); }

// ---------------------------------------------------------------------------
// Bibliothèque de bandes (bandes importées par l'utilisateur).
// ---------------------------------------------------------------------------
const LS_BANDS = 'tc-warbands';
export function customWarbands(): Warband[] {
  try { return JSON.parse(localStorage.getItem(LS_BANDS) ?? '[]'); } catch { return []; }
}
export function saveCustomWarband(w: Warband) {
  const all = customWarbands().filter(x => x.id !== w.id);
  all.push(w);
  localStorage.setItem(LS_BANDS, JSON.stringify(all));
}
export function deleteCustomWarband(id: string) {
  localStorage.setItem(LS_BANDS, JSON.stringify(customWarbands().filter(x => x.id !== id)));
}

/** Vérifie et complète une bande importée (JSON). Lève une erreur lisible si elle est invalide. */
export function validateWarband(raw: unknown): Warband {
  const w = raw as Warband;
  if (!w || typeof w !== 'object') throw new Error('Le fichier ne contient pas un objet JSON.');
  if (!w.name) throw new Error('Il manque le champ "name" (nom de la bande).');
  if (!Array.isArray(w.units) || !w.units.length) throw new Error('Il manque la liste "units".');
  w.id ||= uid();
  w.faction ||= 'Inconnue';
  w.color ||= '#8a7a5a';
  const seen = new Set<string>();
  w.units.forEach((u, i) => {
    const where = `unité n° ${i + 1} (${u?.name ?? '?'})`;
    if (!u.name) throw new Error(`Il manque "name" pour l'${where}.`);
    if (typeof u.move !== 'number') throw new Error(`"move" doit être un nombre pour l'${where}.`);
    u.id ||= uid();
    if (seen.has(u.id)) u.id = u.id + '-' + uid();
    seen.add(u.id);
    u.type ||= u.name;
    u.ranged ??= 0; u.melee ??= 0; u.armour = Math.abs(u.armour ?? 0); u.base ||= 32;
    u.weapons ||= []; u.abilities ||= []; u.keywords ||= []; u.equipment ||= [];
  });
  return w;
}
