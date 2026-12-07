// Modèle de données : profils (ce qui est écrit sur la fiche de bande)
// et instances (une figurine posée sur la table, avec son état).

export type WeaponKind = 'tir' | 'cac' | 'grenade';

export interface Weapon {
  name: string;
  kind: WeaponKind;
  /** Portée en pouces (tir et grenade). Absente au corps à corps. */
  range?: number;
  /** Modificateur au jet de résolution, en DÉS (+1 = +1 DÉ). */
  hit?: number;
  /** Modificateur de blessure (+1 = +1 MODIFICATEUR BLESSURE). */
  injury?: number;
  /** DÉS de blessure (+1 = +1 DÉ BLESSURE : un dé de plus, on garde les meilleurs). */
  injuryDice?: number;
  keywords?: string[];
  notes?: string;
}

export interface Ability {
  name: string;
  text: string;
  /** "action" : coûte une ACTION ; "passif" : toujours actif ; "unique" : une fois par partie. */
  type?: 'action' | 'passif' | 'unique';
}

export interface UnitProfile {
  id: string;
  name: string;
  /** Nom du type de troupe (ex. « Soldat de tranchée »). */
  type: string;
  elite?: boolean;
  cost?: number;
  costGlory?: number;
  /** Mouvement en pouces. */
  move: number;
  /** Caractéristiques en DÉS (+1, 0, −1…). */
  ranged: number;
  melee: number;
  /** Armure, valeur positive : 1 = −1 MODIFICATEUR BLESSURE. */
  armour: number;
  /** Diamètre du socle en mm (25, 32, 40, 50, 60…). */
  base: number;
  /** Socle ovale (« 30 sur 60 mm ») : largeur en mm ; `base` est alors la longueur, dans l'axe de la figurine. */
  baseW?: number;
  keywords?: string[];
  weapons: Weapon[];
  equipment?: string[];
  abilities?: Ability[];
  /** Clé de la fiche de design 3D : « faction/unité » (catalogue). */
  model?: string;
  /** Modèle 3D choisi pour cette figurine dans le constructeur : fichier de la bibliothèque, ou '' pour la figurine générée. Absent : celui de l'unité. */
  modelFile?: string;
  /** Silhouette par défaut si aucun modèle 3D n'est importé. */
  look?: 'soldat' | 'officier' | 'lourd' | 'bete' | 'pretre' | 'tireur';
}

export interface Warband {
  id: string;
  name: string;
  faction: string;
  /** Couleur principale (hex) pour les figurines et l'interface. */
  color: string;
  notes?: string;
  units: UnitProfile[];
}

export interface Scenario {
  id: string;
  num: string;
  name: string;
  page?: number;
  turns?: number;
  automaTarget?: string;
  summary?: string;
  /** Profondeur des zones de déploiement (pouces depuis chaque bord). */
  deploy?: number;
  /** Objectifs proposés, en pouces (x, z) sur une table de 36". */
  objectives?: { x: number; z: number; label?: string }[];
}
