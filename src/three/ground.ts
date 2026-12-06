// Sol de la table : un champ de hauteur creusé par les tranchées et les cratères.
// Purement visuel : les règles (lignes de vue, couvert) restent celles de game/terrain.ts.
import * as THREE from 'three';
import type { TerrainPiece } from '../game/terrain';
import { reliefPieces, seedNum, pieceHeight } from '../game/terrain';
export { TRENCH_DEPTH, trenchHalf, trenchLen, craterProfile, groundHeight, groundSig } from '../game/terrain';
import { TABLE_SIZE } from '../game/state';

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
  const list = reliefPieces(terrain).map(t => ({ t, seed: seedNum(t.id), r: Math.hypot(t.w, t.d) / 2 + 0.5 }));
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
