// ---------------------------------------------------------------------------
// Décors : types de terrain, volumes qui bloquent la vue, ligne de vue et
// couvert (Règles numériques VF p. 38, 43 et 58 à 63).
//
// Chaque décor a une emprise au sol (rectangle tourné ou disque) et des
// « volumes » : des boîtes simples, indépendantes du rendu 3D, qui servent au
// calcul de la ligne de vue. Tout est en pouces, y vers le haut.
// ---------------------------------------------------------------------------

import type { GameState, MiniState } from './state';
import { profileOf, baseRadius, baseGapSigned, TABLE_SIZE } from './state';

export type TerrainKind = 'mur' | 'muret' | 'sacs' | 'barbeles' | 'cratere' | 'decombres' | 'bois'
  | 'ruine' | 'ruine-angle' | 'batiment' | 'monument' | 'tranchee' | 'modele';

export interface TerrainPiece {
  id: string;
  kind: TerrainKind;
  x: number;
  z: number;
  /** Rotation en radians autour de la verticale. */
  rot: number;
  /** Largeur (le long de l'axe local x) et profondeur (axe local z), en pouces. */
  w: number;
  d: number;
  /** Décor importé (« modele ») : clé du modèle 3D, nom, hauteur et volumes de ligne de vue. */
  model?: string;
  label?: string;
  h?: number;
  vols?: Vol[];
}

/** Nom affiché d'un décor. */
export const terrainLabel = (t: TerrainPiece) => t.label ?? TERRAIN[t.kind].label;
/** Hauteur d'un décor (escalade). */
export const terrainHeight = (t: TerrainPiece) => t.h ?? TERRAIN[t.kind].h;

export interface TerrainDef {
  label: string;
  w: number;
  d: number;
  /** Hauteur indicative (pour l'escalade et l'affichage). */
  h: number;
  round?: boolean;
  difficult?: boolean;
  dangerous?: boolean;
  impassable?: boolean;
  /** Les volumes de plus de 1” se franchissent par escalade (jet risqué). */
  climb?: boolean;
  /** Volumes pleins (murs, sacs, troncs…) : on peut les franchir, pas s'y arrêter dessus. */
  solid?: boolean;
  help: string;
}

export const TERRAIN: Record<TerrainKind, TerrainDef> = {
  mur: { label: 'Mur', w: 6, d: 0.5, h: 2.5, climb: true, solid: true, help: 'Bloque la vue ; escalade (jet risqué) pour le franchir.' },
  muret: { label: 'Muret', w: 4, d: 0.5, h: 0.8, solid: true, help: 'Couvert ; se franchit librement (moins de 1”).' },
  sacs: { label: 'Sacs de sable', w: 4, d: 1, h: 0.9, solid: true, help: 'Couvert ; se franchit librement.' },
  barbeles: { label: 'Barbelés', w: 6, d: 1.2, h: 0.7, dangerous: true, help: 'TERRAIN DANGEREUX : jet risqué pour le traverser.' },
  cratere: { label: 'Cratère', w: 5, d: 5, h: 0.4, round: true, difficult: true, help: 'TERRAIN DIFFICILE ; le rebord donne le couvert.' },
  decombres: { label: 'Décombres', w: 4, d: 3, h: 0.7, difficult: true, help: 'TERRAIN DIFFICILE ; couvert.' },
  bois: { label: 'Arbres morts', w: 7, d: 5, h: 3.5, difficult: true, solid: true, help: 'TERRAIN DIFFICILE ; les troncs gênent la vue.' },
  ruine: { label: 'Ruine', w: 6, d: 6, h: 3, climb: true, solid: true, help: 'Murs percés : couvert et vue partielle ; escalade pour passer les murs.' },
  'ruine-angle': { label: 'Ruine d’angle', w: 5, d: 5, h: 3, climb: true, solid: true, help: 'Deux murs en L.' },
  batiment: { label: 'Bâtiment', w: 5, d: 4, h: 4.5, impassable: true, help: 'TERRAIN INFRANCHISSABLE ; bloque la vue.' },
  monument: { label: 'Monument', w: 2, d: 2, h: 3.5, impassable: true, help: 'TERRAIN INFRANCHISSABLE (statue, calvaire).' },
  modele: { label: 'Décor importé', w: 4, d: 4, h: 3, climb: true, solid: true, help: 'Modèle 3D importé : sa forme bloque la vue ; escalade pour passer ce qui dépasse 1”.' },
  tranchee: { label: 'Tranchée', w: 8, d: 3, h: 0.35, solid: true, help: 'Creusée (0,7”) avec parapets de sacs de sable : une figurine dans la tranchée est à couvert ; les parapets se franchissent librement.' },
};

