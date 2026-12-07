// Import du format « registre-trench-crusade » (export du Registre des bandes)
// vers le format de bande du moteur, à l'aide du catalogue.

import type { Ability, UnitProfile, Warband, Weapon } from './types';
import { EQ, FACTIONS, MERCS, optionKeywords, type CatEq } from './catalogue';

interface RegEquip { eq: string; inclus?: boolean; base?: boolean; cout?: number }
interface RegFig {
  uid?: string; unite: string; merc?: boolean; nom?: string; options?: string[]; equip?: RegEquip[];
  adj?: { mvt?: number; tir?: number; cac?: number; arm?: number };
  coutPaye?: number; gloirePaye?: number; statut?: string; notes?: string;
  /** Campagne : compétences, séquelles, promotion. */
  competences?: { nom: string; texte: string }[]; sequelles?: string[]; promu?: boolean; xp?: number; cicatrices?: number;
  /** Modèle 3D choisi (fichier de la bibliothèque, '' = figurine générée). */
  modele?: string;
}
interface RegBand { id?: string; nom: string; faction: string; budget?: number; figurines?: RegFig[]; notes?: string }
export interface Registre { format: 'registre-trench-crusade'; version?: number; bandes: RegBand[] }

export const isRegistre = (raw: unknown): raw is Registre =>
  !!raw && typeof raw === 'object' && (raw as Registre).format === 'registre-trench-crusade' && Array.isArray((raw as Registre).bandes);

/** Couleur par faction mère ; les variantes prennent celle de leur faction. */
const COLORS: Record<string, string> = { pilleurs: '#3f6f73', antioche: '#6f7d4f', heretiques: '#7a2d26', affliction: '#9b8a62', pelerins: '#8a6a4a', graal: '#5d6b2f', cour: '#6b2f5d', sultanat: '#9a7a35' };

/** « +2 DÉS » → 2, « −1 DÉ » → −1, « – » → 0. */
export function parseDice(s: string): number {
  const m = s.replace('−', '-').match(/([+-]?\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}
const firstNum = (s: string) => { const m = s.match(/\d+/); return m ? parseInt(m[0], 10) : 0; };
/** Socle : « 32 mm » → 32 ; socle ovale « 30 sur 60 mm » → 60 (le plus grand côté). */
const baseSize = (s: string) => Math.max(0, ...(s.match(/\d+/g) ?? []).map(Number));
/** Largeur d'un socle ovale (« 30 sur 60 mm » → 30), sinon undefined. */
const baseWidth = (s: string) => { const n = (s.match(/\d+/g) ?? []).map(Number); return n.length > 1 ? Math.min(...n) : undefined; };
const BEAST = /Lion|Taureau|Chien|Molosse|Bête|Hyène|Tique|Destrier|Monture|Requin|Léviathan|Homoncule|Cheval/i;

/** Transforme une pièce d'équipement de type arme en une ou deux armes du moteur. */
function toWeapons(e: CatEq): Weapon[] {
  const w: Weapon = { name: e.nom, kind: e.cat === 'cac' ? 'cac' : e.cat === 'grenade' ? 'grenade' : 'tir', keywords: [] };
  for (const raw of e.mots.split(',').map(s => s.trim()).filter(s => s && s !== '–')) {
    const t = raw.replace('−', '-');
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^([+-]\d+) DÉS?$/))) w.hit = (w.hit ?? 0) + +m[1];
    else if ((m = t.match(/^([+-]\d+) DÉS? BLESSURE$/))) w.injuryDice = (w.injuryDice ?? 0) + +m[1];
    else if ((m = t.match(/^([+-]\d+) MODIFICATEURS? BLESSURE$/))) w.injury = (w.injury ?? 0) + +m[1];
    else if ((m = raw.match(/^([A-ZÉÈ -]+?) (\d+”?)$/))) w.keywords!.push(`${m[1]} (${m[2]})`);
    else w.keywords!.push(raw);
  }
  if (e.regles) w.notes = e.regles;
  if (w.kind !== 'cac') w.range = firstNum(e.portee) || undefined;
  const out = [w];
  if (/CàC/.test(e.portee) && w.kind === 'tir') out.push({ ...w, name: `${e.nom} (CàC)`, kind: 'cac', range: undefined });
  return out;
}

export interface ImportReport { bands: Warband[]; warnings: string[] }

