// ---------------------------------------------------------------------------
// CATALOGUE — toutes les factions, variantes, mercenaires et l'équipement du
// « Registre des bandes » (artefact Claude du joueur), extraits tels quels dans
// catalogue.json par tools/extraire-catalogue.py. Ne pas éditer le JSON à la
// main : corriger le Registre puis relancer le script.
// ---------------------------------------------------------------------------

import raw from './catalogue.json';

export interface CatEq {
  id?: string;
  nom: string;
  cat: 'tir' | 'cac' | 'grenade' | 'armure' | 'bouclier' | 'materiel' | 'special' | 'pouvoir';
  mains: number;
  portee: string;
  mots: string;
  regles?: string;
  arm: number;
}

export interface CatOption { id: string; nom: string; texte: string; cout?: number; max?: number; remplace?: unknown }

export interface CatUnit {
  id?: string;
  nom: string;
  elite: boolean;
  cout: number;
  gloire?: number;
  min?: number;
  max?: number;
  mvt: string;
  tir: string;
  cac: string;
  armure: string;
  socle: string;
  equip_txt?: string;
  base?: { eq: string; inclus: boolean }[];
  options?: CatOption[];
  capacites: { nom: string; action: boolean; texte: string }[];
  mots: string[];
  page?: number;
  /** Mercenaires : factions qui peuvent les recruter. */
  factions?: string[];
  /** Catégories d'équipement interdites à cette unité. */
  interdit?: string[];
  /** Si présent : seules ces pièces lui sont permises. */
  autorise?: string[];
}

export interface CatRegle { nom: string; texte: string }

export interface CatFaction {
  id?: string;
  nom: string;
  /** Faction mère pour une variante (ex. antioche_alba → antioche). */
  parent?: string | null;
  page?: number;
  budget?: number;
  alignement?: string;
  differences?: string;
  regles?: CatRegle[];
  unites: Record<string, CatUnit>;
  /** Armurerie : coûts, limites et restrictions de chaque pièce. */
  armurerie?: CatArmory[];
}

export interface CatArmory { eq: string; cout: number; gloire: number; restr: string; limite: number | null; elite: boolean; reserve: string[] }

interface Catalogue {
  eq: Record<string, CatEq>;
  factions: Record<string, CatFaction>;
  mercs: Record<string, CatUnit>;
  mercRegles: CatRegle[];
}

const data = raw as unknown as Catalogue;

export const EQ: Record<string, CatEq> = data.eq;
export const FACTIONS: Record<string, CatFaction> = data.factions;
export const MERCS: Record<string, CatUnit> = data.mercs;
export const MERC_RULES: CatRegle[] = data.mercRegles;

/**
 * Mots-clés donnés par une option d'unité, lus dans son texte :
 * « Gagne INFILTRATEUR et TIRAILLEUR. », « Mot-clé FORT, socle 32 mm. »,
 * « Gagne le mot-clé FORT et la capacité Contre-charge. »
 * Seule la première proposition compte (avant « ( », « ; » ou « . »).
 */
export function optionKeywords(o: { texte: string }): string[] {
  const m = o.texte.match(/^(?:Gagne|Mot-clé)\b([^(;.]*)/);
  if (!m) return [];
  return [...m[1].matchAll(/\b([A-ZÉÈÊÀÂÔÛÇ][A-ZÉÈÊÀÂÔÛÇ-]{2,}(?: [A-ZÉÈÊÀÂÔÛÇ-]{3,})*)\b/g)].map(x => x[1]);
}
