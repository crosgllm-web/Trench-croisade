// ---------------------------------------------------------------------------
// Objectifs des scénarios : contrôle, ACTIONS d'objectif et points de victoire.
//
// Contrôle d'un objectif : le camp qui a le plus de figurines debout (ni À
// terre ni Hors de combat) dont le socle est à 3” ou moins du marqueur.
// Scénarios gérés : I (contrôle), II (chasse aux héros), III (reliquaires),
// XI (hauteurs, objectif prioritaire secret). Les autres gardent le contrôle
// affiché sur la table, sans décompte automatique.
// ---------------------------------------------------------------------------

import type { GameState, MiniState, Objective } from './state';
import { profileOf, baseRadius } from './state';
import { SCENARIOS } from '../data/rules';
import type { Activation } from './activation';
import { engagedWith } from './activation';

export const CONTROL_RANGE = 3;
export const ACTION_RANGE = 1;

export type ObjRules = 'controle' | 'heros' | 'reliques' | 'hauteurs' | null;
export function rulesOf(g: GameState): ObjRules {
  switch (g.scenarioId) {
    case 's1': return 'controle';
    case 's2': return 'heros';
    case 's3': return 'reliques';
    case 's11': return 'hauteurs';
    default: return null;
  }
}
export const scenarioOf = (g: GameState) => SCENARIOS.find(s => s.id === g.scenarioId);
export const lastTurn = (g: GameState) => scenarioOf(g)?.turns ?? 0;

/** Objectifs encore sur la table. */
export const liveObjectives = (g: GameState) => g.objectives.filter(o => !o.gone);

/** Position réelle d'un objectif (un reliquaire porté suit son porteur). */
export function objPos(g: GameState, o: Objective): { x: number; z: number } {
  const c = o.carrier ? g.minis.find(m => m.uid === o.carrier) : undefined;
  return c ? { x: c.x, z: c.z } : { x: o.x, z: o.z };
}

/** Distance du bord du socle de `m` (placé en x, z) au centre du marqueur. */
export function distToObj(g: GameState, m: MiniState, o: Objective, x = m.x, z = m.z) {
  const p = objPos(g, o);
  return Math.max(0, Math.hypot(p.x - x, p.z - z) - baseRadius(profileOf(g, m)));
}

const standing = (g: GameState, side: 0 | 1) => g.minis.filter(m => m.side === side && !m.ooa && !m.down && m.placed);

/** Nombre de figurines debout de chaque camp à portée de contrôle. */
export function presence(g: GameState, o: Objective, range = CONTROL_RANGE): [number, number] {
  return [0, 1].map(s => standing(g, s as 0 | 1).filter(m => distToObj(g, m, o) <= range).length) as [number, number];
}

/** Camp qui contrôle l'objectif (un reliquaire porté appartient au camp de son porteur). */
export function controller(g: GameState, o: Objective): 0 | 1 | null {
  if (o.gone) return null;
  if (o.carrier) { const c = g.minis.find(m => m.uid === o.carrier); return c ? c.side : null; }
  const [a, b] = presence(g, o);
  return a > b ? 0 : b > a ? 1 : null;
}

/** Reliquaire porté par une figurine. */
export const carriedBy = (g: GameState, m: MiniState) => g.objectives.find(o => o.carrier === m.uid && !o.gone);

// -------------------------------------------------------------- ACTIONS
export interface ObjAction { key: string; label: string; hint: string; ok: boolean; why?: string; obj: string }

/** ACTIONS d'objectif proposées à la figurine active (une par activation). */
export function objectiveActions(g: GameState, a: Activation | null, m: MiniState): ObjAction[] {
  if (rulesOf(g) !== 'reliques' || m.ooa) return [];
  const out: ObjAction[] = [];
  const free = liveObjectives(g).filter(o => !o.carrier);
  const mine = carriedBy(g, m);
  for (const o of free) {
    const d = distToObj(g, m, o);
    if (d > 6) continue;
    let why: string | undefined;
    if (!a) why = 'Pas en activation';
    else if (a.pending) why = 'Termine d’abord le mouvement';
    else if (a.done.includes('obj')) why = 'Une ACTION d’objectif par activation';
    else if (mine) why = 'Porte déjà un reliquaire';
    else if (d > ACTION_RANGE + 1e-6) why = `À ${d.toFixed(1).replace('.', ',')}” : il faut être à 1”`;
    else if (engagedWith(g, m).length) why = 'Au contact d’un ennemi';
    out.push({ key: 'seize:' + o.id, obj: o.id, label: `Saisir ${o.label}`, hint: 'ACTION : la figurine le porte', ok: !why, why });
  }
  return out;
}

