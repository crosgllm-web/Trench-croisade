// ---------------------------------------------------------------------------
// Constructeur de bande, dans le jeu (reprend le « Registre des bandes »).
//
// Le brouillon est au format « registre-trench-crusade » (compatible avec
// l'export du Registre) ; à l'enregistrement il est converti en bande du
// moteur par fromRegistre. Toutes les factions et variantes du catalogue,
// leurs armureries (coûts, limites, réservé aux ÉLITES), options et
// mercenaires sont proposés.
// ---------------------------------------------------------------------------

import { FACTIONS, MERCS, EQ, MERC_RULES, type CatArmory, type CatFaction, type CatUnit } from '../data/catalogue';
import { fromRegistre, type Registre } from '../data/registre';
import { saveCustomWarband, uid, type GameState, type MiniState } from '../game/state';
import type { Warband } from '../data/types';
import { esc, unitCard } from './cards';
import { LISTES, STYLE_LABEL, listesOf, type ListeType } from '../data/bandesTypes';
import { libraryIndex, unitModels, libraryChoice, GENERATED, fileModelKey, type LibEntry } from '../three/figures';
import { designKey } from '../three/minis/designs';
import { showPreview } from '../three/preview';

export interface Equip { eq: string; inclus?: boolean; cout?: number; gloire?: number; /** Campagne : pièce déjà possédée avant l'Intendance en cours. */ owned?: boolean }
export interface DraftFig {
  uid: string; unite: string; merc?: boolean; nom: string; options: string[]; equip: Equip[];
  // --- campagne
  /** Points d'expérience (ÉLITES). */
  xp?: number;
  /** Cicatrices de combat. */
  cicatrices?: number;
  /** Séquelles de la table des traumatismes. */
  sequelles?: string[];
  /** Compétences apprises. */
  competences?: { nom: string; texte: string }[];
  /** Troupe promue ÉLITE. */
  promu?: boolean;
  /** Ne peut pas servir à la prochaine partie. */
  absent?: boolean;
  /** Ajustements de caractéristiques (compétences, séquelles). */
  adj?: { mvt?: number; tir?: number; cac?: number; arm?: number };
  /** Modèle 3D choisi : fichier de la bibliothèque, '' = figurine générée, absent = celui de l'unité (page des figurines). */
  modele?: string;
}
export interface Draft { id: string; nom: string; faction: string; budget: number; figurines: DraftFig[]; notes?: string }