export function fromRegistre(reg: Registre): ImportReport {
  const warnings: string[] = [];
  const bands: Warband[] = [];
  for (const b of reg.bandes) {
    const figs = (b.figurines ?? []).filter(f => !f.statut || f.statut === 'actif');
    if (!figs.length) { warnings.push(`« ${b.nom} » : aucune figurine, ignorée.`); continue; }
    const fac = FACTIONS[b.faction];
    if (!fac) { warnings.push(`« ${b.nom} » : faction « ${b.faction} » absente du catalogue, ignorée.`); continue; }
    const parent = fac.parent ? FACTIONS[fac.parent] : undefined;
    const units: UnitProfile[] = [];
    let total = 0;
    figs.forEach((f, i) => {
      const u = f.merc ? MERCS[f.unite] : fac.unites[f.unite] ?? parent?.unites[f.unite];
      if (!u) { warnings.push(`« ${b.nom} » : ${f.merc ? 'mercenaire' : 'unité'} « ${f.unite} » inconnu(e) (figurine ${f.nom ?? i + 1}).`); return; }
      const weapons: Weapon[] = [];
      const equipment: string[] = [];
      const keywords = new Set(u.mots);
      let armour = Math.abs(parseDice(u.armure));
      const inclus = new Set((u.base ?? []).filter(x => x.inclus).map(x => x.eq));
      for (const it of f.equip ?? []) {
        const e = EQ[it.eq];
        if (!e) { equipment.push(`${it.eq} (?)`); warnings.push(`« ${b.nom} » : équipement « ${it.eq} » absent du catalogue.`); continue; }
        if (e.cat === 'tir' || e.cat === 'cac' || e.cat === 'grenade') { weapons.push(...toWeapons(e)); continue; }
        equipment.push(e.regles ? `${e.nom} — ${e.regles}` : e.nom);
        if ((e.cat === 'armure' || e.cat === 'bouclier') && !it.inclus && !inclus.has(it.eq)) armour += Math.abs(e.arm);
        for (const k of e.mots.split(',').map(s => s.trim())) if (/^(IMMUNITÉ|PEUR$|CHEF$)/.test(k)) keywords.add(k);
      }
      for (const o of f.options ?? []) {
        const od = u.options?.find(x => x.id === o);
        if (!od) { warnings.push(`« ${b.nom} » : option « ${o} » inconnue pour ${u.nom}.`); continue; }
        for (const k of optionKeywords(od)) keywords.add(k);
        equipment.push(`Option : ${od.nom} — ${od.texte}`);
      }
      const abilities: Ability[] = u.capacites.map(c => ({ name: c.nom, text: c.texte, type: c.action ? 'action' : 'passif' }));
      if (f.promu) keywords.add('ÉLITE');
      for (const c of f.competences ?? []) abilities.push({ name: c.nom, text: `Compétence. ${c.texte}`, type: /^ACTION|ACTION,/.test(c.texte) ? 'action' : 'passif' });
      for (const sq of f.sequelles ?? []) { abilities.push({ name: sq, text: 'Séquelle de campagne.', type: 'passif' }); if (/Endurci/.test(sq)) keywords.add('IMMUNITÉ PEUR'); }
      const ranged = parseDice(u.tir) + (f.adj?.tir ?? 0);
      const melee = parseDice(u.cac) + (f.adj?.cac ?? 0);
      const kw = [...keywords];
      const look: UnitProfile['look'] = kw.includes('CHEF') ? 'officier'
        : weapons.some(w => /sniper/i.test(w.name)) ? 'tireur'
        : BEAST.test(u.nom) ? 'bete'
        : /Aumônier|Infirmier|Choriste|Prêtre|Sœur|Moine|Diacre|Évêque|Sorcier/.test(u.nom) ? 'pretre'
        : kw.includes('FORT') || armour >= 2 ? 'lourd' : 'soldat';
      const cost = (f.coutPaye ?? u.cout) + (f.equip ?? []).reduce((n, it) => n + (it.inclus ? 0 : it.cout ?? 0), 0)
        + (f.options ?? []).reduce((n, o) => n + (u.options?.find(x => x.id === o)?.cout ?? 0), 0);
      total += cost;
      units.push({
        id: f.uid ?? `${f.unite}-${i}`, name: f.nom || u.nom, type: u.nom, elite: u.elite || !!f.promu || kw.includes('ÉLITE'),
        cost, costGlory: f.gloirePaye ?? u.gloire ?? 0, move: firstNum(u.mvt) + (f.adj?.mvt ?? 0), ranged, melee,
        armour: armour + (f.adj?.arm ?? 0), base: baseSize(u.socle) || 32, baseW: baseWidth(u.socle), keywords: kw.filter(k => k !== 'ÉLITE'),
        weapons, equipment, abilities, look, model: f.merc ? `merc/${f.unite}` : `${fac.parent ?? b.faction}/${f.unite}`, modelFile: f.modele,
      });
    });
    if (!units.length) continue;
    bands.push({
      id: `reg-${b.id ?? b.nom}`, name: b.nom,
      // Le nom de la faction mère est gardé : la règle du Graal noir (Moral) se base sur « Graal ».
      faction: parent ? `${fac.nom} (${parent.nom})` : fac.nom,
      color: COLORS[fac.parent ?? b.faction] ?? '#8a7a5a',
      notes: [`${total} ducats${b.budget ? ` / ${b.budget}` : ''}`,
        fac.regles?.length ? `Règles de faction : ${fac.regles.map(r => r.nom).join(', ')}` : '', b.notes].filter(Boolean).join(' · '), units,
    });
  }
  return { bands, warnings };
}