/** Applique une ACTION d'objectif (dans un commit). Renvoie le texte du journal. */
export function applyObjectiveAction(g: GameState, m: MiniState, key: string): string {
  const [kind, id] = key.split(':');
  const o = g.objectives.find(x => x.id === id);
  if (!o) return '';
  if (kind === 'seize') {
    o.carrier = m.uid;
    g.activation?.done.push('obj');
    return `${profileOf(g, m).name} saisit ${o.label}.`;
  }
  return '';
}

/** Une figurine À terre ou Hors de combat lâche son reliquaire là où elle est. */
export function dropRelics(g: GameState) {
  for (const o of g.objectives) {
    if (!o.carrier) continue;
    const c = g.minis.find(m => m.uid === o.carrier);
    if (!c || c.down || c.ooa) { if (c) { o.x = c.x; o.z = c.z; } o.carrier = undefined; }
  }
}

// --------------------------------------------------------- fin de tour
/** Décompte de fin de tour (avant de passer au tour suivant). Modifie g : PV, reliquaires retirés, fin de partie. */
export function scoreEndOfTurn(g: GameState): string[] {
  const rules = rulesOf(g); const lines: string[] = [];
  g.vp ??= [0, 0];
  const name = (s: 0 | 1) => g.sides[s].warband.name;
  const add = (s: 0 | 1, n: number, why: string) => { if (n <= 0) return; g.vp![s] += n; lines.push(`${name(s)} : +${n} PV (${why})`); };
  const live = liveObjectives(g);
  if (rules === 'controle' || rules === 'hauteurs') {
    for (const s of [0, 1] as const) {
      const n = live.filter(o => controller(g, o) === s).length;
      add(s, 2 * n, `${n} objectif${n > 1 ? 's' : ''} contrôlé${n > 1 ? 's' : ''}`);
    }
  } else if (rules === 'heros') {
    for (const s of [0, 1] as const) {
      const near = live.filter(o => standing(g, s).some(m => distToObj(g, m, o) <= ACTION_RANGE)).length;
      const ctl = live.filter(o => controller(g, o) === s).length;
      add(s, near, `${near} objectif${near > 1 ? 's' : ''} à 1”`);
      add(s, ctl, `${ctl} contrôlé${ctl > 1 ? 's' : ''}`);
    }
  } else if (rules === 'reliques') {
    const k = g.turn >= 4 ? 2 : 1;
    for (const s of [0, 1] as const) {
      const n = Math.min(4, live.filter(o => o.carrier && controller(g, o) === s).length);
      add(s, n * k, `${n} reliquaire${n > 1 ? 's' : ''} saisi${n > 1 ? 's' : ''}${k > 1 ? ', ×2 au dernier tour' : ''}`);
    }
    // Reliquaires non saisis retirés : 1 et 2 à la fin du tour 1, 3 et 4 à la fin du tour 2.
    const gone = g.turn === 1 ? ['Reliquaire 1', 'Reliquaire 2'] : g.turn === 2 ? ['Reliquaire 3', 'Reliquaire 4'] : [];
    for (const o of g.objectives) if (gone.includes(o.label) && !o.carrier && !o.gone) { o.gone = true; lines.push(`${o.label} n’a pas été saisi : il est retiré.`); }
  }
  const last = lastTurn(g);
  if (last && g.turn >= last && rules) {
    if (rules === 'hauteurs' && g.secret) {
      for (const s of [0, 1] as const) {
        const o = g.objectives.find(x => x.id === g.secret![s]);
        if (o && controller(g, o) === s) add(s, 3, `objectif prioritaire secret : ${o.label}`);
      }
    }
    g.finished = true;
    const [a, b] = g.vp;
    lines.push(a === b ? `Fin de la partie : égalité ${a} à ${b}.` : `Fin de la partie : victoire de ${name(a > b ? 0 : 1)}, ${Math.max(a, b)} PV contre ${Math.min(a, b)}.`);
  }
  return lines;
}

