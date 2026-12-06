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
export interface Objective { id: string; x: number; z: number; label: string }
export interface LogEntry { t: number; turn: number; text: string; kind?: 'info' | 'jet' | 'capacite' | 'combat' | 'tour' }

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
    log: [],
  };
  ([0, 1] as const).forEach(side => {
    const units = g.sides[side].warband.units;
    units.forEach((u, i) => {
      // Déploiement par défaut : en ligne, dans sa zone (côté 0 en bas, côté 1 en haut).
      const spacing = Math.min(2.2, (TABLE_SIZE - 4) / Math.max(1, units.length));
      const x = TABLE_SIZE / 2 + (i - (units.length - 1) / 2) * spacing;
      const z = side === 0 ? TABLE_SIZE - 3 : 3;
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

export const baseRadius = (p: UnitProfile) => (p.base * MM) / 2;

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
