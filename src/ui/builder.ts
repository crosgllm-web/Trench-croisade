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
  const hands = (cat: string) => items.filter(x => x.d.cat === cat).reduce((n, x) => n + (x.d.mains || 1), 0);
  if (hands('tir') > 2) out.push('trop d’armes de tir (2 mains au maximum)');
  if (hands('cac') > 2) out.push('trop d’armes de corps à corps (2 mains au maximum)');
  if (new Set(items.filter(x => x.d.cat === 'grenade').map(x => x.e.eq)).size > 1) out.push('un seul type de grenade');
  if (items.filter(x => x.d.cat === 'armure').length > 1) out.push('une seule armure');
  const shields = items.filter(x => x.d.cat === 'bouclier');
  if (shields.length > 1) out.push('un seul bouclier');
  if (shields.length) {
    const shCombo = shields.some(x => comboOf(fid, x.e.eq));
    for (const x of items) if ((x.d.cat === 'tir' || x.d.cat === 'cac') && x.d.mains === 2 && !(shCombo && comboOf(fid, x.e.eq)))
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

/** Équipe une figurine selon son rôle, dans la limite de `cap` ducats, sans enfreindre les règles. */
function kitOut(d: Draft, fig: DraftFig, role: 'tir' | 'cac', cap: number) {
  const fid = d.faction;
  const spent = () => fig.equip.reduce((n, e) => n + (e.inclus ? 0 : e.cout ?? 0), 0);
  const free = () => cap - spent();
  const ok = (a: CatArmory) => !(a.gloire ?? 0) && a.cout <= free() && !blockers(d, fig, a).length;
  const take = (a?: CatArmory) => { if (a && ok(a)) { fig.equip.push({ eq: a.eq, cout: a.cout, gloire: a.gloire }); return true; } return false; };
  const lines = armory(fid).filter(a => EQ[a.eq]);
  const has = (cat: string) => fig.equip.some(e => EQ[e.eq]?.cat === cat);
  const best = (list: CatArmory[], score: (a: CatArmory) => number) => list.filter(ok).sort((x, y) => score(y) - score(x))[0];
  const sniper = /sniper|tireur/i.test(unitOf(fid, fig)?.nom ?? '');
  // 1. L'armure d'abord pour les ÉLITES (elles vivent longtemps), sinon après l'arme.
  const armour = () => { if (!has('armure')) take(best(lines.filter(a => EQ[a.eq].cat === 'armure'), a => Math.min(a.cout, free() - (role === 'tir' ? 10 : 4)))); };
  if (unitOf(fid, fig)?.elite && free() >= 60) armour();
  if (role === 'tir' && !has('tir')) {
    const guns = lines.filter(a => EQ[a.eq].cat === 'tir' && EQ[a.eq].mains === 2 && rangeOf(a.eq) >= 18);
    const pick = sniper ? best(guns, a => (/sniper/i.test(a.eq) ? 100 : 0) + a.cout)
      : best(guns.filter(a => a.cout <= Math.max(15, free() * 0.5)), a => (isRifle(a.eq) ? 50 : 0) + a.cout) ?? best(guns, a => -a.cout);
    take(pick) || take(best(lines.filter(a => EQ[a.eq].cat === 'tir'), a => -a.cout));
    // Baïonnette si l'arme a un tenon, sinon une petite arme de corps à corps.
    if (!has('cac')) take(lines.find(a => a.eq === 'baionnette')) || take(best(lines.filter(a => EQ[a.eq].cat === 'cac' && EQ[a.eq].mains === 1), a => -a.cout));
  } else if (role === 'cac' && !has('cac')) {
    const melee = lines.filter(a => EQ[a.eq].cat === 'cac' && a.eq !== 'baionnette');
    const two = best(melee.filter(a => EQ[a.eq].mains === 2 && a.cout <= free() * 0.6), a => a.cout + (/LOURD/.test(EQ[a.eq].mots) ? -3 : 0));
    if (fig.uid.charCodeAt(0) % 2 && take(two)) { /* arme lourde à deux mains */ }
    else {
      take(best(melee.filter(a => EQ[a.eq].mains === 1), a => Math.min(a.cout, 6) + (/CRITIQUE|BLESSURE/.test(EQ[a.eq].mots) ? 2 : 0)));
      take(best(lines.filter(a => EQ[a.eq].cat === 'bouclier'), a => -a.cout));
    }
    if (!has('cac')) take(two);
    if (!has('tir')) take(best(lines.filter(a => EQ[a.eq].cat === 'tir' && EQ[a.eq].mains === 1), a => -a.cout));
  }
  armour();
  // Reste : grenades, casque, masque à gaz.
  if (free() >= 7 && !has('grenade') && fig.uid.charCodeAt(1) % 3 === 0) take(best(lines.filter(a => EQ[a.eq].cat === 'grenade'), a => -Math.abs(a.cout - 7)));
  for (const k of ['casque_combat', 'masque_gaz']) if (free() >= 5) take(lines.find(a => a.eq === k));
}

/**
 * Bande type prête à jouer : le CHEF et les minimums, une ou deux ÉLITES, puis un
 * noyau de troupes (deux tiers de tireurs, un tiers de combattants), chacune
 * équipée de façon cohérente (fusil + baïonnette, arme lourde, bouclier…),
 * en restant valide pour le constructeur. Pas une liste du livre : une base
 * solide à retoucher.
 */
export function starterDraft(fid: string, budget = fac(fid).budget ?? 700): Draft {
  const d: Draft = { id: 'type-' + fid, nom: `Bande type · ${budget} ducats`, faction: fid, budget, figurines: [] };
  return growDraft(d);
}

/** Complète une bande (recrues et équipement) jusqu'à son budget. Sert aussi à faire grandir la bande de l'IA en campagne. */
export function growDraft(d: Draft): Draft {
  const fid = d.faction, budget = d.budget;
  const units = Object.entries(unitsOf(fid)).filter(([, u]) => !(u.gloire ?? 0) && !/uniquement par/i.test(u.equip_txt ?? ''));
  const count = (id: string) => d.figurines.filter(f => f.unite === id).length;
  const room = () => d.budget - totals(d).ducats;
  const canArm = (u: CatUnit) => !(['tir', 'cac'].every(c => (u.interdit ?? []).includes(c)));
  const roleOf = (u: CatUnit, i: number): 'tir' | 'cac' => {
    const t = statOf(u.tir), c = statOf(u.cac);
    if (/sniper|tireur/i.test(u.nom)) return 'tir';
    if (c > t) return 'cac';
    if (t > c) return 'tir';
    return i % 3 === 2 ? 'cac' : 'tir';
  };
  const add = (id: string, cap: number) => {
    const u = unitsOf(fid)[id]; if (u.cout > room()) return false;
    const f = newFig(fid, id); const n = count(id); if (n) f.nom = `${f.nom} ${n + 1}`;
    d.figurines.push(f);
    if (canArm(u)) kitOut(d, f, roleOf(u, d.figurines.length), Math.min(cap, room()));
    if (totals(d).ducats > d.budget) { d.figurines.pop(); return false; }
    return true;
  };
  // CHEF et minimums.
  for (const [id, u] of units) while (count(id) < (u.min ?? 0)) if (!add(id, u.elite ? 70 : 30)) break;
  // Pas de CHEF imposé par un minimum : on prend l'unité CHEF.
  if (!d.figurines.some(f => unitOf(fid, f)?.mots.includes('CHEF'))) { const chef = units.find(([, u]) => u.mots.includes('CHEF')); if (chef) add(chef[0], 70); }
  // Une ou deux ÉLITES de soutien (les moins chères d'abord, sans doublon).
  const elites = units.filter(([id, u]) => u.elite && count(id) === 0 && canArm(u)).sort((a, b) => a[1].cout - b[1].cout);
  for (const [id] of elites.slice(0, budget >= 600 ? 2 : 1)) add(id, 45);
  // Troupes : le noyau (la troupe sans maximum la moins chère), plus des spécialistes.
  const troops = units.filter(([, u]) => !u.elite && canArm(u)).sort((a, b) => a[1].cout - b[1].cout);
  const core = troops.find(([, u]) => u.max == null) ?? troops[0];
  const specials = troops.filter(t => t !== core && t[1].cout <= 90);
  let k = 0, guard = 0;
  const cap = Math.max(12, d.figurines.length + 4);
  while (guard++ < 30 && room() >= (core?.[1].cout ?? 999) + 10 && d.figurines.length < cap) {
    const sp = specials[k % Math.max(1, specials.length)];
    const pick = k % 3 === 1 && sp && (sp[1].max == null || count(sp[0]) < sp[1].max) && sp[1].cout + 15 <= room() ? sp : core;
    if (!pick || (pick[1].max != null && count(pick[0]) >= pick[1].max)) break;
    if (!add(pick[0], pick === core ? 25 : 35)) break;
    k++;
  }
  // Le reste améliore l'équipement des troupes (armures, grenades).
  for (const f of d.figurines) if (room() > 5) kitOut(d, f, roleOf(unitOf(fid, f)!, 0), (totals(d).figs[d.figurines.indexOf(f)].cost - (unitOf(fid, f)?.cout ?? 0)) + Math.min(room(), 20));
  return d;
}

/** Bandes types de toutes les factions et variantes (moteur). */
let starterCache: Warband[] | null = null;
export function starterWarbands(): Warband[] {
  if (starterCache) return starterCache;
  const reg: Registre = { format: 'registre-trench-crusade', bandes: Object.keys(FACTIONS).map(fid => { const d = starterDraft(fid); return { ...d, figurines: d.figurines.map(f => ({ ...f })) }; }) };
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
  constructor(private host: HTMLElement, init: Draft | null, private onDone: (saved?: Warband) => void, private camp?: CampMode) {
    const fid = init?.faction ?? 'antioche';
    this.d = init ? structuredClone(init) : { id: uid(), nom: 'Nouvelle bande', faction: fid, budget: fac(fid).budget ?? 700, figurines: [] };
    if (camp) {
      this.d.figurines.forEach(f => f.equip.forEach(e => { e.owned = true; }));
      const t = totals(this.d);
      this.base = { ducats: t.ducats, gloire: t.gloire, figs: new Set(this.d.figurines.map(f => f.uid)) };
    }
    this.sel = this.d.figurines[0]?.uid ?? null;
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
          ${d.figurines.map(figCard).join('') || '<p class="small">Ajoute des unités avec « + », ou pars d’une bande type.</p>'}</section>
        <section class="bdetail">${si >= 0 ? this.detail(d.figurines[si], si, t.figs[si]) : '<p class="small">Choisis une figurine de ta bande pour voir sa fiche et l’équiper.</p>'}</section>
      </div>
      <footer class="bfoot">
        ${lf ? `<div class="tot ${lf.coffre < 0 || lf.gloire < 0 ? 'bad' : ''}">Coffre-fort : <b>${lf.coffre}</b> ducats${lf.credit ? ` · crédit d’armurerie ${lf.credit}` : ''} · gloire ${lf.gloire} ☼ <small>(valeur de la bande ${t.ducats})</small></div>`
          : `<div class="tot ${t.ducats > d.budget ? 'bad' : ''}"><b>${t.ducats}</b> / ${d.budget} ducats${t.gloire ? ` · ${t.gloire} ☼ gloire` : ''}</div>`}
        ${t.warnings.length ? `<details class="warns" ${t.warnings.length <= 3 ? 'open' : ''}><summary>${t.warnings.length} point${t.warnings.length > 1 ? 's' : ''} à corriger</summary><ul>${t.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : '<p class="ok small">Bande valide.</p>'}
        ${this.camp ? `<div class="row"><button class="primary" data-bsave>Terminer l’Intendance</button><button class="ghost" data-bclose>Annuler les achats</button></div>`
          : `<div class="row"><button class="primary" data-bsave>Enregistrer la bande</button><button data-bstarter>Remplir avec une bande type</button>
          <button data-bexport>Exporter (format Registre)</button><button class="ghost" data-bclose>Fermer</button></div>`}
      </footer></div>`;
    this.host.querySelectorAll<HTMLElement>('.bcols > section').forEach((el, k) => { el.scrollTop = scroll[k] ?? 0; });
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
    else if ('bstarter' in el.dataset) { if (d.figurines.length && !confirm('Remplacer la bande par une bande type ?')) return; const s = starterDraft(d.faction, d.budget); d.figurines = s.figurines; }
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
    else if ('showall' in el.dataset) this.showAll = (el as HTMLInputElement).checked;
    else if (el.dataset.opt) {
      const [i, o] = el.dataset.opt.split(','); const f = d.figurines[+i];
      f.options = (el as HTMLInputElement).checked ? [...f.options, o] : f.options.filter(x => x !== o);
    } else return;
    this.render();
  }
}