/** Résumé court pour l'en-tête : PV et objectifs contrôlés. */
export function vpSummary(g: GameState): string {
  if (!rulesOf(g)) return '';
  const vp = g.vp ?? [0, 0];
  return `PV ${vp[0]} – ${vp[1]}${lastTurn(g) ? ` · ${Math.min(g.turn, lastTurn(g))}/${lastTurn(g)} tours` : ''}${g.finished ? ' · terminée' : ''}`;
}

/** Valeur d'un objectif pour un camp (IA) : ce qu'il rapporte en fin de tour. */
export function objectiveValue(g: GameState, o: Objective, side: 0 | 1): number {
  const rules = rulesOf(g);
  if (o.gone) return 0;
  let v = rules === 'controle' || rules === 'hauteurs' ? 2 : rules === 'heros' ? 2 : rules === 'reliques' ? (g.turn >= 4 ? 2 : 1) + 1.5 : 1;
  if (rules === 'hauteurs' && g.secret?.[side] === o.id) v += 3;
  if (rules === 'hauteurs' && /haut/.test(o.label)) v += 0.5;
  // Reliquaires qui vont disparaître : à saisir tout de suite.
  if (rules === 'reliques' && !o.carrier && ((g.turn === 1 && /[12]$/.test(o.label)) || (g.turn === 2 && /[34]$/.test(o.label)))) v += 1;
  return v;
}

const escH = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** But du scénario (HTML) : ce qu'il faut faire, comment on marque, et l'état en cours si `g` est donné. */
export function scenarioGoal(id: string, g?: GameState): string {
  const sc = SCENARIOS.find(s => s.id === id); if (!sc) return '';
  const how: Record<string, string> = {
    s1: 'Prends et tiens les 4 objectifs : un objectif est à toi si tu as plus de figurines debout que l’adversaire à 3” ou moins. Fin de chaque tour : 2 PV par objectif contrôlé.',
    s2: 'Chasse les ÉLITES adverses et tiens les objectifs. Fin de chaque tour : 1 PV par objectif à 1” d’une de tes figurines, +1 PV par objectif contrôlé (3”).',
    s3: 'Saisis les reliquaires (ACTION à 1”, sur la carte de la figurine) et garde-les. Les reliquaires 1 et 2 disparaissent à la fin du tour 1, les 3 et 4 à la fin du tour 2. Fin des tours 1 à 3 : 1 PV par reliquaire porté (4 au plus) ; tour 4 : 2 PV.',
    s11: 'Tiens les hauteurs. Fin de chaque tour : 2 PV par objectif contrôlé (3”). En fin de partie, +3 PV si tu contrôles ton objectif prioritaire secret (survole les PV pour le voir).',
  };
  const auto = how[id];
  let state = '';
  if (g && rulesOf(g)) {
    const vp = g.vp ?? [0, 0];
    const rows = liveObjectives(g).map(o => { const c = controller(g, o); return `<li>${escH(o.label)} : ${o.carrier ? 'porté par ' + escH(g.sides[c!].warband.name) : c == null ? 'personne' : escH(g.sides[c].warband.name)}</li>`; }).join('');
    state = `<p><b>Score</b> : ${escH(g.sides[0].warband.name)} ${vp[0]} – ${vp[1]} ${escH(g.sides[1].warband.name)} · tour ${g.turn}${sc.turns ? ` sur ${sc.turns}` : ''}</p><ul class="small">${rows}</ul>`;
  }
  return `<div class="goal"><p><b>${sc.num !== '—' ? sc.num + ' · ' : ''}${escH(sc.name)}</b>${sc.turns ? ` · ${sc.turns} tours` : ''}${sc.page ? ` · p. ${sc.page}` : ''}</p>
    <p>${escH(auto ?? sc.summary ?? '')}</p>
    ${auto && sc.summary ? `<p class="small">Livre : ${escH(sc.summary)}</p>` : ''}
    ${!auto && id !== 'libre' ? '<p class="small">Ce scénario n’a pas encore de décompte automatique : compte les PV à la main.</p>' : ''}
    ${sc.automaTarget ? `<p class="small">L’automa vise : ${escH(sc.automaTarget)}</p>` : ''}${state}</div>`;
}