/** Boîte en coordonnées locales du décor (centre cx, cz ; demi-tailles hx, hz ; de y0 à y1). */
export interface Vol { cx: number; cz: number; hx: number; hz: number; y0: number; y1: number }

/** Petit générateur pseudo-aléatoire stable, pour que chaque décor garde la même forme. */
export function seeded(id: string) {
  let s = 0;
  for (const c of id) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  s = s || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Volumes qui bloquent la ligne de vue, en coordonnées locales. */
export function volumes(t: TerrainPiece): Vol[] {
  const W = t.w / 2, D = t.d / 2, def = TERRAIN[t.kind];
  const box = (cx: number, cz: number, hx: number, hz: number, y1: number, y0 = 0): Vol => ({ cx, cz, hx, hz, y0, y1 });
  switch (t.kind) {
    case 'mur': return [box(0, 0, W, D, def.h)];
    case 'muret': return [box(0, 0, W, D, def.h)];
    case 'sacs': return [box(0, 0, W, D, def.h)];
    case 'barbeles': return [];
    case 'decombres': return [box(0, 0, W * 0.8, D * 0.7, 0.6)];
    case 'batiment': return [box(0, 0, W, D, def.h)];
    case 'monument': return [box(0, 0, W * 0.6, D * 0.6, def.h)];
    case 'tranchee': {
      // Parapets (paroi de terre + sacs de sable) et extrémités : du fond creusé au sommet des sacs.
      const a = trenchLen(t), half = trenchHalf(t), top = def.h;
      return [box(0, -D + 0.35, W, 0.35, top, -TRENCH_DEPTH), box(0, D - 0.35, W, 0.35, top, -TRENCH_DEPTH),
        box(-(a + W) / 2, 0, (W - a) / 2 + 0.01, half, 0, -TRENCH_DEPTH), box((a + W) / 2, 0, (W - a) / 2 + 0.01, half, 0, -TRENCH_DEPTH)];
    }
    case 'cratere': {
      // Rebord : huit segments bas autour du cercle.
      const r = W - 0.4, out: Vol[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        out.push({ cx: Math.cos(a) * r, cz: Math.sin(a) * r, hx: 0.9, hz: 0.9, y0: -0.55, y1: def.h });
      }
      return out;
    }
    case 'bois': {
      const rnd = seeded(t.id), out: Vol[] = [];
      const n = Math.max(3, Math.round((t.w * t.d) / 7));
      for (let i = 0; i < n; i++) out.push(box((rnd() - 0.5) * (t.w - 1), (rnd() - 0.5) * (t.d - 1), 0.25, 0.25, 2.5 + rnd() * 1.5));
      return out;
    }
    case 'ruine': {
      // Trois murs, chacun percé d'une fenêtre ; le quatrième côté est ouvert.
      const th = 0.25, h = def.h, out: Vol[] = [];
      const wall = (cx: number, cz: number, alongX: boolean, len: number) => {
        const half = len / 2, gap = Math.min(0.9, len / 6);
        const seg = (a: number, b: number, y0: number, y1: number) => {
          const c = (a + b) / 2, hl = (b - a) / 2;
          out.push(alongX ? { cx: cx + c, cz, hx: hl, hz: th, y0, y1 } : { cx, cz: cz + c, hx: th, hz: hl, y0, y1 });
        };
        seg(-half, -gap, 0, h); seg(gap, half, 0, h * 0.8);
        seg(-gap, gap, 0, 0.9); // allège
        seg(-gap, gap, 2.0, h * 0.9); // linteau
      };
      wall(0, -D + th, true, t.w);
      wall(-W + th, 0, false, t.d);
      wall(W - th, 0, false, t.d * 0.7);
      return out;
    }
    case 'modele': return t.vols ?? [box(0, 0, W, D, terrainHeight(t))];
    case 'ruine-angle': {
      const th = 0.25;
      return [box(0, -D + th, W, th, TERRAIN['ruine-angle'].h), box(-W + th, D * 0.1, th, D * 0.9, TERRAIN['ruine-angle'].h * 0.75)];
    }
  }
}

// ------------------------------------------------------------------ géométrie
export const toLocal = (t: TerrainPiece, x: number, z: number) => {
  const dx = x - t.x, dz = z - t.z, c = Math.cos(-t.rot), s = Math.sin(-t.rot);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
};
export const toWorld = (t: TerrainPiece, lx: number, lz: number) => {
  const c = Math.cos(t.rot), s = Math.sin(t.rot);
  return { x: t.x + lx * c - lz * s, z: t.z + lx * s + lz * c };
};

/** Le point (x, z) est-il dans l'emprise du décor (agrandie de `pad`) ? */
export function inFootprint(t: TerrainPiece, x: number, z: number, pad = 0): boolean {
  const p = toLocal(t, x, z);
  if (TERRAIN[t.kind].round) return Math.hypot(p.x / (t.w / 2 + pad), p.z / (t.d / 2 + pad)) <= 1;
  return Math.abs(p.x) <= t.w / 2 + pad && Math.abs(p.z) <= t.d / 2 + pad;
}

/** Distance horizontale d'un point à un volume (0 s'il est dedans). */
export function distToVol(t: TerrainPiece, v: Vol, x: number, z: number) {
  const p = toLocal(t, x, z);
  const dx = Math.max(0, Math.abs(p.x - v.cx) - v.hx), dz = Math.max(0, Math.abs(p.z - v.cz) - v.hz);
  return Math.hypot(dx, dz);
}

/** Le segment 3D a→b traverse-t-il le volume ? (méthode des dalles, en coordonnées locales) */
function segHitsVol(t: TerrainPiece, v: Vol, a: P3, b: P3): boolean {
  const la = toLocal(t, a.x, a.z), lb = toLocal(t, b.x, b.z);
  const o = [la.x - v.cx, a.y, la.z - v.cz], d = [lb.x - la.x, b.y - a.y, lb.z - la.z];
  const lo = [-v.hx, v.y0, -v.hz], hi = [v.hx, v.y1, v.hz];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return false; continue; }
    let ta = (lo[i] - o[i]) / d[i], tb = (hi[i] - o[i]) / d[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return t1 > 1e-4 && t0 < 1 - 1e-4;
}

interface P3 { x: number; y: number; z: number }

// --------------------------------------------------------------- relief
// Tranchées et cratères sont creusés dans le sol : les figurines y sont plus bas.
/** Profondeur d'une tranchée (pouces). */
export const TRENCH_DEPTH = 0.7;
/** Demi-largeur du fond de la tranchée (entre les deux parapets). */
export const trenchHalf = (t: TerrainPiece) => Math.max(0.4, t.d / 2 - 0.7);
/** Demi-longueur creusée. */
export const trenchLen = (t: TerrainPiece) => t.w / 2 - 0.15;

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Profil d'un cratère selon la distance normalisée au centre (0 = centre, 1 = bord). */
export function craterProfile(q: number, ang = 0, seed = 0): number {
  if (q >= 1) return 0;
  const bowl = q < 0.8 ? -0.55 * (0.5 + 0.5 * Math.cos(Math.PI * q / 0.8)) : 0;
  const wob = 1 + 0.3 * Math.sin(ang * 5 + seed) + 0.15 * Math.sin(ang * 11 + seed * 2.3);
  const rim = 0.36 * wob * Math.exp(-(((q - 0.83) / 0.09) ** 2));
  return (bowl + rim) * (q > 0.94 ? (1 - q) / 0.06 : 1);
}

export function seedNum(id: string) { const r = seeded(id); return r() * 100; }

/** Contribution d'un décor à la hauteur du sol au point (x, z) du monde. */
export function pieceHeight(t: TerrainPiece, x: number, z: number, seed: number): number {
  const l = toLocal(t, x, z);
  if (t.kind === 'tranchee') {
    const a = trenchLen(t), b = trenchHalf(t);
    if (Math.abs(l.x) > a + 0.2 || Math.abs(l.z) > b + 0.2) return 0;
    const k = (1 - smooth(a, a + 0.18, Math.abs(l.x))) * (1 - smooth(b, b + 0.18, Math.abs(l.z)));
    // Fond légèrement irrégulier (boue)
    const mud = 0.04 * Math.sin(l.x * 3.1 + seed) * Math.sin(l.z * 4.7 + seed);
    return -(TRENCH_DEPTH + mud) * k;
  }
  if (t.kind === 'cratere') {
    const q = Math.hypot(l.x / (t.w / 2), l.z / (t.d / 2));
    return craterProfile(q, Math.atan2(l.z, l.x), seed);
  }
  return 0;
}

export const reliefPieces = (terrain: TerrainPiece[] | undefined) => (terrain ?? []).filter(t => t.kind === 'tranchee' || t.kind === 'cratere');

/** Signature des décors qui modifient le sol : on ne reconstruit que si elle change. */
export function groundSig(terrain: TerrainPiece[] | undefined): string {
  return reliefPieces(terrain).map(t => `${t.id}:${t.kind}:${t.x.toFixed(2)}:${t.z.toFixed(2)}:${t.rot.toFixed(3)}:${t.w}:${t.d}`).join('|');
}

/** Hauteur du sol (y) au point (x, z). */
export function groundHeight(terrain: TerrainPiece[] | undefined, x: number, z: number): number {
  let dig = 0, add = 0;
  for (const t of reliefPieces(terrain)) {
    const h = pieceHeight(t, x, z, seedNum(t.id));
    if (t.kind === 'tranchee') dig = Math.min(dig, h); else add += h;
  }
  return dig + add;
}


// --------------------------------------------------------------- ligne de vue
const radius = (g: GameState, m: MiniState) => (profileOf(g, m).base / 25.4) / 2;
/** Hauteur approximative d'une figurine (À terre : couchée). */
const height = (g: GameState, m: MiniState) => (m.down ? 0.45 : 1.3 * Math.max(1, profileOf(g, m).base / 32));

export interface Sight {
  /** Proportion de rayons non bloqués (0 = invisible, 1 = entièrement visible). */
  seen: number;
  /** Ligne de vue existante (au moins une partie visible). */
  visible: boolean;
  /** COUVERT : ligne de vue partielle due à un décor d'au moins ½” au contact de la cible. */
  cover: boolean;
  /** Décor qui donne le couvert. */
  coverBy?: TerrainPiece;
}

/**
 * Ligne de vue de `a` vers `b` : on trace des rayons depuis la tête du tireur
 * vers neuf points du corps de la cible (tête, corps, jambes, à gauche, au centre et à droite).
 */
export function sight(g: GameState, a: MiniState, b: MiniState, ax = a.x, az = a.z): Sight {
  const terrain = g.terrain ?? [];
  const ha = height(g, a), hb = height(g, b), rb = radius(g, b);
  const dx = b.x - ax, dz = b.z - az, len = Math.hypot(dx, dz) || 1;
  const px = -dz / len, pz = dx / len; // perpendiculaire
  // Les figurines au fond d'une tranchée ou d'un cratère sont plus bas.
  const ga = groundHeight(terrain, ax, az), gb = groundHeight(terrain, b.x, b.z);
  // Règles p. 30 : on regarde « de derrière l'attaquant », depuis sa tête, et l'on doit voir
  // la tête, le corps, les bras ou les jambes de la cible (pas son socle) : le corps est
  // plus étroit que le socle.
  const eyes: P3[] = [{ x: ax, y: ga + ha * 0.9, z: az }];
  const body = Math.min(rb * 0.5, 0.3);
  const pts: P3[] = [];
  for (const hy of [0.25, 0.55, 0.9]) for (const k of [-1, 0, 1]) pts.push({ x: b.x + px * body * k, y: gb + hb * hy, z: b.z + pz * body * k });
  const cand = terrain.filter(t => volumes(t).length);
  let seenCount = 0;
  const blockers = new Set<TerrainPiece>();
  for (const p of pts) {
    let ok = false;
    for (const e of eyes) {
      let blockedBy: TerrainPiece | null = null;
      for (const t of cand) { if (volumes(t).some(v => segHitsVol(t, v, e, p))) { blockedBy = t; break; } }
      if (!blockedBy) { ok = true; break; }
      blockers.add(blockedBy);
    }
    if (ok) seenCount++;
  }
  const seen = seenCount / pts.length;
  let coverBy: TerrainPiece | undefined;
  if (seen > 0 && seen < 1) {
    for (const t of blockers) {
      // Au moins ½” de haut par rapport au sol où se tient la cible, et à son contact.
      if (volumes(t).some(v => v.y1 - Math.max(v.y0, gb) >= 0.5 && distToVol(t, v, b.x, b.z) <= rb + 0.6)) { coverBy = t; break; }
    }
  }
  return { seen, visible: seen > 0, cover: !!coverBy, coverBy };
}

// --------------------------------------------------------------- déplacement
export interface PathInfo {
  /** Longueur réellement comptée (terrain difficile compté double). */
  cost: number;
  impassable?: TerrainPiece;
  dangerous?: TerrainPiece;
  climb?: TerrainPiece;
}

/** Ce que traverse un déplacement en ligne droite de (x0, z0) à (x1, z1) pour une figurine de rayon r. */
export function pathInfo(g: GameState, x0: number, z0: number, x1: number, z1: number, r: number): PathInfo {
  const terrain = g.terrain ?? [];
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(len / 0.1));
  let extra = 0;
  const info: PathInfo = { cost: len };
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
    for (const t of terrain) {
      const def = TERRAIN[t.kind];
      if (def.impassable && inFootprint(t, x, z, r * 0.6)) info.impassable ??= t;
      if (!inFootprint(t, x, z)) continue;
      if (def.difficult && i > 0) extra += len / n;
      if (def.dangerous) info.dangerous ??= t;
      if (def.climb && !info.climb && volumes(t).some(v => v.y0 < 1 && v.y1 > 1 && distToVol(t, v, x, z) <= 0.05)) info.climb = t;
    }
  }
  // Escalader : la figurine monte puis redescend, la hauteur compte deux fois.
  if (info.climb) extra += 2 * terrainHeight(info.climb);
  info.cost = len + extra;
  return info;
}

