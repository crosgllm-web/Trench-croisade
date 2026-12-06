// Sol de la table : un champ de hauteur creusé par les tranchées et les cratères.
// Purement visuel : les règles (lignes de vue, couvert) restent celles de game/terrain.ts.
import * as THREE from 'three';
import type { TerrainPiece } from '../game/terrain';
import { toLocal, seeded } from '../game/terrain';
import { TABLE_SIZE } from '../game/state';

/** Profondeur d'une tranchée (pouces). */
export const TRENCH_DEPTH = 1.1;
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

function seedNum(id: string) { const r = seeded(id); return r() * 100; }

/** Contribution d'un décor à la hauteur du sol au point (x, z) du monde. */
function pieceHeight(t: TerrainPiece, x: number, z: number, seed: number): number {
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

const shapes = (terrain: TerrainPiece[] | undefined) => (terrain ?? []).filter(t => t.kind === 'tranchee' || t.kind === 'cratere');

/** Signature des décors qui modifient le sol : on ne reconstruit que si elle change. */
export function groundSig(terrain: TerrainPiece[] | undefined): string {
  return shapes(terrain).map(t => `${t.id}:${t.kind}:${t.x.toFixed(2)}:${t.z.toFixed(2)}:${t.rot.toFixed(3)}:${t.w}:${t.d}`).join('|');
}

/** Hauteur du sol (y) au point (x, z). */
export function groundHeight(terrain: TerrainPiece[] | undefined, x: number, z: number): number {
  let dig = 0, add = 0;
  for (const t of shapes(terrain)) {
    const h = pieceHeight(t, x, z, seedNum(t.id));
    if (t.kind === 'tranchee') dig = Math.min(dig, h); else add += h;
  }
  return dig + add;
}

const STEP = 0.15;

/** Construit (ou met à jour) la géométrie du plateau. */
export function groundGeometry(terrain: TerrainPiece[] | undefined, geo?: THREE.PlaneGeometry): THREE.PlaneGeometry {
  const n = Math.round(TABLE_SIZE / STEP);
  if (!geo) {
    geo = new THREE.PlaneGeometry(TABLE_SIZE, TABLE_SIZE, n, n);
    geo.rotateX(-Math.PI / 2);
    geo.translate(TABLE_SIZE / 2, 0, TABLE_SIZE / 2);
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const list = shapes(terrain).map(t => ({ t, seed: seedNum(t.id), r: Math.hypot(t.w, t.d) / 2 + 0.5 }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let dig = 0, add = 0;
    for (const p of list) {
      if (Math.abs(x - p.t.x) > p.r || Math.abs(z - p.t.z) > p.r) continue;
      const h = pieceHeight(p.t, x, z, p.seed);
      if (p.t.kind === 'tranchee') dig = Math.min(dig, h); else add += h;
    }
    // Bords de table toujours à zéro (pour rejoindre le cadre)
    const edge = Math.min(x, z, TABLE_SIZE - x, TABLE_SIZE - z) < 0.01 ? 0 : 1;
    pos.setY(i, (dig + add) * edge);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}