const LS = 'tc-registre';
export function drafts(): Draft[] { try { return JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { return []; } }
function saveDraft(d: Draft) { localStorage.setItem(LS, JSON.stringify([...drafts().filter(x => x.id !== d.id), d])); }
export function deleteDraft(id: string) { localStorage.setItem(LS, JSON.stringify(drafts().filter(x => x.id !== id))); }
/** Brouillon d'une bande enregistrée (id du moteur « reg-<id> »). */
export const draftOf = (warbandId: string) => drafts().find(d => `reg-${d.id}` === warbandId);

// ------------------------------------------------------------ catalogue
const fac = (id: string): CatFaction => FACTIONS[id];
const parentOf = (id: string) => fac(id).parent ?? id;
export function unitsOf(fid: string): Record<string, CatUnit> {
  const f = fac(fid), p = f.parent ? fac(f.parent) : undefined;
  return Object.keys(f.unites).length ? f.unites : p?.unites ?? {};
}
function unitOf(fid: string, fig: DraftFig): CatUnit | undefined {
  return fig.merc ? MERCS[fig.unite] : unitsOf(fid)[fig.unite] ?? (fac(fid).parent ? fac(fac(fid).parent!).unites[fig.unite] : undefined);
}
export function mercsFor(fid: string): [string, CatUnit][] {
  const p = parentOf(fid);
  return Object.entries(MERCS).filter(([, u]) => !u.factions || u.factions.includes(p) || u.factions.includes(fid));
}
const armory = (fid: string) => fac(fid).armurerie ?? (fac(fid).parent ? fac(fac(fid).parent!).armurerie : []) ?? [];

const armLine = (fid: string, eq: string) => armory(fid).find(a => a.eq === eq);
const tagsOf = (restr?: string) => (restr ?? '').split(/,\s*/).map(t => t.trim()).filter(Boolean);
const hasTenon = (fid: string, eq: string) => /Tenon de baïonnette/i.test(armLine(fid, eq)?.restr ?? '') || /tenon de baïonnette/i.test(EQ[eq]?.regles ?? '');
const comboOf = (fid: string, eq: string) => /Combo bouclier/i.test(armLine(fid, eq)?.restr ?? '') || /COMBO BOUCLIER/i.test(EQ[eq]?.mots ?? '');
export const CAT_LABEL: Record<string, string> = { tir: 'Armes de tir', cac: 'Corps à corps', grenade: 'Grenades', armure: 'Armures', bouclier: 'Boucliers', materiel: 'Matériel', special: 'Spécial', pouvoir: 'Pouvoirs' };
const CATS = ['tir', 'cac', 'grenade', 'armure', 'bouclier', 'materiel', 'special', 'pouvoir'];
/** Restrictions « de groupe » : une seule pièce par figurine portant cette mention. */
const EXCLUSIVE = /^(Coiffe|Sanctuaire de combat|Formule alchimique)$/i;

/** Raisons qui empêchent cette figurine de recevoir cette pièce (sans regarder ses autres pièces). */
function whyNot(fid: string, fig: DraftFig, a: CatArmory): string[] {
  const u = unitOf(fid, fig), e = EQ[a.eq], why: string[] = [];
  if (!u || !e) return ['absent du catalogue'];
  // « Seulement des pièces coûtant 10 ducats ou moins » (texte d'équipement de l'unité).
  const cap = u.equip_txt?.match(/co[uû]tant (\d+) ducats ou moins/i);
  if (cap && a.cout > +cap[1]) why.push(`pièces de ${cap[1]} ducats au plus pour cette unité`);
  const res = a.reserve ?? [];
  const names = () => res.map(r => unitsOf(fid)[r]?.nom ?? r).join(', ');
  if (a.elite && res.length) { if (!u.elite && !res.includes(fig.unite)) why.push(`réservé aux ÉLITES et à : ${names()}`); }
  else if (a.elite) { if (!u.elite) why.push('réservé aux ÉLITES'); }
  else if (res.length && !res.includes(fig.unite)) why.push(`réservé à : ${names()}`);
  if (/armure mécanisée/i.test(a.restr) && !a.elite && !res.length && !fig.equip.some(x => /mécanisée/i.test(EQ[x.eq]?.nom ?? '')) && !/mécanisé/i.test(u.nom)) why.push('il faut une armure mécanisée');
  if ((u.interdit ?? []).includes(e.cat)) why.push(`${(CAT_LABEL[e.cat] ?? e.cat).toLowerCase()} interdit(e)s pour cette unité`);
  if (u.autorise && !u.autorise.includes(a.eq)) why.push(u.autorise.length ? 'hors de sa liste autorisée' : 'aucun équipement pour cette unité');
  return why;
}

/** Combinaisons interdites dans l'équipement d'une figurine (mains, armure, bouclier, baïonnette…). */
export function loadoutIssues(fid: string, fig: DraftFig): string[] {
  const out: string[] = [];
  const items = fig.equip.filter(e => EQ[e.eq]).map(e => ({ e, d: EQ[e.eq]!, a: armLine(fid, e.eq) }));
  // FORT : une arme de mêlée LOURD à deux mains se tient comme une arme à une main (grande hache + épée), sauf ENCOMBRANT.
  const u = unitOf(fid, fig);
  const fort = !!u && (u.mots.includes('FORT') || fig.options.some(o => /^(Gagne|Mot-clé)[^(;.]*FORT/.test(u.options?.find(x => x.id === o)?.texte ?? '')));
  const mainsOf = (d: { cat: string; mains: number; mots: string }) => d.cat === 'cac' && d.mains === 2 && fort && /LOURD/.test(d.mots) && !/ENCOMBRANT/.test(d.mots) ? 1 : d.mains || 1;
  const hands = (cat: string) => items.filter(x => x.d.cat === cat).reduce((n, x) => n + mainsOf(x.d), 0);
  // Unités à bras multiples (Amalgame : « Jusqu’à 6 armes de tir/CàC, 2 exemplaires max d’une même arme »).
  const multi = unitOf(fid, fig)?.equip_txt?.match(/Jusqu.à (\d+) armes/i);
  if (multi) {
    const w = items.filter(x => x.d.cat === 'tir' || x.d.cat === 'cac');
    if (w.reduce((n, x) => n + (x.d.mains === 2 ? 2 : 1), 0) > +multi[1]) out.push(`trop d’armes (${multi[1]} mains au maximum)`);
    const ids = w.map(x => x.e.eq); if (ids.some(id => ids.filter(y => y === id).length > 2)) out.push('2 exemplaires au plus d’une même arme');
  } else {
    if (hands('tir') > 2) out.push('trop d’armes de tir (2 mains au maximum)');
    if (hands('cac') > 2) out.push('trop d’armes de corps à corps (2 mains au maximum)');
  }
  if (new Set(items.filter(x => x.d.cat === 'grenade').map(x => x.e.eq)).size > 1) out.push('un seul type de grenade');
  if (items.filter(x => x.d.cat === 'armure').length > 1) out.push('une seule armure');
  const shields = items.filter(x => x.d.cat === 'bouclier');
  if (shields.length > 1) out.push('un seul bouclier');
  if (shields.length) {
    const shCombo = shields.some(x => comboOf(fid, x.e.eq));
    for (const x of items) if ((x.d.cat === 'tir' || x.d.cat === 'cac') && mainsOf(x.d) === 2 && !(shCombo && comboOf(fid, x.e.eq)))
      out.push(`${x.d.nom} : arme à 2 mains avec un bouclier (il faut « Combo bouclier » des deux côtés)`);
  }
  if (items.some(x => x.e.eq === 'baionnette') && !items.some(x => x.d.cat === 'tir' && hasTenon(fid, x.e.eq)))
    out.push('Baïonnette : il faut une arme de tir à tenon de baïonnette (fusil à verrou, semi-automatique…)');
  const mat = items.filter(x => x.d.cat === 'materiel' || x.d.cat === 'special').map(x => x.d.nom);
  const dup = [...new Set(mat.filter((n, i) => mat.indexOf(n) !== i))];
  if (dup.length) out.push('matériel en double : ' + dup.join(', '));
  const groups = new Map<string, string[]>();
  for (const x of items) for (const t of tagsOf(x.a?.restr)) if (EXCLUSIVE.test(t)) groups.set(t, [...(groups.get(t) ?? []), x.d.nom]);
  for (const [t, n] of groups) if (n.length > 1) out.push(`une seule pièce « ${t} » (${n.join(', ')})`);
  for (const x of items) {
    if (/1 par figurine/i.test(x.a?.restr ?? '') && items.filter(y => y.e.eq === x.e.eq).length > 1 && !out.some(o => o.startsWith(x.d.nom + ' :'))) out.push(`${x.d.nom} : 1 par figurine`);
    if (x.e.inclus || !x.a) continue;
    const w = whyNot(fid, fig, x.a); if (w.length) out.push(`${x.d.nom} : ${w.join(', ')}`);
  }
  return out;
}

/** Nombre d'exemplaires achetés d'une pièce dans toute la bande. */
const bandCount = (d: Draft, eq: string) => d.figurines.reduce((k, f) => k + f.equip.filter(e => e.eq === eq && !e.inclus).length, 0);

/** Ce qui empêche d'ajouter cette pièce maintenant (règles, limites, combinaisons avec le reste). */
export function blockers(d: Draft, fig: DraftFig, a: CatArmory): string[] {
  const why = whyNot(d.faction, fig, a);
  if (a.limite != null && bandCount(d, a.eq) >= a.limite) why.push(`limite de la bande atteinte (${a.limite})`);
  const before = new Set(loadoutIssues(d.faction, fig));
  const after = loadoutIssues(d.faction, { ...fig, equip: [...fig.equip, { eq: a.eq, cout: a.cout, gloire: a.gloire }] });
  for (const w of after) if (!before.has(w) && !why.some(x => w.endsWith(x))) why.push(w.replace(EQ[a.eq]!.nom + ' : ', ''));
  return why;
}

export interface Totals { ducats: number; gloire: number; figs: { cost: number; glory: number }[]; warnings: string[] }
export function totals(d: Draft): Totals {
  const warnings: string[] = [];
  const figs = d.figurines.map(f => {
    const u = unitOf(d.faction, f);
    let cost = u?.cout ?? 0, glory = u?.gloire ?? 0;
    for (const e of f.equip) { if (!e.inclus) { cost += e.cout ?? 0; glory += e.gloire ?? 0; } }
    for (const o of f.options) cost += u?.options?.find(x => x.id === o)?.cout ?? 0;
    return { cost, glory };
  });
  const ducats = figs.reduce((n, f) => n + f.cost, 0), gloire = figs.reduce((n, f) => n + f.glory, 0);
  if (ducats > d.budget) warnings.push(`Budget dépassé : ${ducats} ducats pour ${d.budget}.`);
  // Effectifs minimum et maximum.
  for (const [id, u] of Object.entries(unitsOf(d.faction))) {
    const n = d.figurines.filter(f => !f.merc && f.unite === id).length;
    if (u.min && n < u.min) warnings.push(`${u.nom} : ${u.min} au minimum (${n}).`);
    if (u.max != null && n > u.max) warnings.push(`${u.nom} : ${u.max} au maximum (${n}).`);
  }
  for (const [id, u] of mercsFor(d.faction)) {
    const n = d.figurines.filter(f => f.merc && f.unite === id).length;
    if (u.max != null && n > u.max) warnings.push(`${u.nom} (mercenaire) : ${u.max} au maximum.`);
  }
  // Limites d'armurerie, sur toute la bande.
  for (const a of armory(d.faction)) {
    if (a.limite == null) continue;
    const n = d.figurines.reduce((k, f) => k + f.equip.filter(e => e.eq === a.eq && !e.inclus).length, 0);
    if (n > a.limite) warnings.push(`${EQ[a.eq]?.nom ?? a.eq} : limite ${a.limite} (${n}).`);
  }
  for (const f of d.figurines) for (const w of loadoutIssues(d.faction, f)) warnings.push(`${f.nom} — ${w}`);
  // Options limitées (ex. « 0-1 par bande »).
  for (const [id, u] of [...Object.entries(unitsOf(d.faction)), ...mercsFor(d.faction)]) for (const o of u.options ?? []) {
    if (o.max == null) continue;
    const n = d.figurines.filter(f => f.unite === id && f.options.includes(o.id)).length;
    if (n > o.max) warnings.push(`${u.nom} — option « ${o.nom} » : ${o.max} au maximum (${n}).`);
  }
  if (!d.figurines.length) warnings.push('Aucune figurine.');
  return { ducats, gloire, figs, warnings };
}

function newFig(fid: string, unite: string, merc = false, nameHint?: string): DraftFig {
  const u = merc ? MERCS[unite] : unitsOf(fid)[unite];
  const arm = armory(fid);
  const equip: Equip[] = (u.base ?? []).map(b => {
    const a = arm.find(x => x.eq === b.eq);
    return { eq: b.eq, inclus: b.inclus || merc || !a, cout: a?.cout ?? 0, gloire: a?.gloire ?? 0 };
  });
  return { uid: uid(), unite, merc, nom: nameHint ?? u.nom, options: [], equip };
}

// ------------------------------------------------------------ bandes types
const statOf = (s: string) => { const m = s.replace('−', '-').match(/([+-]?\d+)/); return m ? +m[1] : 0; };
const rangeOf = (eq: string) => { const m = EQ[eq]?.portee?.match(/(\d+)/); return m ? +m[1] : 0; };
const isRifle = (eq: string) => /fusil|arquebuse|djézaïl|carabine|mousquet/i.test(EQ[eq]?.nom ?? '');

/**
 * Rôle d'une figurine dans la bande type, d'après le guide « Créer sa bande » :
 * - tir : fusil pour qui garde un objectif de son côté (v pair), arme à
 *   chevrotine pour qui avance au contact (v impair), baïonnette en mêlée ;
 * - cac : épée + bouclier (ancre d'objectif, v pair) ou deux armes à une main
 *   (deux attaques, deux fois plus de marqueurs de sang, v impair), et des
 *   grenades ou un Molotov pour préparer la charge ;
 * - musicien : instrument (une main) et pistolet ou gourdin.
 */
type Role = 'tir' | 'cac' | 'musicien';

/** Équipe une figurine selon son rôle, dans la limite de `cap` ducats, sans enfreindre les règles. */
function kitOut(d: Draft, fig: DraftFig, role: Role, cap: number, v = 0) {
  const fid = d.faction, u = unitOf(fid, fig);
  const spent = () => fig.equip.reduce((n, e) => n + (e.inclus ? 0 : e.cout ?? 0), 0);
  const free = () => cap - spent();
  const ok = (a?: CatArmory) => !!a && !(a.gloire ?? 0) && a.cout <= free() && !blockers(d, fig, a).length;
  const take = (a?: CatArmory) => { if (a && ok(a)) { fig.equip.push({ eq: a.eq, cout: a.cout, gloire: a.gloire }); return true; } return false; };
  const lines = armory(fid).filter(a => EQ[a.eq]);
  const line = (id: string) => lines.find(a => a.eq === id);
  const has = (cat: string) => fig.equip.some(e => EQ[e.eq]?.cat === cat);
  const of = (cat: string, f: (a: CatArmory) => boolean = () => true) => lines.filter(a => EQ[a.eq].cat === cat && f(a));
  const best = (list: CatArmory[], score: (a: CatArmory) => number) => list.filter(ok).sort((x, y) => score(y) - score(x))[0];
  const cheapest = (list: CatArmory[]) => best(list, a => -a.cout);
  const sniper = /sniper|tireur/i.test(u?.nom ?? '');
  const fort = (u?.mots ?? []).includes('FORT') || fig.options.some(o => /fort/i.test(o));
  const chief = !!u?.mots.includes('CHEF'), elite = !!u?.elite;
  // Armes de mêlée à une main, de la moins chère « qui convient » : pas le couteau (−1 dé) s'il y a mieux.
  const oneHand = of('cac', a => EQ[a.eq].mains === 1 && a.eq !== 'baionnette');
  const goodOneHand = () => best(oneHand, a => (/\+1 DÉ/.test(EQ[a.eq].mots) && !/BLESSURE/.test(EQ[a.eq].mots) ? 8 : 0) + (/CRITIQUE/.test(EQ[a.eq].mots) || a.eq === 'epee_hache' ? 5 : 0) + (a.eq === 'couteau_tranchee' ? -20 : 0) - Math.max(0, a.cout - 5));
  const sideArm = () => best(oneHand, a => (a.eq === 'couteau_tranchee' ? -20 : 0) - a.cout);
  const armour = (renforcee: boolean) => {
    if (has('armure')) return;
    const std = line('armure_standard'), ren = line('armure_renforcee');
    if (!(renforcee && take(ren))) take(std) || take(cheapest(of('armure')));
  };
  // 1. Le CHEF et les ÉLITES qui font tourner la bande sont protégés en premier.
  if (chief && free() >= 30) armour(free() >= 70);
  else if (elite && free() >= 25) armour(false);
  if (role === 'musicien') {
    take(line('instrument'));
    take(line('pistolet')) || take(sideArm());
  } else if (role === 'tir' && !has('tir')) {
    const guns = of('tir', a => EQ[a.eq].mains === 2 && !/LOURD/.test(EQ[a.eq].mots) || (fort && EQ[a.eq].mains === 2));
    const rifle = sniper ? best(guns, a => (/sniper/i.test(a.eq) ? 100 : 0) + rangeOf(a.eq) - a.cout)
      : best(guns.filter(a => rangeOf(a.eq) >= 18 && a.cout <= 15), a => (a.eq === 'fusil_verrou' ? 50 : isRifle(a.eq) ? 20 : 0) - a.cout);
    const shotgun = best(guns.filter(a => rangeOf(a.eq) <= 12 && a.cout <= 15), a => (/\+1 DÉ/.test(EQ[a.eq].mots) ? 20 : 0) - a.cout);
    (v % 2 && !sniper ? take(shotgun) || take(rifle) : take(rifle) || take(shotgun)) || take(cheapest(of('tir')));
    // Une arme de mêlée pour tout le monde : la baïonnette (2) si l'arme a un tenon, sinon la moins chère qui convient.
    if (!has('cac')) take(line('baionnette')) || take(sideArm());
  } else if (role === 'cac' && !has('cac')) {
    // ÉLITES fortes ou FORTES : une grosse arme ; sinon épée + bouclier ou deux armes.
    const big = best(of('cac', a => EQ[a.eq].mains === 2 && a.eq !== 'baionnette' && (fort || !/LOURD/.test(EQ[a.eq].mots) || elite)), a => a.cout);
    if ((fort || (elite && !chief)) && v % 2 && big && big.cout <= free() * 0.5) take(big);
    if (!has('cac')) {
      take(goodOneHand());
      if (v % 2) take(line('epee_hache')) || take(sideArm());
      else take(line('bouclier_tranchee')) || take(cheapest(of('bouclier')));
    }
    if (!has('cac')) take(sideArm()) || take(big);
    // Préparer la charge : Molotov ou grenades (ignorent le couvert).
    if (!has('grenade')) take(best(of('grenade'), a => (/FEU/.test(EQ[a.eq].mots) ? 3 : 0) - a.cout));
    if (!has('tir') && (chief || elite)) take(line('pistolet'));
  }
  if (!has('cac') && !has('tir')) take(sideArm());
  // 2. Les autres ÉLITES : une armure s'il reste de quoi.
  if ((chief || elite) && free() >= 15) armour(chief && free() >= 40);
}

/** Bande type : une liste écrite du guide si elle existe pour ce budget, sinon le générateur. */
export function starterDraft(fid: string, budget = fac(fid).budget ?? 700, style: 'tenir' | 'frapper' | 'gen' = 'tenir'): Draft {
  const l = style === 'gen' ? undefined : listesOf(fid).find(x => x.budget === budget && x.style === style);
  if (l) return listeDraft(l);
  const d: Draft = { id: 'type-' + fid, nom: `Bande type · ${budget} ducats`, faction: fid, budget, figurines: [] };
  return growDraft(d);
}

/** Construit le brouillon d'une liste écrite. */
export function listeDraft(l: ListeType): Draft {
  const d: Draft = { id: `type-${l.faction}-${l.budget}-${l.style}`, nom: `${STYLE_LABEL[l.style]} · ${l.budget} ducats`, faction: l.faction, budget: l.budget, figurines: [],
    notes: `Pour : ${l.pour}.\n` + l.jeu.map(j => '• ' + j).join('\n') };
  const arm = armory(l.faction);
  for (const lf of l.figs) for (let i = 0; i < (lf.x ?? 1); i++) {
    const f = newFig(l.faction, lf.u);
    f.options = [...(lf.o ?? [])];
    for (const eq of lf.e ?? []) { const a = arm.find(x => x.eq === eq); f.equip.push({ eq, cout: a?.cout ?? 0, gloire: a?.gloire ?? 0 }); }
    const base = lf.nom ?? f.nom, same = d.figurines.filter(x => x.nom === base || x.nom.startsWith(base + ' ')).length;
    f.nom = same ? `${base} ${same + 1}` : base;
    d.figurines.push(f);
  }
  return d;
}

/**
 * Complète une bande (recrues et équipement) jusqu'à son budget, selon l'ordre du
 * guide « Créer sa bande » : le CHEF et les ÉLITES qui font tourner la bande,
 * puis assez de figurines (le moral et les objectifs se jouent au nombre), une
 * arme de mêlée pour chacune, une arme de tir selon le rôle, les améliorations
 * de caractéristique (Légionnaire, Compagnon de la Mouche, Force du fanatique)
 * avant les armes chères, la protection sur les figurines chères, et pas de
 * « sapin de Noël ». Sert aussi à faire grandir la bande de l'IA en campagne.
 */
export function growDraft(d: Draft): Draft {
  const fid = d.faction, budget = d.budget;
  const units = Object.entries(unitsOf(fid)).filter(([, u]) => !(u.gloire ?? 0) && !/uniquement par/i.test(u.equip_txt ?? ''));
  const count = (id: string) => d.figurines.filter(f => !f.merc && f.unite === id).length;
  const room = () => d.budget - totals(d).ducats;
  const canArm = (u: CatUnit) => !(['tir', 'cac'].every(c => (u.interdit ?? []).includes(c))) && !(u.autorise && !u.autorise.length);
  let n = d.figurines.length;
  const roleOf = (u: CatUnit, i: number): Role => {
    const t = statOf(u.tir), c = statOf(u.cac);
    // Ce que l'unité a le droit de porter décide d'abord (Héraut : armes de tir seulement).
    const allowed = (cat: string) => !(u.interdit ?? []).includes(cat) && (!u.autorise || u.autorise.some(e => EQ[e]?.cat === cat));
    if (!allowed('cac') && allowed('tir')) return 'tir';
    if (!allowed('tir') && allowed('cac')) return 'cac';
    if (/sniper|tireur/i.test(u.nom)) return 'tir';
    if (c > t) return 'cac';
    if (t > c) return 'tir';
    return i % 5 === 1 || i % 5 === 3 ? 'cac' : 'tir';
  };
  const add = (id: string, cap: number, role?: Role) => {
    const u = unitsOf(fid)[id]; if (u.cout > room()) return false;
    const f = newFig(fid, id); const k = count(id); if (k) f.nom = `${f.nom} ${k + 1}`;
    d.figurines.push(f); n++;
    if (canArm(u)) kitOut(d, f, role ?? roleOf(u, n), Math.min(cap, room()), n);
    if (totals(d).ducats > d.budget) { d.figurines.pop(); n--; return false; }
    return true;
  };
  // 1. Le CHEF (bien protégé) et les minimums.
  const chefCap = budget >= 650 ? 75 : 50;
  for (const [id, u] of units) while (count(id) < (u.min ?? 0)) if (!add(id, u.mots.includes('CHEF') ? chefCap : u.elite ? 40 : 15)) break;
  if (!d.figurines.some(f => unitOf(fid, f)?.mots.includes('CHEF'))) { const chef = units.find(([, u]) => u.mots.includes('CHEF')); if (chef) add(chef[0], chefCap); }
  // 2. Une ou deux ÉLITES de soutien (aura, soins, Marionnettiste), les moins chères d'abord.
  const elites = units.filter(([id, u]) => u.elite && count(id) === 0 && canArm(u) && !u.mots.includes('CHEF')).sort((a, b) => a[1].cout - b[1].cout);
  for (const [id] of elites.slice(0, budget >= 600 ? 2 : 1)) if (d.figurines.length < 4) add(id, 35);
  // 3. Assez de figurines : un noyau bon marché, équipé au plus juste, plus quelques spécialistes.
  const troops = units.filter(([, u]) => !u.elite && (canArm(u) || (u.autorise && !u.autorise.length))).sort((a, b) => a[1].cout - b[1].cout);
  const core = troops.find(([, u]) => u.max == null) ?? troops[0];
  const specials = troops.filter(t => t !== core && t[1].cout <= 70);
  const musician = !!armory(fid).find(a => a.eq === 'instrument') && !d.figurines.some(f => f.equip.some(e => e.eq === 'instrument'));
  let k = 0, guard = 0, music = musician;
  const maxFigs = Math.max(14, d.figurines.length + 4);
  while (guard++ < 30 && core && room() >= core[1].cout + 8 && d.figurines.length < maxFigs) {
    const sp = specials[k % Math.max(1, specials.length)];
    const pick = k % 4 === 2 && sp && (sp[1].max == null || count(sp[0]) < sp[1].max) && sp[1].cout + 20 <= room() ? sp : core;
    if (pick[1].max != null && count(pick[0]) >= pick[1].max) break;
    const role: Role | undefined = music && pick === core && k === 1 ? 'musicien' : undefined;
    if (!add(pick[0], role ? 24 : pick === core ? 16 : 25, role)) break;
    if (role) music = false;
    k++;
  }
  // 4. Ce qui reste, dans l'ordre du guide.
  const figs = () => d.figurines.map((f, i) => ({ f, i, u: unitOf(fid, f)! })).filter(x => x.u && canArm(x.u));
  const isTroop = (x: { u: CatUnit }) => !x.u.elite;
  //  a. Améliorations de caractéristique (+1 dé vaut plus qu'une arme), sur la moitié au plus des troupes d'une unité.
  for (const x of figs()) {
    if (x.f.options.length || x.f.merc) continue;
    const role = x.f.equip.some(e => EQ[e.eq]?.cat === 'tir' && (EQ[e.eq]!.mains === 2)) ? 'tir' : 'cac';
    const opts = (x.u.options ?? []).filter(o => /l[ée]gionnaire|compagnon|force du/i.test(o.nom) && (o.cout ?? 0) <= room())
      .filter(o => !/\((tir|càc|cac)\)/i.test(o.nom) || (role === 'tir' ? /tir/i.test(o.nom) : /c[àa]c/i.test(o.nom)));
    const o = opts[0]; if (!o) continue;
    const same = d.figurines.filter(f => f.unite === x.f.unite);
    if (same.filter(f => f.options.includes(o.id)).length * 2 + 2 > same.length) continue;
    if (o.max != null && d.figurines.filter(f => f.unite === x.f.unite && f.options.includes(o.id)).length >= o.max) continue;
    x.f.options.push(o.id);
    if (totals(d).ducats > d.budget) x.f.options.pop();
  }
  //  b. Protection et grenades sur les figurines chères et exposées, puis les troupes de mêlée.
  const order = figs().sort((a, b) => (+!!b.u.mots.includes('CHEF') - +!!a.u.mots.includes('CHEF')) || (+b.u.elite - +a.u.elite) || (b.u.cout - a.u.cout));
  for (const x of order) {
    if (room() < 5) break;
    const extra = x.u.mots.includes('CHEF') ? 45 : x.u.elite ? 20 : 12;
    const spent = x.f.equip.reduce((s, e) => s + (e.inclus ? 0 : e.cout ?? 0), 0);
    const role: Role = x.f.equip.some(e => e.eq === 'instrument') ? 'musicien' : x.f.equip.some(e => EQ[e.eq]?.cat === 'tir' && EQ[e.eq]!.mains === 2) ? 'tir' : 'cac';
    kitOut(d, x.f, role, spent + Math.min(room(), extra), x.i);
    if (isTroop(x) && role === 'cac' && room() >= 5) {
      const g = armory(fid).filter(a => EQ[a.eq]?.cat === 'grenade' && !a.gloire && a.cout <= Math.min(room(), 10) && !blockers(d, x.f, a).length).sort((a, b) => a.cout - b.cout)[0];
      if (g && !x.f.equip.some(e => EQ[e.eq]?.cat === 'grenade')) x.f.equip.push({ eq: g.eq, cout: g.cout, gloire: g.gloire });
    }
    if (totals(d).ducats > d.budget) { /* ne devrait pas arriver */ x.f.equip.pop(); }
  }
  //  c. S'il reste vraiment de quoi : une armure aux tireurs qui tiendront un objectif à découvert.
  for (const x of figs()) {
    const a = armory(fid).find(l => l.eq === 'armure_standard');
    if (!a || room() < a.cout || !isTroop(x) || x.f.equip.some(e => EQ[e.eq]?.cat === 'armure') || !x.f.equip.some(e => isRifle(e.eq))) continue;
    if (!blockers(d, x.f, a).length) x.f.equip.push({ eq: a.eq, cout: a.cout, gloire: a.gloire });
  }
  return d;
}

/** Les bandes types d'une faction : listes écrites du guide, puis la bande générée. */
export function startersOf(fid: string, budget: number): { key: string; label: string }[] {
  return [
    ...listesOf(fid).map((l, i) => ({ key: 'l' + LISTES.indexOf(l), label: `${STYLE_LABEL[l.style]} · ${l.budget} d. (ton guide)` })),
    { key: 'gen', label: `Générée selon le guide · ${budget} d.` },
  ];
}

/** Bandes types de toutes les factions et variantes (moteur). */
let starterCache: Warband[] | null = null;
export function starterWarbands(): Warband[] {
  if (starterCache) return starterCache;
  const reg: Registre = { format: 'registre-trench-crusade', bandes: Object.keys(FACTIONS).flatMap(fid => {
    const ds = listesOf(fid).length ? listesOf(fid).map(listeDraft) : [starterDraft(fid)];
    return ds.map(d => ({ ...d, nom: listesOf(fid).length ? `${d.nom} (guide)` : d.nom, figurines: d.figurines.map(f => ({ ...f })) }));
  }) };
  starterCache = fromRegistre(reg).bands;
  return starterCache;
}

/** Convertit un brouillon en bande du moteur. */
export function toWarband(d: Draft): { band?: Warband; warnings: string[] } {
  const r = fromRegistre({ format: 'registre-trench-crusade', bandes: [{ ...d, figurines: d.figurines.map(f => ({ ...f })) }] });
  return { band: r.bands[0], warnings: r.warnings };
}

// ------------------------------------------------------------------- UI
const money = (c?: number, g?: number) => [c ? `${c} d.` : '', g ? `${g} ☼` : ''].filter(Boolean).join(' ') || 'gratuit';

/** Intendance de campagne : achats payés avec le Coffre-fort, ventes à moitié prix. */
export interface CampMode { coffre: number; credit: number; gloire: number; title: string; onSave: (d: Draft, left: { coffre: number; credit: number; gloire: number }) => void; onCancel: () => void }

export class Builder {
  d: Draft;
  private base?: { ducats: number; gloire: number; figs: Set<string> };
  /** Ducats perdus en ventes (moitié du prix) et figurines renvoyées. */
  private loss = 0;
  /** Figurine dont la fiche est ouverte (uid). */
  private sel: string | null = null;
  private showAll = false;
  private pcat = '';
  private startKey = '';
  /** Bibliothèque de modèles 3D (index.json), pour le choix du modèle de chaque figurine. */
  private lib: Record<string, LibEntry> = {};
  constructor(private host: HTMLElement, init: Draft | null, private onDone: (saved?: Warband) => void, private camp?: CampMode) {
    const fid = init?.faction ?? 'antioche';
    this.d = init ? structuredClone(init) : { id: uid(), nom: 'Nouvelle bande', faction: fid, budget: fac(fid).budget ?? 700, figurines: [] };
    if (camp) {
      this.d.figurines.forEach(f => f.equip.forEach(e => { e.owned = true; }));
      const t = totals(this.d);
      this.base = { ducats: t.ducats, gloire: t.gloire, figs: new Set(this.d.figurines.map(f => f.uid)) };
    }
    this.sel = this.d.figurines[0]?.uid ?? null;
    libraryIndex().then(i => { this.lib = i; if (Object.keys(i).length && this.host.querySelector('.builder')) this.render(); });
    host.addEventListener('click', e => this.click(e));
    host.addEventListener('change', e => this.change(e));
    this.render();
  }

  private factionOptions() {
    const roots = Object.entries(FACTIONS).filter(([, f]) => !f.parent);
    return roots.map(([id, f]) => `<optgroup label="${esc(f.nom)}">${[[id, f] as const, ...Object.entries(FACTIONS).filter(([, v]) => v.parent === id)]
      .map(([vid, v]) => `<option value="${vid}" ${vid === this.d.faction ? 'selected' : ''}>${esc(v.nom)}${v.parent ? ' (variante)' : ''}</option>`).join('')}</optgroup>`).join('');
  }

  /** Carte de jeu de la figurine, telle qu'elle sera sur la table. */
  private gameCard(fig: DraftFig) {
    const { band } = toWarband({ ...this.d, figurines: [fig] });
    const p = band?.units[0]; if (!band || !p) return '<p class="small">Carte indisponible.</p>';
    const g = { sides: [{ warband: band }, { warband: band }] } as unknown as GameState;
    const m = { uid: fig.uid, side: 0, profileId: p.id, used: [], blood: 0, blessing: 0, activated: false, down: false, ooa: false } as unknown as MiniState;
    return unitCard(g, m, false);
  }

  /** Ligne détaillée d'une pièce (nom, portée, mains, mots-clés, règles, restrictions). */
  private eqDetail(eq: string, restr?: string) {
    const e = EQ[eq]; if (!e) return `<b>${esc(eq)}</b>`;
    const real = (v?: string) => v && !/^[–—-]$/.test(v.trim()) ? v : '';
    const bits = [real(e.portee) ? esc(e.portee) : '', e.cat === 'tir' || e.cat === 'cac' ? `${e.mains || 1} main${(e.mains || 1) > 1 ? 's' : ''}` : '', e.arm ? `Armure −${Math.abs(e.arm)}` : ''].filter(Boolean).join(' · ');
    return `<b>${esc(e.nom)}</b>${bits ? ` <span class="small">${bits}</span>` : ''}
      ${real(e.mots) ? `<div class="mots">${esc(e.mots)}</div>` : ''}${e.regles ? `<div class="small">${esc(e.regles)}</div>` : ''}${restr ? `<div class="restr">⚑ ${esc(restr)}</div>` : ''}`;
  }

  /** Liste déroulante du modèle 3D de la figurine (bibliothèque de la page des figurines). */
  private modelPick(fig: DraftFig, i: number) {
    const unit = fig.merc ? `merc/${fig.unite}` : `${fac(this.d.faction).parent ?? this.d.faction}/${fig.unite}`;
    const list = unitModels(this.lib, unit);
    if (!list.length) return '';
    const name = (file: string) => list.find(m => m.file === file)?.label ?? file.split('/').pop()!;
    const def = libraryChoice(unit);
    const defName = def === GENERATED ? 'figurine générée' : name(def && list.some(m => m.file === def) ? def : list[0].file);
    const cur = fig.modele ?? '__unit__';
    const opt = (v: string, label: string) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    return `<div class="bmodelbox"><div class="bpreview"></div><label class="small bmodel">Modèle 3D <select data-fmodel="${i}">${opt('__unit__', `Celui de l’unité (${defName})`)}${opt('', 'Figurine générée')}${list.map(m => opt(m.file, name(m.file))).join('')}</select></label></div>`;
  }

  /** Fiche de la figurine sélectionnée : carte, équipement détaillé, options, ajout de matériel. */
  private detail(fig: DraftFig, i: number, cost: { cost: number; glory: number }) {
    const d = this.d, u = unitOf(d.faction, fig); if (!u) return '';
    const issues = loadoutIssues(d.faction, fig);
    const lines = armory(d.faction).filter(a => EQ[a.eq]).map(a => ({ a, why: blockers(d, fig, a) }));
    const shown = lines.filter(x => (this.showAll || !x.why.length) && (!this.pcat || EQ[x.a.eq]!.cat === this.pcat));
    const cats = CATS.filter(c => lines.some(x => EQ[x.a.eq]!.cat === c));
    const optCount = (o: string) => d.figurines.filter(f => f.unite === fig.unite && f.options.includes(o)).length;
    return `<div class="bsel">
      <div class="bselhead"><h4>${esc(fig.nom)}</h4><span class="price">${money(cost.cost, cost.glory)}</span></div>
      <p class="small">${esc(u.nom)}${fig.merc ? ' · mercenaire' : ''}${u.page ? ` · p. ${u.page}` : ''}${u.equip_txt ? ` — <i>${esc(u.equip_txt)}</i>` : ''}</p>
      ${this.modelPick(fig, i)}
      ${issues.length ? `<ul class="warns">${issues.map(w => `<li>✕ ${esc(w)}</li>`).join('')}</ul>` : ''}
      <h5>Équipement</h5>
      <table class="beq">${fig.equip.map((e, k) => { const dd = EQ[e.eq]; return `<tr>
        <td class="cat">${esc(CAT_LABEL[dd?.cat ?? ''] ?? '')}</td>
        <td>${this.eqDetail(e.eq, armLine(d.faction, e.eq)?.restr)}</td>
        <td class="price">${e.inclus ? '<small>inclus</small>' : money(e.cout, e.gloire)}</td>
        <td>${e.inclus ? '' : `<button class="sm ghost" data-deleq="${i},${k}" title="Retirer">✕</button>`}</td></tr>`; }).join('') || '<tr><td class="small">Rien pour l’instant.</td></tr>'}</table>
      ${u.options?.length ? `<h5>Options</h5><div class="opts">${u.options.map(o => { const on = fig.options.includes(o.id), full = !on && o.max != null && optCount(o.id) >= o.max;
        return `<label class="${full ? 'off' : ''}"><input type="checkbox" data-opt="${i},${o.id}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}> <b>${esc(o.nom)}</b>${o.cout ? ` (+${o.cout} d.)` : ''}${o.max != null ? ` <small>· ${optCount(o.id)}/${o.max} dans la bande</small>` : ''}<div class="small">${esc(o.texte)}</div></label>`; }).join('')}</div>` : ''}
      <h5>Ajouter du matériel</h5>
      <div class="pfilter"><button class="sm ${this.pcat ? '' : 'on'}" data-pcat="">Tout</button>${cats.map(c => `<button class="sm ${this.pcat === c ? 'on' : ''}" data-pcat="${c}">${CAT_LABEL[c]}</button>`).join('')}
        <label class="small"><input type="checkbox" data-showall ${this.showAll ? 'checked' : ''}> Montrer aussi ce qu’elle ne peut pas prendre</label></div>
      <table class="beq pick">${(this.pcat ? [this.pcat] : cats).map(c => { const rows = shown.filter(x => EQ[x.a.eq]!.cat === c); if (!rows.length) return '';
        return `<tr class="grp"><th colspan="3">${CAT_LABEL[c]}</th></tr>${rows.map(({ a, why }) => `<tr class="${why.length ? 'no' : ''}">
          <td>${this.eqDetail(a.eq, a.restr)}${why.length ? `<div class="why">${why.map(w => `✕ ${esc(w)}`).join('<br>')}</div>` : ''}</td>
          <td class="price">${money(a.cout, a.gloire)}${a.limite != null ? `<small>${bandCount(d, a.eq)}/${a.limite} bande</small>` : ''}</td>
          <td>${why.length ? '' : `<button class="sm primary" data-take="${a.eq}">Prendre</button>`}</td></tr>`).join('')}`; }).join('') || '<tr><td class="small">Rien de disponible ici.</td></tr>'}</table>
      <h5>Carte en jeu</h5>
      ${this.gameCard(fig)}
    </div>`;
  }

  /** Intendance : ce qu'il reste au Coffre-fort, en crédit d'armurerie et en gloire. */
  left() {
    const c = this.camp!, b = this.base!, t = totals(this.d);
    const newUnits = this.d.figurines.filter(f => !b.figs.has(f.uid)).reduce((n, f) => n + (unitOf(this.d.faction, f)?.cout ?? 0), 0);
    const gear = t.ducats - b.ducats + this.loss - newUnits;
    const credit = gear > 0 ? Math.min(c.credit, gear) : 0;
    return { coffre: c.coffre - newUnits - (gear >= 0 ? gear - credit : gear), credit: c.credit - credit, gloire: c.gloire - (t.gloire - b.gloire) };
  }

  render() {
    // Garde la position de défilement des colonnes.
    const scroll = [...this.host.querySelectorAll<HTMLElement>('.bcols > section')].map(el => el.scrollTop);
    const d = this.d, f = fac(d.faction), t = totals(d);
    if (this.camp) t.warnings = t.warnings.filter(w => !w.startsWith('Budget'));
    const lf = this.camp ? this.left() : null;
    if (!d.figurines.some(x => x.uid === this.sel)) this.sel = d.figurines[0]?.uid ?? null;
    const units = Object.entries(unitsOf(d.faction));
    const count = (id: string, merc = false) => d.figurines.filter(x => x.unite === id && !!x.merc === merc).length;
    const unitRow = (id: string, u: CatUnit, merc = false) => {
      const n = count(id, merc), full = u.max != null && n >= u.max;
      return `<li class="${full ? 'full' : ''}"><div><b>${esc(u.nom)}</b>${u.elite ? ' <em>ÉLITE</em>' : ''}<small>${u.mvt.split('/')[0]} · Tir ${esc(u.tir)} · CàC ${esc(u.cac)} · Arm. ${esc(u.armure)} · ${esc(u.socle)}</small>
        <small class="mots">${esc(u.mots.filter(k => k !== 'ÉLITE').join(', '))}</small>
        <details><summary class="small">Détail</summary>${u.equip_txt ? `<p class="small"><i>${esc(u.equip_txt)}</i></p>` : ''}${(u.base ?? []).length ? `<p class="small">De base : ${u.base!.map(b => esc(EQ[b.eq]?.nom ?? b.eq)).join(', ')}</p>` : ''}
          ${u.capacites.map(c => `<p class="small"><b>${esc(c.nom)}</b>${c.action ? ' (ACTION)' : ''} : ${esc(c.texte)}</p>`).join('')}</details></div>
        <span class="price">${u.cout ? `${u.cout} d.` : ''}${u.gloire ? ` ${u.gloire} ☼` : ''}<small>${n}${u.max != null ? '/' + u.max : ''}${u.min ? ` · min ${u.min}` : ''}</small></span>
        <button class="sm" data-addunit="${id}" data-merc="${merc ? 1 : ''}" ${full ? 'disabled' : ''}>+</button></li>`;
    };
    const figCard = (fig: DraftFig, i: number) => {
      const u = unitOf(d.faction, fig); if (!u) return '';
      const bad = loadoutIssues(d.faction, fig).length;
      return `<article class="bfig ${fig.uid === this.sel ? 'sel' : ''} ${bad ? 'bad' : ''}" data-selfig="${fig.uid}">
        <header><input value="${esc(fig.nom)}" data-fname="${i}"><span class="price">${money(t.figs[i].cost, t.figs[i].glory)}</span><button class="sm ghost" data-dupe="${i}" title="Dupliquer">⧉</button><button class="sm ghost" data-delfig="${i}" title="Retirer">✕</button></header>
        <small>${esc(u.nom)}${fig.merc ? ' · mercenaire' : ''}${bad ? ` · <span class="bad">⚠ ${bad} problème${bad > 1 ? 's' : ''}</span>` : ''}</small>
        <div class="chips">${fig.equip.map(e => `<span class="chip ${e.inclus ? 'inc' : ''}">${esc(EQ[e.eq]?.nom ?? e.eq)}</span>`).join('')}${fig.options.map(o => `<span class="chip opt">${esc(u.options?.find(x => x.id === o)?.nom ?? o)}</span>`).join('')}</div>
      </article>`;
    };
    const si = d.figurines.findIndex(x => x.uid === this.sel);
    this.host.innerHTML = `<div class="builder">
      <h2>${this.camp ? esc(this.camp.title) : 'Constructeur de bande'}</h2>
      ${this.camp ? `<p class="small">Recrute et équipe avec le Coffre-fort. Retirer une pièce déjà possédée la revend à moitié prix (arrondi au supérieur) ; une figurine renvoyée n’est pas remboursée, son équipement est revendu.</p>` : `<div class="bhead">
        <label>Nom <input data-bname value="${esc(d.nom)}"></label>
        <label>Faction <select data-faction>${this.factionOptions()}</select></label>
        <label>Budget <input type="number" data-budget value="${d.budget}" min="100" step="50" style="width:80px"> ducats</label>
      </div>`}
      <p class="small">${esc(f.alignement ?? '')}${f.differences ? ` · ${esc(f.differences)}` : ''}</p>
      ${f.regles?.length ? `<details class="small"><summary>Règles de faction (${f.regles.length})</summary>${f.regles.map(r => `<p><b>${esc(r.nom)}</b> : ${esc(r.texte)}</p>`).join('')}</details>` : ''}
      <div class="bcols">
        <section class="broster"><h4>Unités</h4><ul>${units.map(([id, u]) => unitRow(id, u)).join('')}</ul>
          <h4>Mercenaires</h4><ul>${mercsFor(d.faction).map(([id, u]) => unitRow(id, u, true)).join('') || '<li class="small">Aucun pour cette faction.</li>'}</ul>
          ${MERC_RULES.length ? `<details class="small"><summary>Règles des mercenaires</summary>${MERC_RULES.map(r => `<p><b>${esc(r.nom)}</b> : ${esc(r.texte)}</p>`).join('')}</details>` : ''}</section>
        <section class="bband"><h4>Ta bande · ${d.figurines.length} figurine${d.figurines.length > 1 ? 's' : ''}</h4>
          ${d.notes ? `<details class="small bnotes"><summary>Comment la jouer</summary>${esc(d.notes).split('\n').join('<br>')}</details>` : ''}
          ${d.figurines.map(figCard).join('') || '<p class="small">Ajoute des unités avec « + », ou pars d’une bande type.</p>'}</section>
        <section class="bdetail">${si >= 0 ? this.detail(d.figurines[si], si, t.figs[si]) : '<p class="small">Choisis une figurine de ta bande pour voir sa fiche et l’équiper.</p>'}</section>
      </div>
      <footer class="bfoot">
        ${lf ? `<div class="tot ${lf.coffre < 0 || lf.gloire < 0 ? 'bad' : ''}">Coffre-fort : <b>${lf.coffre}</b> ducats${lf.credit ? ` · crédit d’armurerie ${lf.credit}` : ''} · gloire ${lf.gloire} ☼ <small>(valeur de la bande ${t.ducats})</small></div>`
          : `<div class="tot ${t.ducats > d.budget ? 'bad' : ''}"><b>${t.ducats}</b> / ${d.budget} ducats${t.gloire ? ` · ${t.gloire} ☼ gloire` : ''}</div>`}
        ${t.warnings.length ? `<details class="warns" ${t.warnings.length <= 3 ? 'open' : ''}><summary>${t.warnings.length} point${t.warnings.length > 1 ? 's' : ''} à corriger</summary><ul>${t.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : '<p class="ok small">Bande valide.</p>'}
        ${this.camp ? `<div class="row"><button class="primary" data-bsave>Terminer l’Intendance</button><button class="ghost" data-bclose>Annuler les achats</button></div>`
          : `<div class="row"><button class="primary" data-bsave>Enregistrer la bande</button><label class="small">Bande type <select data-bstartsel>${startersOf(d.faction, d.budget).map(o => `<option value="${o.key}" ${o.key === this.startKey ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label><button data-bstarter>Remplir</button>
          <button data-bexport>Exporter (format Registre)</button><button class="ghost" data-bclose>Fermer</button></div>`}
      </footer></div>`;
    this.host.querySelectorAll<HTMLElement>('.bcols > section').forEach((el, k) => { el.scrollTop = scroll[k] ?? 0; });
    this.mountPreview();
  }

  /** Aperçu 3D tournant du modèle choisi pour la figurine ouverte. */
  private mountPreview() {
    const slot = this.host.querySelector<HTMLElement>('.bpreview');
    const fig = this.d.figurines.find(x => x.uid === this.sel);
    if (!slot || !fig) return;
    const band = toWarband(this.d).band;
    const p = band?.units.find(u => u.id === fig.uid);
    if (!band || !p) return;
    const key = fig.modele === '' ? null : fig.modele ? fileModelKey(fig.modele) : `unit:${designKey(p) ?? p.type}`;
    showPreview(slot, p, band.color, key);
  }

  private click(e: Event) {
    const target = e.target as HTMLElement;
    const el = target.closest<HTMLElement>('button');
    const d = this.d;
    if (!el) {
      // Clic sur une carte de la bande : ouvre sa fiche.
      const card = target.closest<HTMLElement>('[data-selfig]');
      if (card && !target.closest('input') && card.dataset.selfig !== this.sel) { this.sel = card.dataset.selfig!; this.render(); }
      return;
    }
    if (el.dataset.addunit) {
      const merc = !!el.dataset.merc, id = el.dataset.addunit;
      const f = newFig(d.faction, id, merc);
      const names = new Set(d.figurines.map(x => x.nom));
      for (let n = 2; names.has(f.nom); n++) f.nom = `${unitOf(d.faction, f)?.nom ?? f.nom} ${n}`;
      d.figurines.push(f); this.sel = f.uid;
    } else if (el.dataset.delfig) {
      const f = d.figurines[+el.dataset.delfig];
      if (this.camp && this.base!.figs.has(f.uid)) {
        if (!confirm(`Renvoyer ${f.nom} ? Son équipement est revendu à moitié prix.`)) return;
        const i = d.figurines.indexOf(f), cost = totals(d).figs[i].cost, owned = f.equip.filter(e => e.owned && !e.inclus).reduce((n, e) => n + (e.cout ?? 0), 0);
        this.loss += cost - Math.ceil(owned / 2);
      }
      d.figurines.splice(+el.dataset.delfig, 1);
    }
    else if (el.dataset.dupe) { const f = structuredClone(d.figurines[+el.dataset.dupe]); f.uid = uid(); f.nom += ' bis'; d.figurines.splice(+el.dataset.dupe + 1, 0, f); this.sel = f.uid; }
    else if (el.dataset.deleq) {
      const [i, k] = el.dataset.deleq.split(',').map(Number); const e = d.figurines[i].equip[k];
      if (this.camp && e.owned) this.loss += Math.floor((e.cout ?? 0) / 2);
      d.figurines[i].equip.splice(k, 1);
    }
    else if (el.dataset.take) {
      const fig = d.figurines.find(x => x.uid === this.sel), a = armLine(d.faction, el.dataset.take);
      if (!fig || !a || blockers(d, fig, a).length) return;
      fig.equip.push({ eq: a.eq, cout: a.cout, gloire: a.gloire });
    } else if (el.dataset.pcat != null) this.pcat = el.dataset.pcat;
    else if ('bstarter' in el.dataset) { if (d.figurines.length && !confirm('Remplacer la bande par une bande type ?')) return; const key = this.host.querySelector<HTMLSelectElement>('[data-bstartsel]')?.value ?? 'gen'; this.startKey = key;
      const s = key.startsWith('l') ? listeDraft(LISTES[+key.slice(1)]) : starterDraft(d.faction, d.budget, 'gen');
      d.figurines = s.figurines; d.notes = s.notes; if (key.startsWith('l')) d.budget = s.budget; }
    else if ('bexport' in el.dataset) {
      const blob = new Blob([JSON.stringify({ format: 'registre-trench-crusade', version: 1, bandes: [d] }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${d.nom.replace(/[^\p{L}\d]+/gu, '_')}.json`; a.click();
      return;
    } else if ('bsave' in el.dataset && this.camp) {
      const lf = this.left();
      if (lf.coffre < 0 || lf.gloire < 0) { alert('Pas assez dans le Coffre-fort (ou de gloire) pour ces achats.'); return; }
      d.figurines.forEach(f => f.equip.forEach(e => { delete e.owned; }));
      this.camp.onSave(d, lf);
      return;
    } else if ('bclose' in el.dataset && this.camp) { this.camp.onCancel(); return; }
    else if ('bsave' in el.dataset) {
      const { band, warnings } = toWarband(d);
      if (!band) { alert('Enregistrement impossible : ' + warnings.join(' ')); return; }
      const t = totals(d);
      if (t.warnings.length && !confirm(`La bande n’est pas encore valide :\n- ${t.warnings.slice(0, 8).join('\n- ')}\n\nL’enregistrer quand même ?`)) return;
      saveDraft(d); saveCustomWarband(band);
      this.onDone(band);
      return;
    } else if ('bclose' in el.dataset) { this.onDone(); return; }
    else return;
    this.render();
  }

  private change(e: Event) {
    const el = e.target as HTMLInputElement | HTMLSelectElement; const d = this.d;
    if ('bname' in el.dataset) d.nom = el.value;
    else if ('budget' in el.dataset) d.budget = Math.max(0, +el.value || 0);
    else if ('faction' in el.dataset) {
      if (d.figurines.length && !confirm('Changer de faction vide la bande. Continuer ?')) { this.render(); return; }
      d.faction = el.value; d.budget = fac(el.value).budget ?? d.budget; d.figurines = [];
    } else if (el.dataset.fname != null) d.figurines[+el.dataset.fname].nom = el.value;
    else if (el.dataset.fmodel != null) { const f = d.figurines[+el.dataset.fmodel]; if (el.value === '__unit__') delete f.modele; else f.modele = el.value; }
    else if ('showall' in el.dataset) this.showAll = (el as HTMLInputElement).checked;
    else if (el.dataset.opt) {
      const [i, o] = el.dataset.opt.split(','); const f = d.figurines[+i];
      f.options = (el as HTMLInputElement).checked ? [...f.options, o] : f.options.filter(x => x !== o);
    } else return;
    this.render();
  }
}