/**
 * Peut-on poser la figurine en (x, z) ? (p. 30, « Placement des figurines ») : pas de chevauchement
 * avec un TERRAIN INFRANCHISSABLE, un obstacle plein (mur, sacs de sable, tronc…) ni le socle d'une
 * autre figurine, et plus de la moitié du socle sur la table. Renvoie un message, ou null si c'est permis.
 */
export function placementError(g: GameState, m: MiniState, x: number, z: number): string | null {
  const r = baseRadius(profileOf(g, m));
  if (x < 0 || z < 0 || x > TABLE_SIZE || z > TABLE_SIZE) return 'Plus de la moitié du socle doit reposer sur la table.';
  for (const o of g.minis) {
    if (o.uid === m.uid || o.ooa || !o.placed) continue;
    if (baseGapSigned(g, m, o, x, z) < -0.02) return `Le socle chevaucherait celui de ${profileOf(g, o).name}.`;
  }
  for (const t of g.terrain ?? []) {
    const def = TERRAIN[t.kind];
    if (def.impassable && inFootprint(t, x, z, r - 0.03)) return `${def.label} : TERRAIN INFRANCHISSABLE, on ne peut pas y poser une figurine.`;
    if (def.solid && volumes(t).some(v => v.y1 > 0.3 && distToVol(t, v, x, z) < r - 0.03)) return `On ne peut pas s’arrêter sur ${def.label.toLowerCase()} : place la figurine à côté.`;
  }
  return null;
}

