// ---------------------------------------------------------------------------
// Campagne solo (règles de campagne du livre) : ta bande contre une bande
// gérée par le jeu, sur 12 parties. Après chaque partie, phase de Campagne :
// traumatismes, promotions et expérience, exploration, intendance. La bande
// adverse fait la sienne toute seule et grandit avec le seuil.
// ---------------------------------------------------------------------------

import { FACTIONS, EQ } from '../data/catalogue';
import {
  seuilOf, scenarioTable, VPC, XP_CIRCLES, MAX_ELITES, exploDice, exploTables, traumaOf, SCARS_MAX,
  SKILL_TABLES, MECENES, mecenesFor, NO_PROMOTION, lieuOf, SURVIVANT, LAST_GAME,
  type SkillTableId, type Skill, type ExploTableId, type Lieu,
} from '../data/campaignRules';
import { totals, toWarband, starterDraft, growDraft, unitsOf, type Draft, type DraftFig } from '../ui/builder';
import { uid, type GameState } from './state';
import type { Warband } from '../data/types';

export type Result = 'victoire' | 'defaite' | 'egalite';
export interface CampSide {
  draft: Draft;
  /** Coffre-fort (ducats) et gloire. */
  coffre: number; gloire: number;
  mecene: string;
  /** Dés de promotion lancés d'affilée sans promotion. */
  promoFail: number;
  /** Compétences d'exploration. */
  explo: string[];
  /** Lieux déjà découverts. */
  lieux: string[];
  /** Journal de guerre (découvertes, notes). */
  journal: string[];
  /** Points de victoire de campagne. */
  vpc: number;
  /** Crédit d'armurerie gagné en exploration (équipement gratuit). */
  credit: number;
  /** Pot de manne : +10 ducats de butin à chaque exploration. */
  pot?: boolean;
}
export interface CampGame {
  n: number; scenario: string; result?: Result; vp?: [number, number];
  gameId?: string; force?: string[]; foeForce?: string[];
  /** Compte rendu de la phase de Campagne. */
  report?: string[];
}
export interface Campaign {
  id: string; nom: string; created: number; updated: number;
  /** Parties jouées (phase de Campagne terminée). */
  played: number;
  me: CampSide; foe: CampSide;
  games: CampGame[];
}

