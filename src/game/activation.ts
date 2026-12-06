// ---------------------------------------------------------------------------
// Activation d'une figurine (Règles numériques VF p. 33 à 37).
//
// Pendant son activation, une figurine effectue des ACTIONS dans l'ordre de
// son choix, chaque type une seule fois :
//  - Déplacement OU Charge OU Repli (une seule des trois) ;
//  - Course (jet risqué, avant ou après le mouvement ; pas au contact) ;
//  - Tir ; Combat ; ACTIONS des capacités.
// Tir et Charge/Combat s'excluent, sauf avec une arme de tir ASSAUT.
// ---------------------------------------------------------------------------

import type { GameState, MiniState } from './state';
import { profileOf, baseGap } from './state';
import type { Weapon } from '../data/types';

export type MoveAction = 'deplacement' | 'course' | 'charge' | 'repli';

export interface Activation {
  uid: string;
  /** ACTIONS déjà faites : deplacement, charge, repli, course, tir, combat, cap:<nom>. */
  done: string[];
  /** Relevée en début d'activation : Mouvement (et bonus de charge) divisé par 2. */
  halfMove: boolean;
  /** Déplacement déclaré, en attente : la figurine doit être déplacée. */
  pending?: { kind: MoveAction; max: number; target?: string; /** Distance déjà comptée (mouvement en plusieurs segments). */ used?: number; /** Points de passage déjà atteints, départ compris. */ path?: { x: number; z: number }[] };
  /** A tiré avec une arme sans ASSAUT : plus de Charge ni de Combat. */
  shotNoAssault?: boolean;
  /** A tiré avec une arme LOURD : plus de mouvement. */
  heavyShot?: boolean;
  /** Armes déjà utilisées pendant l'ACTION de Combat (deux au maximum). */
  meleeWeapons?: number[];
}

export const MOVE_LABEL: Record<MoveAction, string> = { deplacement: 'Déplacement', course: 'Course', charge: 'Charge', repli: 'Repli' };

const kws = (w: Weapon) => (w.keywords ?? []).map(k => k.toUpperCase());
export const hasKw = (w: Weapon, k: string) => kws(w).some(x => x.startsWith(k));

/** Distance socle à socle entre deux figurines. */
export function gap(g: GameState, a: MiniState, b: MiniState, ax = a.x, az = a.z) {
  return baseGap(g, a, b, ax, az);
}

export const enemiesOf = (g: GameState, m: MiniState) => g.minis.filter(o => o.side !== m.side && !o.ooa && o.placed);
/** Ennemis à 1” ou moins (au corps à corps). */
export const engagedWith = (g: GameState, m: MiniState, x = m.x, z = m.z) => enemiesOf(g, m).filter(o => gap(g, m, o, x, z) <= 1 + 1e-6);

export const moveOf = (g: GameState, m: MiniState, a?: Activation | null) => {
  const mv = profileOf(g, m).move;
  return a?.halfMove ? mv / 2 : mv;
};

export interface ActionState { ok: boolean; why?: string }

/** Ce que la figurine active peut encore faire. */
export function actionState(g: GameState, a: Activation, kind: string, weapon?: number): ActionState {
  const m = g.minis.find(x => x.uid === a.uid);
  if (!m || m.ooa) return { ok: false, why: 'Hors de combat' };
  if (a.pending) return { ok: false, why: `Termine d’abord le ${MOVE_LABEL[a.pending.kind].toLowerCase()} déclaré` };
  const p = profileOf(g, m);
  const done = (k: string) => a.done.includes(k);
  const moved = done('deplacement') || done('charge') || done('repli');
  const engaged = engagedWith(g, m).length > 0;
  switch (kind) {
    case 'deplacement':
      if (moved) return { ok: false, why: 'Déjà un Déplacement, une Charge ou un Repli' };
      if (engaged) return { ok: false, why: 'Au contact : utilise le Repli' };
      if (a.heavyShot) return { ok: false, why: 'A tiré avec une arme LOURD' };
      return { ok: true };
    case 'course':
      if (done('course')) return { ok: false, why: 'Déjà fait' };
      if (engaged) return { ok: false, why: 'Au contact : pas de course' };
      if (a.heavyShot) return { ok: false, why: 'A tiré avec une arme LOURD' };
      return { ok: true };
    case 'charge':
      if (moved) return { ok: false, why: 'Déjà un Déplacement, une Charge ou un Repli' };
      if (engaged) return { ok: false, why: 'Déjà à 1” d’un ennemi' };
      if (a.shotNoAssault) return { ok: false, why: 'A tiré sans arme ASSAUT' };
      if (a.heavyShot) return { ok: false, why: 'A tiré avec une arme LOURD' };
      if (!enemiesOf(g, m).some(o => gap(g, m, o) <= 12)) return { ok: false, why: 'Aucun ennemi à 12”' };
      return { ok: true };
    case 'repli':
      if (moved) return { ok: false, why: 'Déjà un Déplacement, une Charge ou un Repli' };
      if (!engaged) return { ok: false, why: 'Pas au contact' };
      return { ok: true };
    case 'tir': {
      const w = weapon != null ? p.weapons[weapon] : undefined;
      if (done('tir')) return { ok: false, why: 'Déjà tiré' };
      if (w && (done('charge') || done('combat')) && !hasKw(w, 'ASSAUT')) return { ok: false, why: 'A chargé ou combattu : arme ASSAUT requise' };
      if (w && engaged && !hasKw(w, 'PISTOLET')) return { ok: false, why: 'Au contact : seulement un PISTOLET' };
      if (w && hasKw(w, 'LOURD') && (moved || done('course'))) return { ok: false, why: 'Arme LOURD : pas de tir après un mouvement' };
      return { ok: true };
    }
    case 'combat': {
      const used = a.meleeWeapons ?? [];
      if (done('combat') && (used.length >= 2 || (weapon != null && used.includes(weapon)))) return { ok: false, why: 'Combat déjà fait' };
      if (a.shotNoAssault) return { ok: false, why: 'A tiré sans arme ASSAUT' };
      if (!engaged) return { ok: false, why: 'Aucun ennemi à 1”' };
      return { ok: true };
    }
    default:
      if (kind.startsWith('cap:')) return done(kind) ? { ok: false, why: 'Déjà fait' } : { ok: true };
      return { ok: false };
  }
}

/** Vérifie la position d'arrivée d'un mouvement déclaré ; renvoie un message d'erreur ou null. */
export function checkMoveEnd(g: GameState, a: Activation, m: MiniState, x: number, z: number): string | null {
  const pend = a.pending; if (!pend) return null;
  const near = engagedWith(g, m, x, z);
  if (pend.kind === 'repli') return near.length ? 'Un repli doit finir à plus de 1” de tout ennemi.' : null;
  if (pend.kind === 'charge') return null;
  return near.length ? 'Seule une Charge permet d’arriver à 1” ou moins d’un ennemi.' : null;
}