/** Un trajet en ligne droite traverse-t-il le socle d'une figurine ennemie ? (on ne peut traverser que des amies) */
export function crossesEnemy(g: GameState, m: MiniState, x1: number, z1: number, ignore?: string): MiniState | null {
  const len = Math.hypot(x1 - m.x, z1 - m.z), n = Math.max(1, Math.ceil(len / 0.1));
  for (const o of g.minis) {
    if (o.side === m.side || o.ooa || o.uid === ignore) continue;
    if (baseGapSigned(g, m, o) < 0) continue; // déjà au contact au départ
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (baseGapSigned(g, m, o, m.x + (x1 - m.x) * k, m.z + (z1 - m.z) * k) < -0.02) return o;
    }
  }
  return null;
}

/** Ennemi dont le trajet passe à 1” ou moins (interdit hors charge), parmi ceux qui n'étaient pas déjà à 1”. */
export function passesNearEnemy(g: GameState, m: MiniState, x1: number, z1: number): MiniState | null {
  const len = Math.hypot(x1 - m.x, z1 - m.z), n = Math.max(1, Math.ceil(len / 0.1));
  for (const o of g.minis) {
    if (o.side === m.side || o.ooa || baseGapSigned(g, m, o) <= 1 + 1e-6) continue;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (baseGapSigned(g, m, o, m.x + (x1 - m.x) * k, m.z + (z1 - m.z) * k) <= 1 + 1e-6) return o;
    }
  }
  return null;
}