// ----------------------------------------------------------------- stockage
const LS = 'tc-campagnes';
export function campaigns(): Campaign[] { try { return JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { return []; } }
export function saveCampaign(c: Campaign) { c.updated = Date.now(); localStorage.setItem(LS, JSON.stringify([...campaigns().filter(x => x.id !== c.id), c])); }
export function deleteCampaign(id: string) { localStorage.setItem(LS, JSON.stringify(campaigns().filter(x => x.id !== id))); }
export const campaignOf = (id: string) => campaigns().find(c => c.id === id);

// ------------------------------------------------------------------- outils
export const d6 = () => 1 + Math.floor(Math.random() * 6);
export const d66 = () => d6() * 10 + d6();
const rootOf = (fid: string) => FACTIONS[fid]?.parent ?? fid;
export const unitOfFig = (d: Draft, f: DraftFig) => unitsOf(d.faction)[f.unite];
export const isElite = (d: Draft, f: DraftFig) => !!f.promu || !!unitOfFig(d, f)?.elite;
export const bandValue = (d: Draft) => totals(d).ducats;
export const nextGame = (c: Campaign) => c.played + 1;
export const finished = (c: Campaign) => c.played >= LAST_GAME;

/** Nouvelle campagne : ta bande (brouillon du constructeur) contre une bande type de la faction choisie. */
export function newCampaign(nom: string, mine: Draft, mecene: string, foeFaction: string): Campaign {
  const me = structuredClone(mine); me.id = uid();
  const foe = starterDraft(foeFaction, seuilOf(1)[0]); foe.id = uid(); foe.nom = `${FACTIONS[foeFaction].nom} (IA)`;
  const foeMec = mecenesFor(rootOf(foeFaction));
  const side = (draft: Draft, mec: string): CampSide => ({ draft, coffre: Math.max(0, seuilOf(1)[0] - bandValue(draft)), gloire: 0, mecene: mec, promoFail: 0, explo: [], lieux: [], journal: [], vpc: 0, credit: 0 });
  return {
    id: uid(), nom, created: Date.now(), updated: Date.now(), played: 0,
    me: side(me, mecene), foe: side(foe, foeMec[Math.floor(Math.random() * foeMec.length)]?.id ?? ''),
    games: [],
  };
}

/** Partie en préparation ou en cours (pas encore passée en phase de Campagne). */
export const pending = (c: Campaign) => c.games.find(g => g.n === nextGame(c));

/** Tire le scénario de la prochaine partie (d6 ; un 6 laisse le choix). */
export function rollScenario(c: Campaign): { roll: number; ids: string[]; label: string; pick: string | null } {
  const t = scenarioTable(nextGame(c));
  if (t.ids.length === 1) return { roll: 0, ids: t.ids, label: t.label, pick: t.ids[0] };
  const r = d6();
  return { roll: r, ids: t.ids, label: t.label, pick: r <= 5 ? t.ids[r - 1] : null };
}

/** Figurines disponibles pour la prochaine partie. */
export const available = (s: CampSide) => s.draft.figurines.filter(f => !f.absent);

/** Force de l'IA : ses meilleures figurines (ÉLITES d'abord) dans la limite du seuil et de la force déployée. */
export function aiForce(c: Campaign): string[] {
  const [seuil, n] = seuilOf(nextGame(c));
  const d = c.foe.draft, t = totals(d);
  const figs = available(c.foe).map(f => ({ f, cost: t.figs[d.figurines.indexOf(f)].cost, elite: isElite(d, f) }))
    .sort((a, b) => Number(b.elite) - Number(a.elite) || b.cost - a.cost);
  const out: string[] = []; let sum = 0;
  for (const x of figs) if (out.length < n && sum + x.cost <= seuil) { out.push(x.f.uid); sum += x.cost; }
  return out;
}

/** Coût d'une sélection de figurines. */
export function forceCost(s: CampSide, uids: string[]) {
  const t = totals(s.draft);
  return s.draft.figurines.reduce((n, f, i) => n + (uids.includes(f.uid) ? t.figs[i].cost : 0), 0);
}

/** Bande du moteur pour une force (sous-ensemble de la bande). */
export function forceWarband(c: Campaign, side: 'me' | 'foe', uids: string[]): Warband {
  const s = c[side];
  const { band } = toWarband({ ...s.draft, figurines: s.draft.figurines.filter(f => uids.includes(f.uid)) });
  if (!band) throw new Error('Bande vide');
  band.id = `camp-${c.id}-${side}`;
  if (side === 'foe' && rootOf(s.draft.faction) === rootOf(c.me.draft.faction)) band.color = '#4a5b78';
  return band;
}

// ------------------------------------------------------- phase de Campagne
/** Ce que la partie a donné, par camp : figurines Hors de combat, présentes, exploits. */
export interface Outcome { ooa: string[]; played: string[]; exploits: Record<string, number>; result: Result }
export function outcomeFrom(g: GameState, side: 0 | 1): Omit<Outcome, 'exploits' | 'result'> {
  const minis = g.minis.filter(m => m.side === side);
  return { ooa: minis.filter(m => m.ooa).map(m => m.profileId), played: minis.map(m => m.profileId) };
}
export function resultFrom(vp: [number, number]): Result { return vp[0] > vp[1] ? 'victoire' : vp[0] < vp[1] ? 'defaite' : 'egalite'; }

/** Jet de survie d'une troupe (1-2 : morte). */
export const troopDies = (roll: number) => roll <= 2;

/** Applique un résultat de traumatisme à une ÉLITE ; renvoie le texte du compte rendu. */
export function applyTrauma(s: CampSide, f: DraftFig, roll: number, foeName: string): string {
  const t = traumaOf(roll);
  const d = s.draft, name = f.nom;
  const remove = (why: string) => { d.figurines = d.figurines.filter(x => x !== f); return `${name} : ${roll} ${t.nom} — ${why}`; };
  const already = (f.sequelles ?? []).some(q => q.startsWith(t.nom));
  // Une Séquelle ne s'applique qu'une fois : on relance jusqu'à un résultat inédit.
  if (already && !t.sansCicatrice && t.effet !== 'oeil') return applyTrauma(s, f, d66(), foeName);
  let txt = `${name} : ${roll} ${t.nom}. ${t.texte}`;
  switch (t.effet) {
    case 'mort': return remove('retirée de la bande avec son équipement.');
    case 'capture': {
      const ransom = 25 + 5 * (f.xp ?? 0);
      if (s.coffre >= ransom) { s.coffre -= ransom; txt = `${name} : ${roll} Capturé — rançon de ${ransom} ducats payée, Récupération totale.`; return txt; }
      return remove(`pas de quoi payer la rançon (${ransom} ducats) : exécutée.`);
    }
    case 'oeil':
      if (/Prêtre sniper/i.test(unitOfFig(d, f)?.nom ?? '')) return `${name} : ${roll} Œil crevé — Prêtre sniper : Récupération totale.`;
      if (already) return remove('aveugle, retirée de la bande.');
      f.adj = { ...f.adj, tir: (f.adj?.tir ?? 0) - 1 };
      break;
    case 'skip': f.absent = true; break;
    case 'pillage': f.equip = f.equip.filter(e => e.inclus); break;
    case 'lourd': f.equip = f.equip.filter(e => e.inclus || !/LOURD/.test(EQ[e.eq]?.mots ?? '')); break;
    case 'xp': { const n = 1 + Math.floor(Math.random() * 3); f.xp = (f.xp ?? 0) + n; txt += ` (+${n})`; break; }
    case 'recup': return `${name} : ${roll} ${t.nom}.`;
  }
  if (t.nom === 'Blessure à la jambe') f.adj = { ...f.adj, mvt: (f.adj?.mvt ?? 0) - 2 };
  if (!t.sansCicatrice || t.nom === 'Endurci' || t.nom === 'Cicatrice importante') {
    f.sequelles = [...(f.sequelles ?? []), /Sombre souvenir|Cicatrice importante/.test(t.nom) ? `${t.nom} (${foeName})` : t.nom];
  }
  if (!t.sansCicatrice) {
    f.cicatrices = (f.cicatrices ?? 0) + 1;
    const max = SCARS_MAX + (f.competences ?? []).filter(c => /Chance guerrière|Endurer la souffrance/.test(c.nom)).length;
    if (f.cicatrices >= max) return remove(`${f.cicatrices}e Cicatrice de combat : inapte au service, renvoyée chez elle.`) + ` (${t.nom})`;
    txt += ` Cicatrice ${f.cicatrices}/${max}.`;
  }
  return txt;
}

/** Troupes qui peuvent être promues. */
export const promotable = (d: Draft) => d.figurines.filter(f => !isElite(d, f) && !NO_PROMOTION.test(unitOfFig(d, f)?.nom ?? f.nom));
export const eliteCount = (d: Draft) => d.figurines.filter(f => isElite(d, f) && !(f.competences ?? []).some(c => c.nom === 'Mauvaise compagnie')).length;

/**
 * Promotions : 1d6 + 1d6 par Exploit glorieux, répartis équitablement entre les
 * troupes ; un 6 promeut (6e dé d'affilée sans promotion : 6 automatique).
 */
export function promote(s: CampSide, exploits: number): string[] {
  const d = s.draft, out: string[] = [];
  if (eliteCount(d) >= MAX_ELITES) return ['Déjà 6 ÉLITES : pas de promotion.'];
  const troops = promotable(d);
  const bonus = d.figurines.filter(f => (f.competences ?? []).some(c => c.nom === 'Poseur')).length;
  const pool = 1 + exploits + bonus;
  if (!troops.length) return [`Groupement de ${pool} dé(s), mais aucune troupe ne peut être promue.`];
  const per = troops.map(() => 0);
  for (let i = 0; i < pool; i++) per[i % troops.length]++;
  out.push(`Groupement de promotion : ${pool} dé(s).`);
  let any = false;
  troops.forEach((f, i) => {
    if (!per[i] || eliteCount(d) >= MAX_ELITES) return;
    const rolls: number[] = [];
    for (let k = 0; k < per[i]; k++) {
      const r = s.promoFail >= 5 ? 6 : d6(); rolls.push(r);
      if (r === 6) { f.promu = true; f.xp = 0; any = true; s.promoFail = 0; out.push(`${f.nom} : ${rolls.join(', ')} → promue ÉLITE !`); return; }
      s.promoFail++;
    }
    out.push(`${f.nom} : ${rolls.join(', ')}`);
  });
  if (!any) out.push(`Pas de promotion (${s.promoFail} dé(s) d'affilée sans 6).`);
  return out;
}

/** Points d'expérience ; renvoie le nombre de jets de progression gagnés. */
export function gainXp(f: DraftFig, n: number): number {
  if ((f.sequelles ?? []).includes('Blessure à la tête')) return 0;
  const before = f.xp ?? 0; f.xp = before + n;
  return XP_CIRCLES.filter(c => c > before && c <= f.xp!).length;
}

/** Tables de compétences accessibles (tir pour qui a une arme de tir, etc. : toutes ici). */
export const SKILL_IDS = Object.keys(SKILL_TABLES) as SkillTableId[];

/** Jet de progression sur une table : 2d6, compétence déjà connue → la suivante. */
export function rollSkill(table: SkillTableId, f: DraftFig, mecene: string): { roll: number; skill: Skill } {
  const roll = d6() + d6();
  const known = new Set((f.competences ?? []).map(c => c.nom));
  const mec = MECENES.find(m => m.id === mecene);
  const at = (r: number): Skill | null => {
    if (r === 2 || r === 12) { const left = (mec?.skills ?? []).filter(x => !known.has(x.nom)); return left.length ? left[Math.floor(Math.random() * left.length)] : null; }
    const sk = SKILL_TABLES[table].skills[r]; return sk && !known.has(sk.nom) ? sk : null;
  };
  for (let r = roll; r <= 12; r++) { const s = at(r); if (s) return { roll, skill: s }; }
  for (let r = roll - 1; r >= 2; r--) { const s = at(r); if (s) return { roll, skill: s }; }
  return { roll, skill: { nom: 'Vétéran', texte: 'Connaît déjà toutes les compétences de cette table.' } };
}
/** Effets chiffrés des compétences. */
export function learn(f: DraftFig, sk: Skill) {
  f.competences = [...(f.competences ?? []), sk];
  if (sk.nom === 'Maîtrise du tir') f.adj = { ...f.adj, tir: (f.adj?.tir ?? 0) + 1 };
  if (sk.nom === 'Maîtrise du corps à corps') f.adj = { ...f.adj, cac: (f.adj?.cac ?? 0) + 1 };
  if (sk.nom === 'Hybride de pourceau') f.adj = { ...f.adj, mvt: (f.adj?.mvt ?? 0) + 2 };
}

/** Exploration : dés, relances (1, +1 en cas de victoire), total. */
export function exploreDice(c: Campaign, s: CampSide): number[] {
  const n = exploDice(c.played + 1) + s.explo.filter(x => x === 'Dés supplémentaires').length;
  return Array.from({ length: n }, d6);
}
export const rerollsAllowed = (s: CampSide, won: boolean) => 1 + (won ? 1 : 0) + s.explo.filter(x => x === 'Relance').length;
export function exploTotal(s: CampSide, dice: number[]) {
  return dice.reduce((a, b) => a + b, 0) + s.explo.filter(x => x === 'Recherche').length - s.explo.filter(x => x === 'Demi-tour').length;
}
export const exploTablesFor = (c: Campaign) => exploTables(c.played + 1);
/** Lieu trouvé (déjà découvert : « Pillé », rien). */
export function findLieu(s: CampSide, table: ExploTableId, total: number): Lieu | null {
  const l = lieuOf(table, total);
  if (!l || s.lieux.includes(l.nom)) return null;
  return l;
}
/** Butin : 10 × le résultat (+10 avec le Pot de manne). */
export const loot = (s: CampSide, total: number) => total * 10 + (s.pot ? 10 : 0);

/** Recrue de base (Survivant) ajoutée sans équipement. */
export function addSurvivor(s: CampSide): string | null {
  const id = SURVIVANT[rootOf(s.draft.faction)]; const u = id && unitsOf(s.draft.faction)[id];
  if (!u) return null;
  s.draft.figurines.push({ uid: uid(), unite: id, nom: `${u.nom} (survivant)`, options: [], equip: [] });
  return u.nom;
}

/** Points de victoire de campagne. */
export const vpcFor = (r: Result) => (r === 'victoire' ? VPC.victoire : r === 'defaite' ? VPC.defaite : VPC.egalite);

/**
 * Phase de Campagne de la bande IA, entièrement automatique : survie et
 * traumatismes, promotions, expérience et compétences, exploration (butin),
 * puis elle se renforce jusqu'au seuil de la prochaine partie.
 */
export function aiPhase(c: Campaign, o: Outcome): string[] {
  const s = c.foe, d = s.draft, out: string[] = [];
  const meName = c.me.draft.nom;
  d.figurines.forEach(f => { f.absent = false; });
  for (const id of o.ooa) {
    const f = d.figurines.find(x => x.uid === id); if (!f) continue;
    if (!isElite(d, f)) { const r = d6(); if (troopDies(r)) { d.figurines = d.figurines.filter(x => x !== f); out.push(`${f.nom} : ${r}, morte.`); } else out.push(`${f.nom} : ${r}, survit.`); }
    else out.push(applyTrauma(s, f, d66(), meName));
  }
  const exploits = Object.values(o.exploits).reduce((a, b) => a + b, 0);
  out.push(...promote(s, exploits));
  for (const f of d.figurines) if (isElite(d, f) && o.played.includes(f.uid)) {
    const rolls = gainXp(f, 1 + ((o.exploits[f.uid] ?? 0) > 0 ? 1 : 0));
    for (let k = 0; k < rolls; k++) {
      const a = rollSkill(SKILL_IDS[Math.floor(Math.random() * 4)], f, s.mecene).skill;
      learn(f, a); out.push(`${f.nom} apprend « ${a.nom} ».`);
    }
  }
  const dice = Array.from({ length: exploDice(c.played + 1) }, d6);
  const tot = dice.reduce((a, b) => a + b, 0);
  s.coffre += tot * 10; out.push(`Exploration : ${dice.join(' + ')} = ${tot} → +${tot * 10} ducats.`);
  // Renforts et équipement : la bande grandit jusqu'au prochain seuil, payés avec son Coffre-fort.
  const before = bandValue(d), target = seuilOf(c.played + 2)[0];
  d.budget = Math.min(target, before + s.coffre);
  growDraft(d);
  const spent = bandValue(d) - before;
  s.coffre -= Math.max(0, spent);
  if (spent > 0) out.push(`Intendance : ${spent} ducats de recrues et d’équipement (valeur de la bande ${bandValue(d)}).`);
  return out;
}

/** Clôt la partie : points de victoire de campagne, partie suivante. */
export function closeGame(c: Campaign, result: Result) {
  c.me.vpc += vpcFor(result);
  c.foe.vpc += vpcFor(result === 'victoire' ? 'defaite' : result === 'defaite' ? 'victoire' : 'egalite');
  c.played++;
}

/** Fiche de bande pour l'affichage (valeur, ÉLITES, absents). */
export function sideSummary(c: Campaign, s: CampSide) {
  const d = s.draft;
  return { value: bandValue(d), figs: d.figurines.length, elites: eliteCount(d), seuil: seuilOf(nextGame(c)) };
}
export { seuilOf, MECENES, mecenesFor, rootOf };