/** Décor dangereux dans lequel se trouve la figurine (jet risqué au début de son activation). */
export const dangerousAt = (g: GameState, x: number, z: number) => (g.terrain ?? []).find(t => TERRAIN[t.kind].dangerous && inFootprint(t, x, z));

// ------------------------------------------------------- champs de bataille
let n = 0;
const tid = () => 't' + Date.now().toString(36) + (n++).toString(36);

/** Génère un champ de bataille de 36” : « No Man’s Land » ou « Lignes de tranchées ». */
export function generateBattlefield(archetype: 'nomansland' | 'tranchees', deploy = 6, avoid: { x: number; z: number }[] = [], seed = Math.random().toString()): TerrainPiece[] {
  const rnd = seeded(seed);
  const out: TerrainPiece[] = [];
  const S = 36;
  const free = (x: number, z: number, r: number) => out.every(t => Math.hypot(t.x - x, t.z - z) > r + Math.max(t.w, t.d) / 2 + 1)
    && avoid.every(o => Math.hypot(o.x - x, o.z - z) > r + 1.5);
  const put = (kind: TerrainKind, zone: [number, number], tries = 30) => {
    const def = TERRAIN[kind];
    for (let i = 0; i < tries; i++) {
      const x = 3 + rnd() * (S - 6), z = zone[0] + rnd() * (zone[1] - zone[0]);
      if (!free(x, z, Math.max(def.w, def.d) / 2)) continue;
      out.push({ id: tid(), kind, x, z, rot: def.round ? 0 : (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.5, w: def.w, d: def.d });
      return;
    }
  };
  const mid: [number, number] = [deploy + 2, S - deploy - 2];
  if (archetype === 'tranchees') {
    // Une ligne de tranchées devant chaque zone de déploiement, puis le No Man's Land entre les deux.
    for (const zLine of [deploy + 2.5, S - deploy - 2.5]) {
      for (let x = 5; x < S - 4; x += 9.5) {
        if (rnd() < 0.2) continue;
        out.push({ id: tid(), kind: 'tranchee', x: x + rnd() * 1.5, z: zLine, rot: (rnd() - 0.5) * 0.15, w: 8, d: 3 });
      }
    }
    put('ruine-angle', [S / 2 - 4, S / 2 + 4]); put('cratere', mid); put('cratere', mid); put('barbeles', mid); put('barbeles', mid);
    put('decombres', mid); put('bois', mid); put('monument', [S / 2 - 3, S / 2 + 3]);
  } else {
    put('ruine', mid); put('ruine-angle', mid); put('batiment', mid);
    put('cratere', mid); put('cratere', mid); put('cratere', mid);
    put('barbeles', mid); put('barbeles', mid); put('sacs', mid); put('sacs', mid); put('mur', mid);
    put('decombres', mid); put('bois', mid); put('muret', mid); put('monument', mid);
  }
  return out;
}
